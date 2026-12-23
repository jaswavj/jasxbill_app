package com.billing.whatsapp;

import com.billing.admin.AdminService;
import com.billing.admin.dto.CompanyDetailsData;
import com.billing.pos.BillingReadService;
import com.billing.pos.dto.PrintBillData;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class WhatsAppService {

    private final AdminService adminService;
    private final BillingReadService billingReadService;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();

    public Map<String, Object> sendBill(String billNo) {
        String no = billNo == null ? "" : billNo.trim();
        if (no.isEmpty()) {
            throw new RuntimeException("Missing bill number");
        }
        CompanyDetailsData company = adminService.company();
        if (company.getWhatsappEnabled() == null || company.getWhatsappEnabled() != 1) {
            throw new RuntimeException("WhatsApp Cloud API is not enabled in company details.");
        }
        String phoneId = trim(company.getWhatsappPhoneNumberId());
        String template = trim(company.getWhatsappTemplateName());
        String lang = trim(company.getWhatsappTemplateLang());
        if (lang.isEmpty()) {
            lang = "en";
        }
        if (phoneId.isEmpty() || template.isEmpty()) {
            throw new RuntimeException("Set WhatsApp Phone number ID and template name in company details.");
        }
        String token = storedToken(company.getId());
        if (token.isEmpty()) {
            throw new RuntimeException("WhatsApp access token is not saved. Paste it in company details.");
        }
        PrintBillData bill = billingReadService.printBill(no);
        if (bill == null || bill.getBillDisplay() == null) {
            throw new RuntimeException("Bill not found");
        }
        String to = waPhone(bill.getCustomerPhone());
        if (to == null) {
            throw new RuntimeException("Customer phone is missing. Add a 10-digit mobile number on the bill.");
        }
        int vars = company.getWhatsappVariableCount() == null ? 3 : company.getWhatsappVariableCount();
        String name = blank(bill.getCustomerName(), "Customer");
        String amount = String.format("%.2f", bill.getPayable() == null ? 0d : bill.getPayable());
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("messaging_product", "whatsapp");
        payload.put("to", to);
        payload.put("type", "template");
        Map<String, Object> tpl = new LinkedHashMap<>();
        tpl.put("name", template);
        tpl.put("language", Map.of("code", lang));
        if (vars == 4) {
            tpl.put("components", orderCardComponents(bill, no, amount));
        } else if (vars > 0) {
            List<String> values = new ArrayList<>();
            if (vars >= 3) {
                values.add(name);
                values.add(no);
                values.add(amount);
            } else if (vars == 2) {
                values.add(no);
                values.add(amount);
            } else {
                values.add(amount);
            }
            List<Map<String, String>> parameters = new ArrayList<>();
            for (String value : values) {
                parameters.add(Map.of("type", "text", "text", value));
            }
            tpl.put("components", List.of(Map.of("type", "body", "parameters", parameters)));
        }
        payload.put("template", tpl);
        return postMessage(phoneId, token, payload);
    }

    private List<Map<String, Object>> orderCardComponents(PrintBillData bill, String billNo, String amount) {
        List<PrintBillData.PrintLineData> items = bill.getItems() == null ? List.of() : bill.getItems();
        String product = "Item";
        double qty = 0;
        if (!items.isEmpty()) {
            product = blank(items.get(0).getName(), "Item");
            if (items.size() > 1) {
                product = product + " +" + (items.size() - 1);
            }
            for (PrintBillData.PrintLineData line : items) {
                qty += line.getQty() == null ? 0 : line.getQty();
            }
        }
        String qtyText = qty == Math.rint(qty) ? String.valueOf((long) qty) : String.format("%.3f", qty);
        return List.of(
                Map.of(
                        "type", "header",
                        "parameters", List.of(namedText("order_number", billNo))
                ),
                Map.of(
                        "type", "body",
                        "parameters", List.of(
                                namedText("product_name", product),
                                namedText("quantity", qtyText),
                                namedText("total", amount)
                        )
                )
        );
    }

    private Map<String, String> namedText(String parameterName, String text) {
        Map<String, String> row = new LinkedHashMap<>();
        row.put("type", "text");
        row.put("parameter_name", parameterName);
        row.put("text", text);
        return row;
    }

    private Map<String, Object> postMessage(String phoneId, String token, Map<String, Object> payload) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://graph.facebook.com/v21.0/" + phoneId + "/messages"))
                    .timeout(Duration.ofSeconds(30))
                    .header("Authorization", "Bearer " + token)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            JsonNode root = objectMapper.readTree(response.body() == null || response.body().isBlank() ? "{}" : response.body());
            if (response.statusCode() >= 200 && response.statusCode() < 300 && root.path("error").isMissingNode()) {
                return Map.of("message", "Bill sent on WhatsApp", "to", String.valueOf(payload.get("to")));
            }
            String err = root.path("error").path("message").asText("");
            if (err.isBlank()) {
                err = "WhatsApp send failed (" + response.statusCode() + ")";
            }
            throw new RuntimeException(err);
        } catch (RuntimeException e) {
            throw e;
        } catch (Exception e) {
            throw new RuntimeException("WhatsApp send failed: " + e.getMessage());
        }
    }

    private String storedToken(Long companyId) {
        if (companyId == null) {
            return "";
        }
        String token = jdbcTemplate.query(
                "SELECT IFNULL(wa_access_token, '') FROM company_details WHERE id = ?",
                rs -> rs.next() ? rs.getString(1) : "",
                companyId
        );
        return token == null ? "" : token.trim();
    }

    private String waPhone(String raw) {
        String digits = raw == null ? "" : raw.replaceAll("\\D", "");
        if (digits.startsWith("0")) {
            digits = digits.replaceFirst("^0+", "");
        }
        if (digits.length() == 10) {
            return "91" + digits;
        }
        if (digits.length() >= 11 && digits.length() <= 15) {
            return digits;
        }
        return null;
    }

    private String trim(String v) {
        return v == null ? "" : v.trim();
    }

    private String blank(String v, String fallback) {
        String t = trim(v);
        if (t.isEmpty() || "-".equals(t)) {
            return fallback;
        }
        return t;
    }
}

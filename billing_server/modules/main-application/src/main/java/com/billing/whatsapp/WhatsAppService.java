package com.billing.whatsapp;

import com.billing.admin.AdminService;
import com.billing.admin.dto.CompanyDetailsData;
import com.billing.data.AppUser;
import com.billing.filters.AppContext;
import com.billing.pos.BillingReadService;
import com.billing.pos.dto.PrintBillData;
import com.billing.whatsapp.dto.MsgTemplateData;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class WhatsAppService {

    private final AdminService adminService;
    private final BillingReadService billingReadService;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();

    static final String RECEIPT_TEMPLATE_NAME = "jasxbill_receipt";
    static final String RECEIPT_SAMPLE = """
            Hello {{customer_name}},

            Thank you for shopping at {{company_name}}!

            INVOICE DETAILS
            Invoice No: {{invoice_no}}
            Date: {{invoice_date}}

            PRODUCT DETAILS

            {{product_details}}

            BILL SUMMARY
            Subtotal: Rs {{subtotal}}
            Product Discount: Rs {{product_discount}}
            Bill Discount: Rs {{bill_discount}}

            GRAND TOTAL: Rs {{total_amount}}

            Payment Status: {{payment_status}}
            Paid Amount: Rs {{paid_amount}}
            Balance Due: Rs {{balance_amount}}

            Thank you for your purchase!
            Powered by Jasxbill
            """;

    @PostConstruct
    public void init() {
        try {
            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS `msg` ("
                            + "id BIGINT NOT NULL AUTO_INCREMENT, "
                            + "template_name VARCHAR(128) NOT NULL, "
                            + "sample_template TEXT NULL, "
                            + "language VARCHAR(16) NOT NULL DEFAULT 'en', "
                            + "is_active INT NOT NULL DEFAULT 1, "
                            + "PRIMARY KEY (id)"
                            + ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
            );
            jdbcTemplate.update(
                    "UPDATE `msg` SET template_name = ? WHERE LOWER(TRIM(IFNULL(template_name, ''))) IN ('', 'jasxbilltest')",
                    RECEIPT_TEMPLATE_NAME
            );
            jdbcTemplate.update(
                    "UPDATE `msg` SET sample_template = ? WHERE TRIM(IFNULL(sample_template, '')) = ''",
                    RECEIPT_SAMPLE
            );
            Integer named = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM `msg` WHERE template_name = ?",
                    Integer.class,
                    RECEIPT_TEMPLATE_NAME
            );
            if (named == null || named == 0) {
                jdbcTemplate.update(
                        "INSERT INTO `msg` (template_name, sample_template, language, is_active) VALUES (?, ?, 'en', 1)",
                        RECEIPT_TEMPLATE_NAME,
                        RECEIPT_SAMPLE
                );
                jdbcTemplate.update(
                        "UPDATE `msg` SET is_active = 0 WHERE template_name <> ?",
                        RECEIPT_TEMPLATE_NAME
                );
            }
        } catch (Exception ignored) {
            // shops without CREATE still send using company settings until the table exists
        }
    }

    public List<MsgTemplateData> listTemplates() {
        requireAdmin();
        return jdbcTemplate.query(
                "SELECT id, template_name, IFNULL(sample_template, '') AS sample_template, "
                        + "IFNULL(language, 'en') AS language, IFNULL(is_active, 0) AS is_active "
                        + "FROM `msg` ORDER BY is_active DESC, id DESC",
                (rs, i) -> {
                    MsgTemplateData row = new MsgTemplateData();
                    row.setId(rs.getLong("id"));
                    row.setTemplateName(trim(rs.getString("template_name")));
                    row.setSampleTemplate(rs.getString("sample_template"));
                    row.setLanguage(trim(rs.getString("language")));
                    row.setIsActive(rs.getInt("is_active") == 1 ? 1 : 0);
                    return row;
                }
        );
    }

    public void saveTemplate(MsgTemplateData request) {
        requireAdmin();
        if (request == null) {
            throw new RuntimeException("Missing template");
        }
        String name = trim(request.getTemplateName()).toLowerCase().replace(' ', '_');
        if (name.isEmpty()) {
            throw new RuntimeException("Template name is required");
        }
        String sample = request.getSampleTemplate() == null ? "" : request.getSampleTemplate();
        String lang = trim(request.getLanguage());
        if (lang.isEmpty()) {
            lang = "en";
        }
        int active = request.getIsActive() != null && request.getIsActive() == 1 ? 1 : 0;
        Long id = request.getId();
        if (id != null && id > 0) {
            jdbcTemplate.update(
                    "UPDATE `msg` SET template_name=?, sample_template=?, language=?, is_active=? WHERE id=?",
                    name, sample, lang, active, id
            );
        } else {
            KeyHolder keys = new GeneratedKeyHolder();
            String insertLang = lang;
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO `msg` (template_name, sample_template, language, is_active) VALUES (?, ?, ?, ?)",
                        Statement.RETURN_GENERATED_KEYS
                );
                ps.setString(1, name);
                ps.setString(2, sample);
                ps.setString(3, insertLang);
                ps.setInt(4, active);
                return ps;
            }, keys);
            Number generated = keys.getKey();
            id = generated == null ? null : generated.longValue();
        }
        if (active == 1 && id != null) {
            jdbcTemplate.update("UPDATE `msg` SET is_active = 0 WHERE id <> ?", id);
        }
    }

    public Map<String, Object> sendBill(String billNo) {
        String no = billNo == null ? "" : billNo.trim();
        if (no.isEmpty()) {
            throw new RuntimeException("Missing bill number");
        }
        CompanyDetailsData company = adminService.company();
        if (company.getWhatsappEnabled() == null || company.getWhatsappEnabled() != 1) {
            throw new RuntimeException("WhatsApp Cloud API is not enabled in company details.");
        }
        MsgTemplateData active = activeTemplate();
        if (active == null || active.getIsActive() == null || active.getIsActive() != 1) {
            return Map.of("skipped", true, "message", "WhatsApp template is inactive");
        }
        String phoneId = trim(company.getWhatsappPhoneNumberId());
        String template = trim(active.getTemplateName());
        String lang = trim(active.getLanguage());
        if (lang.isEmpty()) {
            lang = "en";
        }
        if (phoneId.isEmpty() || template.isEmpty()) {
            throw new RuntimeException("Set WhatsApp Phone number ID in company details and an active template in WhatsApp Messages.");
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
        BillValues values = billValues(bill, no);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("messaging_product", "whatsapp");
        payload.put("to", to);
        payload.put("type", "template");
        Map<String, Object> tpl = new LinkedHashMap<>();
        tpl.put("name", template);
        tpl.put("language", Map.of("code", lang));
        TemplateLayout layout = layoutFromMetaTemplate(phoneId, token, template, lang, values);
        List<Map<String, Object>> components;
        if (layout != null) {
            if (!layout.language.isBlank()) {
                tpl.put("language", Map.of("code", layout.language));
            }
            components = layout.components;
        } else {
            String sample = trim(active.getSampleTemplate());
            components = fallbackComponents(sample.isEmpty() ? RECEIPT_SAMPLE : sample, values);
        }
        if (components != null && !components.isEmpty()) {
            tpl.put("components", components);
        }
        payload.put("template", tpl);
        try {
            return postMessage(phoneId, token, payload);
        } catch (RuntimeException e) {
            if (isParamCountError(e) && tpl.containsKey("components") && !hasNamedParams(components)) {
                tpl.remove("components");
                payload.put("template", tpl);
                return postMessage(phoneId, token, payload);
            }
            throw e;
        }
    }

    private record TemplateLayout(String language, List<Map<String, Object>> components) {}

    private TemplateLayout layoutFromMetaTemplate(
            String phoneId, String token, String template, String lang, BillValues values
    ) {
        try {
            JsonNode phone = graphGet("https://graph.facebook.com/v21.0/" + phoneId + "?fields=whatsapp_business_account", token);
            String waba = phone.path("whatsapp_business_account").path("id").asText("");
            if (waba.isBlank()) {
                return null;
            }
            String url = "https://graph.facebook.com/v21.0/" + waba + "/message_templates?name="
                    + URLEncoder.encode(template, StandardCharsets.UTF_8)
                    + "&fields=name,language,status,components";
            JsonNode list = graphGet(url, token).path("data");
            JsonNode found = null;
            if (list.isArray()) {
                for (JsonNode row : list) {
                    if (template.equalsIgnoreCase(row.path("name").asText())) {
                        String rowLang = row.path("language").asText("");
                        if (found == null || lang.equalsIgnoreCase(rowLang) || lang.startsWith(rowLang) || rowLang.startsWith(lang)) {
                            found = row;
                            if (lang.equalsIgnoreCase(rowLang)) {
                                break;
                            }
                        }
                    }
                }
            }
            if (found == null || !found.path("components").isArray()) {
                return null;
            }
            return new TemplateLayout(found.path("language").asText(lang), componentsForTemplate(found.path("components"), values));
        } catch (Exception ignored) {
            return null;
        }
    }

    private List<Map<String, Object>> componentsForTemplate(JsonNode components, BillValues values) {
        List<Map<String, Object>> out = new ArrayList<>();
        int buttonIndex = 0;
        for (JsonNode component : components) {
            String type = component.path("type").asText("").toUpperCase();
            if ("HEADER".equals(type)) {
                String format = component.path("format").asText("TEXT").toUpperCase();
                if ("TEXT".equals(format)) {
                    List<Map<String, String>> params = textParams(component.path("text").asText(""), values);
                    if (!params.isEmpty()) {
                        out.add(Map.of("type", "header", "parameters", params));
                    }
                }
            } else if ("BODY".equals(type)) {
                List<Map<String, String>> params = bodyParams(component, values);
                if (!params.isEmpty()) {
                    out.add(Map.of("type", "body", "parameters", params));
                }
            } else if ("BUTTONS".equals(type) && component.path("buttons").isArray()) {
                for (JsonNode button : component.path("buttons")) {
                    String bType = button.path("type").asText("").toUpperCase();
                    if ("URL".equals(bType) && hasPlaceholders(button.path("url").asText(""))) {
                        List<Map<String, String>> params = List.of(positionalText(values.billNo));
                        Map<String, Object> row = new LinkedHashMap<>();
                        row.put("type", "button");
                        row.put("sub_type", "url");
                        row.put("index", String.valueOf(buttonIndex));
                        row.put("parameters", params);
                        out.add(row);
                    }
                    buttonIndex++;
                }
            }
        }
        return out;
    }

    private List<Map<String, String>> bodyParams(JsonNode component, BillValues values) {
        JsonNode named = component.path("example").path("body_text_named_params");
        if (named.isArray() && named.size() > 0) {
            List<Map<String, String>> params = new ArrayList<>();
            for (JsonNode param : named) {
                String key = param.path("param_name").asText("");
                if (!key.isBlank()) {
                    params.add(namedText(key, valueForName(key, values)));
                }
            }
            return params;
        }
        return textParams(component.path("text").asText(""), values);
    }

    private List<Map<String, String>> textParams(String text, BillValues values) {
        List<String> names = placeholderNames(text);
        List<Map<String, String>> params = new ArrayList<>();
        boolean named = false;
        for (String name : names) {
            if (!name.chars().allMatch(Character::isDigit)) {
                named = true;
                break;
            }
        }
        if (named) {
            for (String name : names) {
                params.add(namedText(toParamName(name), valueForName(name, values)));
            }
            return params;
        }
        List<String> queue = positionalQueue(values);
        Iterator<String> it = queue.iterator();
        for (int i = 0; i < names.size() && it.hasNext(); i++) {
            params.add(positionalText(it.next()));
        }
        return params;
    }

    private List<String> placeholderNames(String text) {
        List<String> names = new ArrayList<>();
        Matcher matcher = Pattern.compile("\\{\\{([^}]+)\\}\\}").matcher(text == null ? "" : text);
        while (matcher.find()) {
            names.add(matcher.group(1).trim());
        }
        return names;
    }

    private boolean hasPlaceholders(String text) {
        return !placeholderNames(text).isEmpty();
    }

    private String toParamName(String raw) {
        return raw.trim().toLowerCase().replace(' ', '_');
    }

    private String valueForName(String raw, BillValues values) {
        String key = toParamName(raw);
        return switch (key) {
            case "customer_name", "customer", "name" -> values.customer;
            case "company_name", "shop_name", "shop" -> values.company;
            case "invoice_no", "bill_no", "bill", "order_no", "order_number" -> values.billNo;
            case "invoice_date", "bill_date", "date" -> values.date;
            case "product_details", "item_details", "items", "products" -> values.productDetails;
            case "subtotal", "price_total" -> values.subtotal;
            case "product_discount", "item_discount" -> values.productDiscount;
            case "bill_discount", "extra_discount" -> values.billDiscount;
            case "total_amount", "grand_total", "payable" -> values.total;
            case "payment_status", "status" -> values.paymentStatus;
            case "paid_amount", "paid" -> values.paid;
            case "balance_amount", "balance_due", "due", "balance" -> values.balance;
            case "product", "item" -> values.product;
            case "qty", "quantity" -> values.qty;
            case "amount", "total", "price" -> values.amount;
            default -> values.billNo;
        };
    }

    private List<String> positionalQueue(BillValues values) {
        return List.of(values.billNo, values.product, values.qty, values.amount, values.customer);
    }

    private List<Map<String, Object>> fallbackComponents(String sample, BillValues values) {
        List<Map<String, String>> parameters = textParams(sample, values);
        if (parameters.isEmpty()) {
            return List.of();
        }
        return List.of(Map.of("type", "body", "parameters", parameters));
    }

    private boolean hasNamedParams(List<Map<String, Object>> components) {
        if (components == null) {
            return false;
        }
        for (Map<String, Object> component : components) {
            Object raw = component.get("parameters");
            if (!(raw instanceof List<?> params)) {
                continue;
            }
            for (Object param : params) {
                if (param instanceof Map<?, ?> row && row.get("parameter_name") != null) {
                    return true;
                }
            }
        }
        return false;
    }

    private BillValues billValues(PrintBillData bill, String billNo) {
        List<PrintBillData.PrintLineData> items = bill.getItems() == null ? List.of() : bill.getItems();
        String product = "Item";
        double qty = 0;
        List<String> lines = new ArrayList<>();
        if (!items.isEmpty()) {
            product = blank(items.get(0).getName(), "Item");
            if (items.size() > 1) {
                product = product + " +" + (items.size() - 1);
            }
            int i = 1;
            for (PrintBillData.PrintLineData line : items) {
                double lineQty = line.getQty() == null ? 0 : line.getQty();
                qty += lineQty;
                String qtyText = lineQty == Math.rint(lineQty) ? String.valueOf((long) lineQty) : String.format("%.3f", lineQty);
                lines.add(i + ". " + blank(line.getName(), "Item") + " x" + qtyText + " = " + money(line.getTotal()));
                i++;
            }
        }
        String productDetails = lines.isEmpty() ? "No items" : String.join(" | ", lines);
        String qtyText = qty == Math.rint(qty) ? String.valueOf((long) qty) : String.format("%.3f", qty);
        double payable = n(bill.getPayable());
        double paid = n(bill.getPaid());
        double balance = n(bill.getBalance());
        String status = balance <= 0.009 ? "Paid" : (paid > 0.009 ? "Partial" : "Unpaid");
        String date = trim(bill.getDate());
        String time = trim(bill.getTime());
        if (!date.isEmpty() && !time.isEmpty()) {
            date = date + " " + time;
        } else if (date.isEmpty()) {
            date = "-";
        }
        return new BillValues(
                blank(bill.getCustomerName(), "Customer"),
                blank(bill.getCompanyName(), "Shop"),
                billNo,
                date,
                productDetails,
                money(bill.getPriceTotal()),
                money(bill.getProductDiscount()),
                money(bill.getExtraDiscount()),
                money(payable),
                status,
                money(paid),
                money(balance),
                product,
                qtyText,
                money(payable)
        );
    }

    private record BillValues(
            String customer,
            String company,
            String billNo,
            String date,
            String productDetails,
            String subtotal,
            String productDiscount,
            String billDiscount,
            String total,
            String paymentStatus,
            String paid,
            String balance,
            String product,
            String qty,
            String amount
    ) {}

    private Map<String, String> namedText(String parameterName, String text) {
        Map<String, String> row = new LinkedHashMap<>();
        row.put("type", "text");
        row.put("parameter_name", parameterName);
        row.put("text", paramText(text));
        return row;
    }

    private Map<String, String> positionalText(String text) {
        return Map.of("type", "text", "text", paramText(text));
    }

    private String paramText(String raw) {
        String t = raw == null ? "" : raw.replace('\r', ' ').replace('\n', ' ').replace('\t', ' ').trim();
        t = t.replaceAll(" {4,}", " ");
        if (t.isEmpty()) {
            t = "-";
        }
        if (t.length() > 1024) {
            t = t.substring(0, 1021) + "...";
        }
        return t;
    }

    private String money(Double n) {
        return String.format("%.2f", n == null ? 0d : n);
    }

    private double n(Double v) {
        return v == null ? 0d : v;
    }

    private JsonNode graphGet(String url, String token) throws Exception {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(20))
                .header("Authorization", "Bearer " + token)
                .GET()
                .build();
        HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
        JsonNode root = objectMapper.readTree(response.body() == null || response.body().isBlank() ? "{}" : response.body());
        if (response.statusCode() >= 300 || !root.path("error").isMissingNode()) {
            throw new RuntimeException(root.path("error").path("message").asText("Graph GET failed"));
        }
        return root;
    }

    private MsgTemplateData activeTemplate() {
        try {
            return jdbcTemplate.query(
                    "SELECT id, template_name, IFNULL(sample_template, '') AS sample_template, "
                            + "IFNULL(language, 'en') AS language, IFNULL(is_active, 0) AS is_active "
                            + "FROM `msg` WHERE is_active = 1 ORDER BY id DESC LIMIT 1",
                    rs -> {
                        if (!rs.next()) {
                            return null;
                        }
                        MsgTemplateData row = new MsgTemplateData();
                        row.setId(rs.getLong("id"));
                        row.setTemplateName(trim(rs.getString("template_name")));
                        row.setSampleTemplate(rs.getString("sample_template"));
                        row.setLanguage(trim(rs.getString("language")));
                        row.setIsActive(rs.getInt("is_active") == 1 ? 1 : 0);
                        return row;
                    }
            );
        } catch (Exception ignored) {
            return null;
        }
    }

    private void requireAdmin() {
        if (!isAdmin()) {
            throw new RuntimeException("Only an admin can manage WhatsApp messages");
        }
    }

    private boolean isAdmin() {
        AppUser user = AppContext.get();
        return user != null && user.getUser() != null
                && user.getUser().getIsAdmin() != null
                && user.getUser().getIsAdmin() == 1;
    }

    private boolean isParamCountError(RuntimeException e) {
        String msg = e.getMessage() == null ? "" : e.getMessage();
        return msg.contains("132000") || msg.toLowerCase().contains("number of parameters does not match");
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

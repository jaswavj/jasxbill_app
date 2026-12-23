package com.billing.admin.dto;

import lombok.Data;

@Data
public class CompanyDetailsData {
    private Long id;
    private String branchCode;
    /** Prefix for auto product codes, e.g. JAS → JAS001 */
    private String productCodePrefix;
    private String shopName;
    private String address;
    private String gstin;
    private Integer printType;
    private Integer thermalPrintType;
    private Integer thermalTxtFile;
    private Integer billingType;
    private Integer isEditablePrice;
    /** 1 = show Tax bill on billing (default checked) and GST fields */
    private Integer isTax;
    /** 1 = show Commission option on billing and related fields */
    private Integer isEnableCommission;
    /** 1 = credit loyalty % of bill total to the customer */
    private Integer isLoyalty;
    /** Percent of bill total credited as loyalty (e.g. 5 = ₹5 on a ₹100 bill) */
    private Double loyaltyPercent;
    private String printerName;
    private String bankDetails;
    private String barcodePrinter;
    private Integer barcodePerRow;
    private Integer barcodeWidthMm;
    private Integer barcodeHeightMm;
    private Integer whatsappEnabled;
    /** 1 = active msg template + API ready; billing hides the manual WhatsApp button. */
    private Integer whatsappAutoActive;
    private String whatsappPhoneNumberId;
    /** Write-only. Leave blank on save to keep the stored token. */
    private String whatsappAccessToken;
    private Boolean whatsappTokenSet;
    private String whatsappTemplateName;
    private String whatsappTemplateLang;
    /** How many {{n}} body variables the template has: 0, 1 (amount), 2 (bill, amount), 3 (name, bill, amount). */
    private Integer whatsappVariableCount;
}

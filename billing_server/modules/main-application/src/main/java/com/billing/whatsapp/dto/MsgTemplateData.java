package com.billing.whatsapp.dto;

import lombok.Data;

@Data
public class MsgTemplateData {
    private Long id;
    private String templateName;
    private String sampleTemplate;
    private String language;
    private Integer isActive;
}

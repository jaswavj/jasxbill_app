package com.billing.whatsapp;

import com.billing.core.response.ResponseDO;
import com.billing.whatsapp.dto.MsgTemplateData;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/whatsapp")
public class WhatsAppSendController {

    private final WhatsAppService whatsAppService;

    @GetMapping("/templates")
    public ResponseDO templates() {
        return ok(whatsAppService.listTemplates());
    }

    @PostMapping("/templates")
    public ResponseDO saveTemplate(@RequestBody MsgTemplateData request) {
        whatsAppService.saveTemplate(request);
        return ok(true);
    }

    @PostMapping("/send")
    public ResponseDO send(@RequestBody WhatsAppSendRequest request) {
        return ok(whatsAppService.sendBill(request == null ? null : request.getBillNo()));
    }

    private ResponseDO ok(Object data) {
        ResponseDO response = new ResponseDO();
        response.setSuccess(true);
        response.setData(data);
        return response;
    }
}

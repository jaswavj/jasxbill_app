package com.billing.whatsapp;

import com.billing.core.response.ResponseDO;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/whatsapp")
public class WhatsAppSendController {

    private final WhatsAppService whatsAppService;

    @PostMapping("/send")
    public ResponseDO send(@RequestBody WhatsAppSendRequest request) {
        ResponseDO response = new ResponseDO();
        response.setSuccess(true);
        response.setData(whatsAppService.sendBill(request == null ? null : request.getBillNo()));
        return response;
    }
}

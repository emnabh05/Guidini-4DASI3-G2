package com.guideme.ms3_reservations_payments.client;

import com.guideme.ms3_reservations_payments.config.ComptesActifsFilter;
import com.guideme.ms3_reservations_payments.config.TransmissionJeton;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;

/** MS1 fait foi sur le statut du compte ; appel avec le jeton de l'utilisateur. */
@FeignClient(name = "ms1-users", configuration = TransmissionJeton.class)
public interface Ms1ComptesClient {
    @GetMapping("/api/utilisateurs/me")
    ComptesActifsFilter.Compte moi();
}

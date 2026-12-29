package com.guideme.ms1users.client;

import com.guideme.ms1users.config.TransmissionJeton;
import com.guideme.ms1users.dto.ReservationDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.List;

@FeignClient(name = "ms3-reservations-payments", configuration = TransmissionJeton.class)
public interface ReservationClient {

    @GetMapping("/api/reservations/client/{idClient}")
    List<ReservationDto> parClient(@PathVariable("idClient") Long idClient);

    @GetMapping("/api/reservations")
    List<ReservationDto> toutes();
}
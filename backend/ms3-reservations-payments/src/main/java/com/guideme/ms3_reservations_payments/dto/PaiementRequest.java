package com.guideme.ms3_reservations_payments.dto;

import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.validation.CarteValide;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;

@CarteValide
public record PaiementRequest(
        @NotNull Long idReservation,
        @NotNull ModePaiement mode,
        boolean simulationEchec,
        String marqueCarte,
        String quatreDerniersChiffres,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) String numeroCarte,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) String titulaireCarte,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) String expirationCarte,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) String cryptogramme,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) String codeSecure,
        @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) Integer otpEssais
) {
    public PaiementRequest(Long idReservation, ModePaiement mode) {
        this(idReservation, mode, false, null, null, null, null, null, null, null, null);
    }

    public PaiementRequest(Long idReservation, ModePaiement mode, boolean simulationEchec) {
        this(idReservation, mode, simulationEchec, null, null, null, null, null, null, null, null);
    }
}

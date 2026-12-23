package com.guideme.ms3_reservations_payments.config;

import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import java.util.Objects;
import org.springframework.stereotype.Component;

/**
 * Regles de propriete (utilisees dans @PreAuthorize). L'identite est celle du jeton (guidini_id), jamais celle fournie
 * dans le corps ou l'URL. Une ressource inexistante donne le meme refus qu'une ressource d'autrui (pas d'enumeration).
 */
@Component("acces")
public class AccesMs3 {
    private final ReservationRepository reservations;
    private final PaiementRepository paiements;

    public AccesMs3(ReservationRepository reservations, PaiementRepository paiements) {
        this.reservations = reservations;
        this.paiements = paiements;
    }

    public boolean admin() {
        return KeycloakSecurity.aRole("ADMIN");
    }

    public boolean estLeClient(Long idClient) {
        Long moi = KeycloakSecurity.idMetier();
        return moi != null && Objects.equals(moi, idClient);
    }

    public boolean clientOuAdmin(Long idClient) {
        return admin() || estLeClient(idClient);
    }

    public boolean reservationDuClient(Long idReservation) {
        return idReservation != null && reservations.findById(idReservation)
                .map(r -> estLeClient(r.getIdClient())).orElse(false);
    }

    public boolean reservationDuClientOuAdmin(Long idReservation) {
        return admin() || reservationDuClient(idReservation);
    }

    public boolean paiementDuClientOuAdmin(Long idPaiement) {
        return admin() || (idPaiement != null && paiements.findById(idPaiement)
                .map(p -> reservationDuClient(p.getIdReservation())).orElse(false));
    }
}

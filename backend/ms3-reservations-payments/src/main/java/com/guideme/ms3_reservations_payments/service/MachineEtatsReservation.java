package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.exception.ConflictException;

/** Centralise les transitions autorisées afin qu'aucun service ne modifie directement un statut invalide. */
public final class MachineEtatsReservation {
    private MachineEtatsReservation() {}

    public static void reservation(Reservation reservation, StatutReservation cible) {
        StatutReservation actuelle = reservation.getStatut();
        boolean autorisee = (actuelle == StatutReservation.EN_ATTENTE_PAIEMENT
                && (cible == StatutReservation.CONFIRMEE || cible == StatutReservation.EXPIREE
                    || cible == StatutReservation.ANNULEE))
                || (actuelle == StatutReservation.CONFIRMEE && cible == StatutReservation.ANNULEE);
        if (!autorisee) throw new ConflictException("Transition de réservation interdite : " + actuelle + " vers " + cible + ".");
        reservation.setStatut(cible);
        if (cible == StatutReservation.ANNULEE) reservation.setDateAnnulation(java.time.LocalDateTime.now());
    }

    public static void paiement(Paiement paiement, StatutPaiement cible) {
        StatutPaiement actuelle = paiement.getStatut();
        boolean autorisee = (actuelle == StatutPaiement.EN_ATTENTE
                && (cible == StatutPaiement.VALIDE || cible == StatutPaiement.ECHOUE
                    || cible == StatutPaiement.REMBOURSE))
                || (actuelle == StatutPaiement.ECHOUE && cible == StatutPaiement.EN_ATTENTE)
                || (actuelle == StatutPaiement.VALIDE && cible == StatutPaiement.REMBOURSE);
        if (!autorisee) throw new ConflictException("Transition de paiement interdite : " + actuelle + " vers " + cible + ".");
        paiement.setStatut(cible);
    }
}

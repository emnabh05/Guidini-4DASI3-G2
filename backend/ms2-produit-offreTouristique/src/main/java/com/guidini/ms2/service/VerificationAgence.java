package com.guidini.ms2.service;

import com.guidini.ms2.client.Ms1Client;
import com.guidini.ms2.client.UtilisateurMs1;
import feign.FeignException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** Verifie aupres de MS1 qu'un prestataire est une agence active avant qu'il publie. */
@Service
public class VerificationAgence {
    private final Ms1Client ms1;

    public VerificationAgence(Ms1Client ms1) {
        this.ms1 = ms1;
    }

    public void verifier(Long idUtilisateur) {
        try {
            UtilisateurMs1 utilisateur = ms1.utilisateur(idUtilisateur);
            if (!"PRESTATAIRE".equals(utilisateur.role()) || !"ACTIF".equals(utilisateur.statut())) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "Seul un prestataire actif peut creer un produit ou une offre.");
            }
            ms1.prestataire(idUtilisateur);
        } catch (FeignException.Forbidden | FeignException.Unauthorized ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Compte non autorise (suspendu, desactive ou inconnu).", ex);
        } catch (FeignException.NotFound ex) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Agence introuvable dans MS1.", ex);
        } catch (FeignException ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Service utilisateurs (MS1) indisponible, reessayez plus tard.", ex);
        }
    }
}

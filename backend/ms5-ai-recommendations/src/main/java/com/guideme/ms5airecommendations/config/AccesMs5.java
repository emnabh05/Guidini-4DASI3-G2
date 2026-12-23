package com.guideme.ms5airecommendations.config;

import com.guideme.ms5airecommendations.repository.RecommandationRepository;
import java.util.Objects;
import org.springframework.stereotype.Component;

/** Regles de propriete (@PreAuthorize) : un touriste n'accede qu'a ses propres donnees ; l'identite vient du jeton. */
@Component("acces")
public class AccesMs5 {
    private final RecommandationRepository recommandations;

    public AccesMs5(RecommandationRepository recommandations) {
        this.recommandations = recommandations;
    }

    public boolean touristeOuAdmin(Long idTouriste) {
        if (KeycloakSecurity.aRole("ADMIN")) return true;
        Long moi = KeycloakSecurity.idMetier();
        return KeycloakSecurity.aRole("TOURISTE") && moi != null && Objects.equals(moi, idTouriste);
    }

    public boolean recommandationDuTouristeOuAdmin(Long idRecommandation) {
        if (KeycloakSecurity.aRole("ADMIN")) return true;
        return idRecommandation != null && recommandations.findById(idRecommandation)
                .map(r -> touristeOuAdmin(r.getIdTouriste())).orElse(false);
    }
}

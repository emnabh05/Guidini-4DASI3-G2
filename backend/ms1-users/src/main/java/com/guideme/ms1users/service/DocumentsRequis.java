package com.guideme.ms1users.service;

import static com.guideme.ms1users.entity.TypeDocument.*;

import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.TypeDocument;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Documents a faire valider avant l'activation d'un compte. Un groupe contient les types acceptes au choix. */
final class DocumentsRequis {

    private static final Map<Role, List<Set<TypeDocument>>> PAR_ROLE = Map.of(
            Role.GUIDE, List.of(Set.of(CIN, PASSEPORT), Set.of(CARTE_PRO_GUIDE)),
            Role.CHAUFFEUR, List.of(Set.of(CIN), Set.of(PERMIS_CONDUIRE), Set.of(LICENCE_TRANSPORT),
                    Set.of(CARTE_GRISE), Set.of(ASSURANCE)),
            Role.PRESTATAIRE, List.of(Set.of(CIN), Set.of(LICENCE_AGENCE), Set.of(REGISTRE_COMMERCE)));

    private DocumentsRequis() {
    }

    static boolean complets(Role role, Set<TypeDocument> valides) {
        return PAR_ROLE.getOrDefault(role, List.of()).stream()
                .allMatch(groupe -> groupe.stream().anyMatch(valides::contains));
    }
}

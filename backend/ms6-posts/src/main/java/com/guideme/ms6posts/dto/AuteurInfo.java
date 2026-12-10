package com.guideme.ms6posts.dto;

/** Informations publiques d'un auteur résolues depuis ms1-users ou les métadonnées locales. */
public record AuteurInfo(
        Long idUtilisateur,
        String nom,
        String prenom,
        String nomComplet,
        String role,
        String initiales
) {
    public static AuteurInfo of(Long id, String nom, String prenom, String role) {
        String cleanNom = clean(nom);
        String cleanPrenom = clean(prenom);
        String full = (cleanPrenom + " " + cleanNom).trim();
        if (full.isEmpty()) {
            full = "Utilisateur n°" + (id != null ? id : "?");
        }
        String init = buildInitiales(id, cleanPrenom, cleanNom);
        return new AuteurInfo(id, nullIfEmpty(cleanNom), nullIfEmpty(cleanPrenom), full, cleanRole(role), init);
    }

    public static AuteurInfo fallback(Long id) {
        return of(id, null, null, null);
    }

    private static String buildInitiales(Long id, String prenom, String nom) {
        StringBuilder sb = new StringBuilder();
        if (!prenom.isEmpty()) sb.append(Character.toUpperCase(prenom.charAt(0)));
        if (!nom.isEmpty()) sb.append(Character.toUpperCase(nom.charAt(0)));
        if (!sb.isEmpty()) return sb.toString();
        return "#" + (id != null ? id : "?");
    }

    private static String clean(String v) {
        return v == null ? "" : v.trim();
    }

    private static String nullIfEmpty(String v) {
        return v.isEmpty() ? null : v;
    }

    private static String cleanRole(String role) {
        return (role == null || role.isBlank()) ? null : role.trim().toUpperCase();
    }
}


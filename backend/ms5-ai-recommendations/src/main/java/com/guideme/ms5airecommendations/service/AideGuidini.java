package com.guideme.ms5airecommendations.service;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Salutations et questions sur Guidini : des reponses ecrites a l'avance, pour que l'assistant n'invente rien
 * sur la plateforme. Pour lui apprendre un sujet, ajouter une ligne a {@link #SUJETS}.
 */
final class AideGuidini {

    /** Les motifs sont ecrits sans accents : le message est normalise avant la comparaison. */
    private record Sujet(Pattern motif, String reponse) {}

    private static final Pattern SALUT = Pattern.compile(
            "(?:bonjour|bonsoir|salut|coucou|hello|hi|hey|salem|salam|aslema|ahla)(?: (?:a tous|guidini|assistant))?");
    private static final Pattern CA_VA = Pattern.compile(
            "(?:(?:bonjour|salut|coucou|hello) )?(?:ca va|comment ca va|comment vas tu|comment allez vous|labes|chnahwalek)");
    private static final Pattern MERCI = Pattern.compile("(?:ok |d accord )?(?:merci(?: beaucoup| bien)?|thank you|thanks)");
    private static final Pattern AU_REVOIR = Pattern.compile("(?:au revoir|a bientot|bye|bonne journee|bonne soiree|beslema)");

    /** Seule une question declenche l'aide : « je veux reserver une balade » reste une recherche. */
    private static final Pattern QUESTION = Pattern.compile(
            "\\?|\\b(?:comment|pourquoi|c est quoi|qu est ce|est ce que|puis je|peut on|que peux tu|qui es tu|quels? (?:sont|moyens?|modes?))\\b");

    /** Le premier sujet reconnu gagne : les plus precis d'abord. */
    private static final List<Sujet> SUJETS = List.of(
            sujet("qui es tu|que peux tu|tu fais quoi|tu peux faire|comment (?:tu peux )?(?:m )?aider",
                    "Je suis l'assistant Guidini. Je propose des activités selon vos envies et votre budget, je réserve "
                            + "pour vous, je prepare vos réclamations et je réponds a vos questions sur la plateforme."),
            sujet("\\bannul", "Ouvrez « Mes réservations », choisissez la réservation puis « Annuler ». "
                    + "Le bouton apparaît seulement quand l'annulation est encore possible."),
            sujet("reclam|plainte|\\bconflit", "Déposez une réclamation depuis « Mes réclamations » ou écrivez-moi votre "
                    + "problème ici. Vous êtes notifié de chaque réponse. Un conflit s'ouvre quand le désaccord concerne "
                    + "l'autre partie d'une réservation."),
            sujet("\\bpai|\\bpay", "Vous pouvez payer par carte bancaire, PayPal ou en espèces, après avoir réservé. "
                    + "Une réservation reste à payer tant que le paiement n'est pas fait."),
            sujet("reserv", "Demandez-moi une activité puis cliquez sur « Réserver », ou ouvrez sa fiche dans le "
                    + "catalogue. Indiquez le nom de chaque voyageur, confirmez, puis payez."),
            sujet("recommand|interet|suggestion", "Vos recommandations suivent les intérêts choisis à la première "
                    + "visite, puis évoluent avec vos recherches, vos j'aime et vos commentaires."),
            sujet("compte|inscri|connect|mot de passe", "Créez un compte depuis l'accueil, puis connectez-vous. "
                    + "La connexion et le mot de passe sont gérés par Keycloak, notre service de sécurité."),
            sujet("promo|reduction|offre", "Les offres et les promotions en cours sont dans la rubrique « Offres »."),
            sujet("guidini|guideme|plateforme|\\bsite\\b|application",
                    "Guidini est une plateforme touristique pour la Tunisie : découvrir des activités et des offres, "
                            + "les réserver et les payer, échanger avec la communauté et faire une réclamation."));

    private AideGuidini() {}

    static Optional<String> repondre(String message) {
        String texte = normaliser(message);
        String mots = texte.replace("?", "").trim();
        if (SALUT.matcher(mots).matches()) {
            return Optional.of("Bonjour ! Je suis l'assistant Guidini. Que voulez-vous faire en Tunisie ?");
        }
        if (CA_VA.matcher(mots).matches()) {
            return Optional.of("Très bien, merci ! Que voulez-vous faire en Tunisie ?");
        }
        if (MERCI.matcher(mots).matches()) {
            return Optional.of("Avec plaisir !");
        }
        if (AU_REVOIR.matcher(mots).matches()) {
            return Optional.of("À bientôt sur Guidini !");
        }
        if (!QUESTION.matcher(texte).find()) {
            return Optional.empty();
        }
        return SUJETS.stream().filter(s -> s.motif().matcher(texte).find()).map(Sujet::reponse).findFirst();
    }

    private static Sujet sujet(String motif, String reponse) {
        return new Sujet(Pattern.compile(motif), reponse);
    }

    /** Minuscules, sans accents ni ponctuation (le « ? » est garde). */
    private static String normaliser(String message) {
        return Normalizer.normalize(message.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replaceAll("[^a-z0-9?]+", " ")
                .trim();
    }
}

package com.guidini.ms2.agenda;

import com.guidini.ms2.domain.CategorieProduit;
import com.guidini.ms2.domain.EtapeCircuit;
import com.guidini.ms2.domain.Produit;
import com.guidini.ms2.domain.StatutPublication;
import com.guidini.ms2.repository.ProduitRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Recopie les activités et circuits publiés et datés dans Google Agenda : un événement par produit.
 * À chaque passage, l'agenda est comparé à la base : ce qui manque est créé, ce qui a changé est remplacé,
 * les produits retirés ou sans date disparaissent. Une panne de Google n'affecte donc pas Guidini : le passage suivant rattrape.
 * <p>Inactif tant que l'agenda et la clé ne sont pas configurés. Un agenda ne doit servir qu'à une seule base.
 */
@Component
@ConditionalOnExpression("'${guidini.google-agenda.id:}' != '' and '${guidini.google-agenda.cle:}' != ''")
public class SynchronisationAgenda {

    private static final Logger LOG = LoggerFactory.getLogger(SynchronisationAgenda.class);
    private static final ZoneId TUNIS = ZoneId.of("Africa/Tunis");

    private final ProduitRepository produits;
    private final TransactionTemplate lecture;
    private final ClientGoogleAgenda google;

    private boolean connexionSignalee;

    public SynchronisationAgenda(ProduitRepository produits, PlatformTransactionManager transactions,
                                 @Value("${guidini.google-agenda.id}") String idAgenda,
                                 @Value("${guidini.google-agenda.cle}") String fichierCle,
                                 @Value("${guidini.google-agenda.url:https://www.googleapis.com/calendar/v3}") String url) {
        this.produits = produits;
        this.lecture = new TransactionTemplate(transactions);
        this.lecture.setReadOnly(true);
        this.google = new ClientGoogleAgenda(url, idAgenda, Path.of(fichierCle));
    }

    @Scheduled(fixedDelayString = "${guidini.google-agenda.intervalle-ms:30000}", initialDelayString = "${guidini.google-agenda.intervalle-ms:30000}")
    public void synchroniser() {
        try {
            LocalDate aujourdhui = LocalDate.now(TUNIS);
            Map<String, Map<String, Object>> voulus = lecture.execute(statut -> produits.findByStatut(StatutPublication.PUBLIEE).stream()
                    .filter(p -> p.getDatePrevue() != null && !fin(p).isBefore(aujourdhui))
                    .collect(Collectors.toMap(SynchronisationAgenda::identifiant, SynchronisationAgenda::evenement,
                            (a, b) -> a, LinkedHashMap::new)));
            Map<String, String> presents = new HashMap<>();
            for (JsonNode e : google.lister(aujourdhui.atStartOfDay(TUNIS).toInstant())) {
                presents.put(e.path("id").asString(), e.path("extendedProperties").path("private").path("empreinte").asString(""));
            }
            if (!connexionSignalee) {
                connexionSignalee = true;
                LOG.info("Google Agenda connecte : {} date(s) a venir, {} evenement(s) Guidini presents.", voulus.size(), presents.size());
            }
            voulus.forEach((id, evenement) -> {
                String empreinte = presents.get(id);
                if (empreinte == null) {
                    essayer("créer " + id, () -> creerOuReprendre(id, evenement));
                } else if (!empreinte.equals(empreinte(evenement))) {
                    essayer("modifier " + id, () -> google.remplacer(id, evenement));
                }
            });
            presents.keySet().stream().filter(id -> !voulus.containsKey(id))
                    .forEach(id -> essayer("supprimer " + id, () -> google.supprimer(id)));
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda indisponible, nouvel essai au prochain passage : {}", e.getMessage());
        }
    }

    /** Google garde l'identifiant d'un événement supprimé : s'il existe déjà (409), on le remplace. */
    private void creerOuReprendre(String id, Map<String, Object> evenement) {
        try {
            google.creer(evenement);
        } catch (org.springframework.web.client.HttpClientErrorException.Conflict e) {
            google.remplacer(id, evenement);
        }
    }

    private static void essayer(String action, Runnable appel) {
        try {
            appel.run();
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda : impossible de {} : {}", action, e.getMessage());
        }
    }

    /** Identifiant stable (caractères a-v et 0-9 imposés par Google). */
    static String identifiant(Produit p) {
        return "guidiniproduit" + p.getIdProduit();
    }

    private static LocalDate fin(Produit p) {
        boolean circuit = p.getCategorie() == CategorieProduit.CIRCUIT;
        int jours = circuit && p.getDureeJours() != null ? Math.max(1, p.getDureeJours()) : 1;
        return p.getDatePrevue().plusDays(jours - 1L);
    }

    @SuppressWarnings("unchecked")
    private static String empreinte(Map<String, Object> evenement) {
        return ((Map<String, Map<String, String>>) evenement.get("extendedProperties")).get("private").get("empreinte");
    }

    static Map<String, Object> evenement(Produit p) {
        String type = p.getCategorie() == CategorieProduit.CIRCUIT ? "Circuit" : "Activité";

        Map<String, Object> e = new LinkedHashMap<>();
        e.put("id", identifiant(p));
        e.put("status", "confirmed");
        e.put("summary", type + " : " + p.getTitre());
        e.put("location", premier(p.getPointRendezVous(), p.getLieuDepart(), p.getDestination()));
        e.put("description", description(p, type));
        // Journées entières : la date de fin est exclue par Google.
        e.put("start", Map.of("date", p.getDatePrevue().toString()));
        e.put("end", Map.of("date", fin(p).plusDays(1).toString()));
        String empreinte = Integer.toHexString(e.toString().hashCode());
        e.put("extendedProperties", Map.of("private", Map.of("source", "guidini", "empreinte", empreinte)));
        return e;
    }

    private static String description(Produit p, String type) {
        String programme = p.getEtapes().stream()
                .sorted(Comparator.comparing(EtapeCircuit::getNumeroJour, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(EtapeCircuit::getOrdre, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(etape -> "- Jour " + etape.getNumeroJour() + (etape.getHeureDebut() == null ? "" : " " + etape.getHeureDebut())
                        + " : " + etape.getLieu())
                .collect(Collectors.joining("\n"));
        return Stream.of(
                        type + " : " + p.getTitre(),
                        ligne("Destination", p.getDestination()),
                        ligne("Prix adulte", p.getPrixAdulte() == null ? null : p.getPrixAdulte().toPlainString() + " DT"),
                        programme.isEmpty() ? "" : "Programme :\n" + programme,
                        ligne("Description", p.getDescription()))
                .filter(t -> !t.isEmpty())
                .collect(Collectors.joining("\n"));
    }

    private static String ligne(String libelle, String valeur) {
        return valeur == null || valeur.isBlank() ? "" : libelle + " : " + valeur;
    }

    private static String premier(String... valeurs) {
        return Stream.of(valeurs).filter(v -> v != null && !v.isBlank()).findFirst().orElse("");
    }
}

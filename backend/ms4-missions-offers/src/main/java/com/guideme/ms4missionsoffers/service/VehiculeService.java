package com.guideme.ms4missionsoffers.service;

import com.guideme.ms4missionsoffers.web.dto.Vehicule;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class VehiculeService {
    private final JdbcTemplate sql;
    private final PlanningService planning;

    public VehiculeService(JdbcTemplate sql, PlanningService planning) {
        this.sql = sql;
        this.planning = planning;
    }

    private Vehicule lire(ResultSet r, boolean photo) throws SQLException {
        return new Vehicule(r.getString("marque"), r.getString("modele"), r.getString("categorie"),
                r.getInt("places"), r.getBoolean("climatisation"), r.getInt("bagages"),
                r.getBoolean("disponible"), photo ? r.getString("photo") : null);
    }

    public Vehicule obtenir(long chauffeur) {
        return sql.query("select * from vehicules where chauffeur=?", (r,n) -> lire(r,true), chauffeur)
                .stream().findFirst().orElse(null);
    }

    // Ne pas charger les images dans les résultats de recherche.
    public Map<Long,Vehicule> resumes() {
        Map<Long,Vehicule> resultat = new HashMap<>();
        sql.query("select chauffeur,marque,modele,categorie,places,climatisation,bagages,disponible from vehicules",
                r -> { resultat.put(r.getLong("chauffeur"), lire(r,false)); });
        return resultat;
    }

    @Transactional
    public Vehicule enregistrer(long chauffeur, Vehicule v) {
        if (invalide(v.marque()) || invalide(v.modele()) || invalide(v.type())
                || v.places() == null || v.places() < 1 || v.places() > 100
                || v.bagages() == null || v.bagages() < 0 || v.bagages() > 200
                || v.climatisation() == null || v.disponible() == null)
            throw new IllegalArgumentException("Vérifiez la fiche véhicule, les places et les bagages.");
        String photo = photo(v.photo());
        planning.verrouiller(chauffeur);
        sql.update("""
                MERGE INTO vehicules (chauffeur,marque,modele,categorie,places,climatisation,bagages,disponible,photo)
                KEY(chauffeur) VALUES (?,?,?,?,?,?,?,?,?)
                """, chauffeur, v.marque().strip(), v.modele().strip(), v.type().strip(),
                v.places(), v.climatisation(), v.bagages(), v.disponible(), photo);
        return obtenir(chauffeur);
    }

    private boolean invalide(String champ) {
        return champ == null || champ.isBlank() || champ.length() > 60;
    }

    private String photo(String valeur) {
        if (valeur == null || valeur.isBlank()) return null;
        String prefixe = "data:image/jpeg;base64,";
        if (!valeur.startsWith(prefixe) || valeur.length() > 500000)
            throw new IllegalArgumentException("Photo JPEG invalide ou trop volumineuse.");
        var lecteur = ImageIO.getImageReadersByFormatName("JPEG").next();
        try (var flux = new MemoryCacheImageInputStream(new ByteArrayInputStream(
                Base64.getDecoder().decode(valeur.substring(prefixe.length()))))) {
            lecteur.setInput(flux);
            if (lecteur.getWidth(0) > 1200 || lecteur.getHeight(0) > 1200)
                throw new IOException();
            var sortie = new ByteArrayOutputStream();
            ImageIO.write(lecteur.read(0), "jpeg", sortie);
            String resultat = prefixe + Base64.getEncoder().encodeToString(sortie.toByteArray());
            if (resultat.length() > 500000) throw new IOException();
            return resultat;
        } catch (IOException | IllegalArgumentException erreur) {
            throw new IllegalArgumentException("Photo illisible ou trop grande.");
        } finally {
            lecteur.dispose();
        }
    }
}

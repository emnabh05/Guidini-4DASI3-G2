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
import java.util.List;
import java.util.ArrayList;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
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
        return new Vehicule(r.getLong("id"), r.getString("marque"), r.getString("modele"), r.getString("categorie"),
                r.getInt("places"), r.getBoolean("climatisation"), r.getInt("bagages"),
                r.getBoolean("disponible"), photo ? r.getString("photo") : null);
    }

    // Le premier véhicule disponible est la vitrine de l'offre pour les anciens clients.
    public List<Vehicule> lister(long chauffeur) {
        return sql.query("select * from vehicules where chauffeur=? order by disponible desc, id",
                (r,n) -> lire(r,true), chauffeur);
    }

    public Vehicule obtenir(long chauffeur) {
        return lister(chauffeur).stream().findFirst().orElse(null);
    }

    public Map<Long,List<Vehicule>> resumes() {
        Map<Long,List<Vehicule>> resultat = new HashMap<>();
        sql.query("select id,chauffeur,marque,modele,categorie,places,climatisation,bagages,disponible from vehicules order by disponible desc,id",
                r -> { resultat.computeIfAbsent(r.getLong("chauffeur"), k -> new ArrayList<>()).add(lire(r,false)); });
        return resultat;
    }

    @Transactional
    public Vehicule enregistrer(long chauffeur, Vehicule v) {
        planning.verrouiller(chauffeur);
        var courant = obtenir(chauffeur);
        Long id = v.id() != null ? v.id() : (courant == null ? null : courant.id());
        return sauvegarder(chauffeur, id, v).stream()
                .filter(f -> id == null || f.id().equals(id)).findFirst().orElseThrow();
    }

    private void verifier(int lignes) {
        if (lignes != 1) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Véhicule introuvable.");
    }

    @Transactional
    public List<Vehicule> supprimer(long chauffeur, long id) {
        planning.verrouiller(chauffeur);
        verifier(sql.update("delete from vehicules where chauffeur=? and id=?", chauffeur, id));
        return lister(chauffeur);
    }

    @Transactional
    public List<Vehicule> sauvegarder(long chauffeur, Long id, Vehicule v) {
        if (invalide(v.marque()) || invalide(v.modele()) || invalide(v.type())
                || v.places() == null || v.places() < 1 || v.places() > 100
                || v.bagages() == null || v.bagages() < 0 || v.bagages() > 200
                || v.climatisation() == null || v.disponible() == null)
            throw new IllegalArgumentException("Vérifiez la fiche véhicule, les places et les bagages.");
        String photo = photo(v.photo());
        planning.verrouiller(chauffeur);
        if (id == null) {
            sql.update("""
                    INSERT INTO vehicules (chauffeur,marque,modele,categorie,places,climatisation,bagages,disponible,photo)
                    VALUES (?,?,?,?,?,?,?,?,?)
                    """, chauffeur, v.marque().strip(), v.modele().strip(), v.type().strip(),
                    v.places(), v.climatisation(), v.bagages(), v.disponible(), photo);
        } else {
            verifier(sql.update("""
                    UPDATE vehicules SET marque=?, modele=?, categorie=?, places=?, climatisation=?,
                    bagages=?, disponible=?, photo=? WHERE chauffeur=? AND id=?
                    """, v.marque().strip(), v.modele().strip(), v.type().strip(), v.places(),
                    v.climatisation(), v.bagages(), v.disponible(), photo, chauffeur, id));
        }
        return lister(chauffeur);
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

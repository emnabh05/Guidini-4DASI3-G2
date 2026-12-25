package com.guidini.ms2.web.controller;

import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

/** Envoi des photos de produits (prestataire et administrateur). */
@RestController
@Tag(name = "Images", description = "Envoi des photos de produits")
@RequestMapping("/api/images")
public class ImageController {
    private final Path dossier;
    /** Adresse vue par le navigateur (la passerelle), et non l'adresse interne de MS2. */
    private final String urlPublique;

    public ImageController(@Value("${guidini.images.dossier:./data/images}") String dossier,
            @Value("${guidini.images.url-publique:http://localhost:8080}") String urlPublique) {
        this.dossier = Path.of(dossier);
        this.urlPublique = urlPublique;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, String> envoyer(@RequestParam MultipartFile fichier, HttpServletRequest request)
            throws IOException {
        AccesUtilisateur.gestionnaire(request);
        byte[] contenu = fichier.getBytes();
        // Le nom et le type annonces par le navigateur ne sont pas fiables : on lit le contenu.
        String nom = UUID.randomUUID() + "." + extension(contenu);
        Files.createDirectories(dossier);
        Files.write(dossier.resolve(nom), contenu);
        return Map.of("url", urlPublique + "/images/" + nom);
    }

    private static String extension(byte[] c) {
        if (commence(c, 0, 0xFF, 0xD8, 0xFF)) return "jpg";
        if (commence(c, 0, 0x89, 'P', 'N', 'G')) return "png";
        if (commence(c, 0, 'R', 'I', 'F', 'F') && commence(c, 8, 'W', 'E', 'B', 'P')) return "webp";
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image JPG, PNG ou WebP attendue.");
    }

    private static boolean commence(byte[] contenu, int debut, int... signature) {
        if (contenu.length < debut + signature.length) return false;
        byte[] attendu = new byte[signature.length];
        for (int i = 0; i < signature.length; i++) attendu[i] = (byte) signature[i];
        return Arrays.equals(contenu, debut, debut + signature.length, attendu, 0, attendu.length);
    }
}

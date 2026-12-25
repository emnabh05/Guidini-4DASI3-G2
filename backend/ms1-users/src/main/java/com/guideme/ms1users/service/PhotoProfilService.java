package com.guideme.ms1users.service;

import com.guideme.ms1users.dto.PhotoResponse;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.exception.ResourceNotFoundException;
import com.guideme.ms1users.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
@Transactional
public class PhotoProfilService {

    /** Taille maximale du texte base64 (environ 150 Ko d'image). */
    private static final int TAILLE_MAX = 200_000;

    private final UtilisateurRepository repository;

    @Transactional(readOnly = true)
    public PhotoResponse get(Long id) {
        return new PhotoResponse(findOrThrow(id).getPhoto());
    }

    public PhotoResponse definir(Long id, String photo) {
        if (photo == null || !photo.startsWith("data:image/") || !photo.contains(";base64,")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image invalide");
        }
        if (photo.length() > TAILLE_MAX) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image trop volumineuse (150 Ko maximum)");
        }
        Utilisateur u = findOrThrow(id);
        u.setPhoto(photo);
        repository.save(u);
        return new PhotoResponse(photo);
    }

    public void supprimer(Long id) {
        Utilisateur u = findOrThrow(id);
        u.setPhoto(null);
        repository.save(u);
    }

    private Utilisateur findOrThrow(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur introuvable : " + id));
    }
}
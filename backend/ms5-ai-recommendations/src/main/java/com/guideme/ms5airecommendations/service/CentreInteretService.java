package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.domain.CentreInteret;
import com.guideme.ms5airecommendations.exception.RessourceIntrouvableException;
import com.guideme.ms5airecommendations.repository.CentreInteretRepository;
import com.guideme.ms5airecommendations.repository.InteractionRepository;
import com.guideme.ms5airecommendations.repository.InteretsTouristeRepository;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@Transactional
public class CentreInteretService {

    private final CentreInteretRepository repository;
    private final InteractionRepository interactions;
    private final InteretsTouristeRepository interets;

    public CentreInteretService(CentreInteretRepository repository, InteractionRepository interactions,
            InteretsTouristeRepository interets) {
        this.repository = repository;
        this.interactions = interactions;
        this.interets = interets;
    }

    public CentreInteret creer(String code, String libelle, List<String> motsCles) {
        if (repository.existsByCode(code)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce code existe déjà : " + code);
        }
        return repository.save(new CentreInteret(code, libelle, motsCles));
    }

    @Transactional(readOnly = true)
    public List<CentreInteret> lister() {
        return repository.findAll(Sort.by("id"));
    }

    @Transactional(readOnly = true)
    public CentreInteret consulter(Long id) {
        return repository.findById(id).orElseThrow(
                () -> new RessourceIntrouvableException("Centre d'intérêt introuvable : " + id));
    }

    public CentreInteret modifier(Long id, String libelle, List<String> motsCles) {
        CentreInteret centre = consulter(id);
        centre.modifier(libelle, motsCles);
        return centre;
    }

    /** Retire aussi ce centre des choix et des actions des touristes. */
    public void supprimer(Long id) {
        CentreInteret centre = consulter(id);
        interactions.deleteByTheme(centre.getCode());
        interets.findByThemesContaining(centre.getCode())
                .forEach(profil -> profil.getThemes().remove(centre.getCode()));
        repository.delete(centre);
    }
}

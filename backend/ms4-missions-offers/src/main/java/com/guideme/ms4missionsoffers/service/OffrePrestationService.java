package com.guideme.ms4missionsoffers.service;

import com.guideme.ms4missionsoffers.domain.OffrePrestation;
import com.guideme.ms4missionsoffers.domain.Mission;
import com.guideme.ms4missionsoffers.domain.StatutOffre;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import com.guideme.ms4missionsoffers.exception.RessourceIntrouvableException;
import com.guideme.ms4missionsoffers.repository.OffrePrestationRepository;
import com.guideme.ms4missionsoffers.web.dto.OffreDemande;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class OffrePrestationService {
    private final OffrePrestationRepository repository;
    private final java.time.Clock horloge;

    public OffrePrestationService(OffrePrestationRepository repository, java.time.Clock horloge) {
        this.horloge = horloge;
        this.repository = repository;
    }

    public List<OffrePrestation> lister() {
        return repository.findAll();
    }

    public OffrePrestation rechercher(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Offre de prestation introuvable (id=" + id + ")"));
    }

    @Transactional
    public OffrePrestation creer(OffreDemande saisie, long professionnelId) {
        valider(saisie);
        OffrePrestation offre = new OffrePrestation(professionnelId, saisie.tarifPropose(), saisie.message());
        offre.definirDisponibilite(saisie.services(), saisie.localisation(), saisie.langue(),
                saisie.typePrestation(), saisie.disponibleDu(), saisie.disponibleAu());
        return repository.save(offre);
    }

    @Transactional
    public OffrePrestation modifier(Long id, OffreDemande saisie) {
        valider(saisie);
        OffrePrestation entite = rechercher(id);
        entite.modifier(saisie.tarifPropose(), saisie.message());
        entite.definirDisponibilite(saisie.services(), saisie.localisation(), saisie.langue(),
                saisie.typePrestation(), saisie.disponibleDu(), saisie.disponibleAu());
        return entite;
    }

    @Transactional
    public void supprimer(Long id) {
        repository.delete(rechercher(id));
    }

    List<OffrePrestation> compatibles(Mission mission) {
        return java.util.Arrays.stream(TypePrestation.values())
                .filter(type -> mission.placesPour(type) > 0)
                .flatMap(type -> repository.findByStatutAndLocalisationIgnoreCaseAndLangueIgnoreCaseAndTypePrestationAndDisponibleDuLessThanEqualAndDisponibleAuGreaterThanEqual(
                        StatutOffre.PUBLIEE, mission.getLieu().strip(), mission.getLangue(), type,
                        mission.getDateDebut(), mission.getDateFin()).stream())
                .toList();
    }

    private void valider(OffreDemande saisie) {
        if (saisie.services() == null || saisie.services().isBlank()
                || saisie.localisation() == null || saisie.localisation().isBlank()
                || saisie.langue() == null || saisie.langue().isBlank()
                || saisie.typePrestation() == null || saisie.disponibleDu() == null
                || saisie.disponibleAu() == null || saisie.disponibleAu().isBefore(saisie.disponibleDu())) {
            throw new IllegalArgumentException("Renseigne les services, la localisation, la langue, le type et les disponibilités.");
        }
        if (saisie.disponibleDu().isBefore(horloge.instant().atZone(java.time.ZoneId.of("Africa/Tunis")).toLocalDate())) {
            throw new IllegalArgumentException("La date de début ne peut pas être dans le passé.");
        }
        if (saisie.tarifPropose() == null || saisie.tarifPropose().signum() < 0) {
            throw new IllegalArgumentException("Le tarif proposé doit être positif ou nul.");
        }
    }
}

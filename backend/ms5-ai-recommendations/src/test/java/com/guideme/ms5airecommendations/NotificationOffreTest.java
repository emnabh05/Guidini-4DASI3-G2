package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.domain.InteretsTouriste;
import com.guideme.ms5airecommendations.messaging.NotificationOffreEvent;
import com.guideme.ms5airecommendations.messaging.ProduitPublieEvent;
import com.guideme.ms5airecommendations.repository.InteretsTouristeRepository;
import com.guideme.ms5airecommendations.service.NotificationOffreService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-notif-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
class NotificationOffreTest {

    @Autowired NotificationOffreService service;
    @Autowired InteretsTouristeRepository interets;

    @Test
    void seuls_les_touristes_interesses_sont_notifies_une_fois() {
        interets.save(new InteretsTouriste(901L, Set.of("DESERT")));
        interets.save(new InteretsTouriste(902L, Set.of("DESERT", "AVENTURE")));
        interets.save(new InteretsTouriste(903L, Set.of("GASTRONOMIE")));

        List<NotificationOffreEvent> envoyees = service.notifier(new ProduitPublieEvent(
                7L, "Aventure dans le désert", "Excursion en 4x4 au Sahara", "ACTIVITE", null, "Douz"));

        assertEquals(Set.of(901L, 902L), envoyees.stream().map(NotificationOffreEvent::idTouriste).collect(java.util.stream.Collectors.toSet()));
        assertEquals(2, envoyees.size());
        assertTrue(envoyees.get(0).message().contains("Aventure dans le désert"));
    }

    @Test
    void produit_sans_theme_ne_notifie_personne() {
        assertTrue(service.notifier(new ProduitPublieEvent(8L, "Visite", "Rien de particulier", "ACTIVITE", null, "Tunis")).isEmpty());
    }
}

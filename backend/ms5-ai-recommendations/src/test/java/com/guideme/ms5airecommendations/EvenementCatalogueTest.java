package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.InteretsTouriste;
import com.guideme.ms5airecommendations.messaging.FluxNotificationsSse;
import com.guideme.ms5airecommendations.messaging.EvenementMs2;
import com.guideme.ms5airecommendations.messaging.NotificationOffreEvent;
import com.guideme.ms5airecommendations.repository.InteretsTouristeRepository;
import com.guideme.ms5airecommendations.service.EvenementCatalogueService;
import org.apache.kafka.common.header.internals.RecordHeaders;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.kafka.support.serializer.JacksonJsonDeserializer;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.nio.charset.StandardCharsets;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-ms2-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
class EvenementCatalogueTest {

    /** Exemple conforme au contrat ProductEvent de MS2. */
    private static final String JSON = """
            {"eventId":"e-1","eventType":"PRODUCT_PUBLISHED","schemaVersion":1,"source":"MS2","resourceType":"PRODUCT",
             "resourceId":12,"resourceTitle":"Bivouac","category":"CIRCUIT","senderId":1,"recipientId":4,
             "recipientRole":"PRESTATAIRE","status":"PUBLIEE","refusalReason":null,"timestamp":"2026-12-10T10:00:00Z"}""";

    @Autowired EvenementCatalogueService service;
    @Autowired InteretsTouristeRepository interets;
    @MockitoBean ProduitClient catalogue;
    @MockitoSpyBean FluxNotificationsSse sortie;

    @Test
    void une_publication_de_MS2_notifie_une_seule_fois() {
        interets.save(new InteretsTouriste(701L, Set.of("DESERT")));
        when(catalogue.produit(12L)).thenReturn(
                new ProduitDto(12L, "Bivouac", "Nuit dans le désert", "CIRCUIT", null, "Douz", null, null, null));

        EvenementMs2 evenement;
        try (var lecteur = new JacksonJsonDeserializer<>(EvenementMs2.class, false)) {
            evenement = lecteur.deserialize("ms2.product.events", new RecordHeaders(), JSON.getBytes(StandardCharsets.UTF_8));
        }
        service.traiter(evenement);
        service.traiter(evenement); // doublon : ignore
        service.traiter(new EvenementMs2("e-2", "PRODUCT_SUBMITTED", "PRODUCT", 12L, "Bivouac", "CIRCUIT"));

        ArgumentCaptor<NotificationOffreEvent> envoyee = ArgumentCaptor.forClass(NotificationOffreEvent.class);
        verify(sortie, times(1)).emettre(envoyee.capture());
        assertEquals(701L, envoyee.getValue().idTouriste());
        assertEquals("Douz", envoyee.getValue().destination());
    }
}

package com.guidini.ms2.messaging;

import com.guidini.ms2.domain.CategorieProduit;
import com.guidini.ms2.domain.StatutPublication;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.clients.producer.RecordMetadata;
import org.apache.kafka.common.TopicPartition;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.kafka.support.serializer.JacksonJsonSerializer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ProductEventProducerTest {
    private static final String TOPIC = "ms2.product.events";
    private final JsonMapper mapper = JsonMapper.builder().build();
    private final EvenementOutboxRepository outbox = mock(EvenementOutboxRepository.class);
    @SuppressWarnings("unchecked")
    private final KafkaTemplate<String, Object> kafka = mock(KafkaTemplate.class);
    private final ProductEventProducer producer = new ProductEventProducer(outbox, kafka, mapper, TOPIC);

    private ProductEvent evenement(long id) {
        return ProductEvent.soumission(ProductEventType.PRODUCT_SUBMITTED, ProductEvent.RESOURCE_PRODUCT, id,
                "Découverte de Sidi Bou Saïd", CategorieProduit.ACTIVITE, 5L, StatutPublication.EN_ATTENTE);
    }

    private EvenementOutbox ligne(long idLigne, ProductEvent e) {
        EvenementOutbox l = new EvenementOutbox(e.eventId(), e.cleKafka(), mapper.writeValueAsString(e));
        org.springframework.test.util.ReflectionTestUtils.setField(l, "id", idLigne);
        return l;
    }

    private CompletableFuture<SendResult<String, Object>> ok(ProductEvent e) {
        return CompletableFuture.completedFuture(new SendResult<>(new ProducerRecord<>(TOPIC, e.cleKafka(), e),
                new RecordMetadata(new TopicPartition(TOPIC, 0), 0, 0, 0L, 0, 0)));
    }

    @Test
    void envoieDansLOrdreAvecLaCleEtSupprimeApresConfirmation() {
        ProductEvent e1 = evenement(12), e2 = evenement(13);
        when(outbox.findTop20ByOrderByIdAsc()).thenReturn(List.of(ligne(1, e1), ligne(2, e2)));
        when(kafka.send(eq(TOPIC), anyString(), any())).thenAnswer(i -> ok((ProductEvent) i.getArgument(2)));
        assertEquals(2, producer.envoyerEvenementsEnAttente());
        var ordre = inOrder(kafka, outbox);
        ordre.verify(kafka).send(TOPIC, "PRODUCT:12", e1);
        ordre.verify(outbox).deleteById(1L);
        ordre.verify(kafka).send(TOPIC, "PRODUCT:13", e2);
        ordre.verify(outbox).deleteById(2L);
    }

    @Test
    void kafkaIndisponibleGardeLEvenementEtArreteLEnvoiSansErreur() {
        ProductEvent e1 = evenement(12), e2 = evenement(13);
        when(outbox.findTop20ByOrderByIdAsc()).thenReturn(List.of(ligne(1, e1), ligne(2, e2)));
        when(kafka.send(anyString(), anyString(), any())).thenThrow(new IllegalStateException("broker indisponible"));
        assertDoesNotThrow(() -> assertEquals(0, producer.envoyerEvenementsEnAttente()));
        verify(outbox, never()).deleteById(any());
        verify(kafka, times(1)).send(anyString(), anyString(), any());   // le 2e n'est pas depasse : l'ordre est garanti
    }

    @Test
    void unEchecAsynchroneGardeAussiLEvenement() {
        ProductEvent e1 = evenement(12);
        when(outbox.findTop20ByOrderByIdAsc()).thenReturn(List.of(ligne(1, e1)));
        when(kafka.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.failedFuture(new RuntimeException("timeout")));
        assertEquals(0, producer.envoyerEvenementsEnAttente());
        verify(outbox, never()).deleteById(any());
    }

    @Test
    void uneLigneIllisibleNeBloquePasLesSuivantes() {
        ProductEvent bon = evenement(13);
        EvenementOutbox cassee = new EvenementOutbox("x", "PRODUCT:1", "pas du json");
        org.springframework.test.util.ReflectionTestUtils.setField(cassee, "id", 1L);
        when(outbox.findTop20ByOrderByIdAsc()).thenReturn(List.of(cassee, ligne(2, bon)));
        when(kafka.send(eq(TOPIC), anyString(), any())).thenAnswer(i -> ok((ProductEvent) i.getArgument(2)));
        assertEquals(1, producer.envoyerEvenementsEnAttente());
        verify(outbox).deleteById(1L);
        verify(outbox).deleteById(2L);
    }

    @Test
    void leJsonPublieRespecteLeContratAttenduParMs7() throws Exception {
        try (JacksonJsonSerializer<Object> serialiseur = new JacksonJsonSerializer<>()) {
            byte[] octets = serialiseur.serialize(TOPIC, evenement(12));
            JsonNode json = mapper.readTree(octets);
            assertEquals("PRODUCT_SUBMITTED", json.get("eventType").asString());
            assertEquals(1, json.get("schemaVersion").asInt());
            assertEquals("MS2", json.get("source").asString());
            assertEquals("PRODUCT", json.get("resourceType").asString());
            assertEquals(12, json.get("resourceId").asLong());
            assertEquals("Découverte de Sidi Bou Saïd", json.get("resourceTitle").asString());
            assertEquals("ACTIVITE", json.get("category").asString());
            assertEquals(5, json.get("senderId").asLong());
            assertTrue(json.get("recipientId").isNull());
            assertEquals("ADMIN", json.get("recipientRole").asString());
            assertEquals("EN_ATTENTE", json.get("status").asString());
            assertTrue(json.get("refusalReason").isNull());
            assertDoesNotThrow(() -> java.time.Instant.parse(json.get("timestamp").asString()));
            assertDoesNotThrow(() -> java.util.UUID.fromString(json.get("eventId").asString()));
            assertEquals(14, json.size());
        }
    }
}

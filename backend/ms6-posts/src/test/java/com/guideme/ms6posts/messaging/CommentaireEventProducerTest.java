package com.guideme.ms6posts.messaging;

import org.apache.kafka.clients.producer.ProducerRecord;
import org.apache.kafka.clients.producer.RecordMetadata;
import org.apache.kafka.common.TopicPartition;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.kafka.support.serializer.JacksonJsonSerializer;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CommentaireEventProducerTest {

    private static final String TOPIC = "ms6.commentaire.events";
    private final JsonMapper mapper = JsonMapper.builder().build();
    private final EvenementOutboxRepository outbox = mock(EvenementOutboxRepository.class);
    @SuppressWarnings("unchecked")
    private final KafkaTemplate<String, Object> kafka = mock(KafkaTemplate.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<KafkaTemplate<String, Object>> kafkaProvider = mock(ObjectProvider.class);

    private CommentaireEventProducer creerProducteur(boolean enabled) {
        when(kafkaProvider.getIfAvailable()).thenReturn(kafka);
        return new CommentaireEventProducer(outbox, kafkaProvider, mapper, TOPIC, enabled);
    }

    private CommentaireEvent evenement(long commentaireId, long postId) {
        return CommentaireEvent.nouveauCommentaire(
                postId,
                "Découverte de Sidi Bou Saïd",
                commentaireId,
                2L,
                "Sarra Trabelsi",
                1L
        );
    }

    private EvenementOutbox ligne(long idLigne, CommentaireEvent e) {
        EvenementOutbox l = new EvenementOutbox(String.valueOf(e.postId()), mapper.writeValueAsString(e));
        ReflectionTestUtils.setField(l, "id", idLigne);
        return l;
    }

    private CompletableFuture<SendResult<String, Object>> ok(CommentaireEvent e) {
        String cle = String.valueOf(e.postId());
        return CompletableFuture.completedFuture(new SendResult<>(
                new ProducerRecord<>(TOPIC, cle, e),
                new RecordMetadata(new TopicPartition(TOPIC, 0), 0, 0, 0L, 0, 0)));
    }

    @Test
    void envoiConfirmeSupprimeLesLignesDansLOrdre() {
        CommentaireEventProducer producer = creerProducteur(true);
        CommentaireEvent e1 = evenement(10L, 100L);
        CommentaireEvent e2 = evenement(11L, 100L);
        when(outbox.findTop50ByOrderByIdAsc()).thenReturn(List.of(ligne(1L, e1), ligne(2L, e2)));
        when(kafka.send(eq(TOPIC), anyString(), any())).thenAnswer(i -> ok((CommentaireEvent) i.getArgument(2)));

        assertEquals(2, producer.envoyerEvenementsEnAttente());

        var ordre = inOrder(kafka, outbox);
        ordre.verify(kafka).send(TOPIC, "100", e1);
        ordre.verify(outbox).deleteById(1L);
        ordre.verify(kafka).send(TOPIC, "100", e2);
        ordre.verify(outbox).deleteById(2L);
    }

    @Test
    void kafkaEnEchecConserveLaLigneEtPreserveLOrdre() {
        CommentaireEventProducer producer = creerProducteur(true);
        CommentaireEvent e1 = evenement(10L, 100L);
        CommentaireEvent e2 = evenement(11L, 101L);
        when(outbox.findTop50ByOrderByIdAsc()).thenReturn(List.of(ligne(1L, e1), ligne(2L, e2)));
        when(kafka.send(anyString(), anyString(), any()))
                .thenReturn(CompletableFuture.failedFuture(new RuntimeException("broker indisponible")));

        assertDoesNotThrow(() -> assertEquals(0, producer.envoyerEvenementsEnAttente()));

        verify(outbox, never()).deleteById(any());
        // Le second événement n'est pas envoyé avant confirmation du premier : l'ordre est conservé.
        verify(kafka, times(1)).send(anyString(), anyString(), any());
    }

    @Test
    void kafkaDesactiveNeFaitRien() {
        CommentaireEventProducer producer = creerProducteur(false);

        assertEquals(0, producer.envoyerEvenementsEnAttente());

        verifyNoInteractions(outbox, kafka);
    }

    @Test
    void jsonProduitContientTimestampEnChaineIsoEtRespecteLeContrat() {
        CommentaireEvent event = evenement(42L, 7L);
        try (JacksonJsonSerializer<Object> serialiseur = new JacksonJsonSerializer<>()) {
            byte[] octets = serialiseur.serialize(TOPIC, event);
            JsonNode json = mapper.readTree(octets);

            assertEquals(1, json.get("schemaVersion").asInt());
            assertEquals("MS6", json.get("source").asString());
            assertEquals("ms6:commentaire:42", json.get("eventId").asString());
            assertEquals("COMMENT_ADDED", json.get("eventType").asString());
            assertEquals(7L, json.get("postId").asLong());
            assertEquals("Découverte de Sidi Bou Saïd", json.get("postTitle").asString());
            assertEquals(42L, json.get("commentaireId").asLong());
            assertEquals(2L, json.get("auteurCommentaireId").asLong());
            assertEquals("Sarra Trabelsi", json.get("auteurCommentaireNom").asString());
            assertEquals(1L, json.get("recipientId").asLong());
            assertTrue(json.get("timestamp").isString(), "timestamp doit être une chaîne ISO, pas un nombre");
            assertDoesNotThrow(() -> Instant.parse(json.get("timestamp").asString()));
            assertEquals(11, json.size());
        }
    }
}

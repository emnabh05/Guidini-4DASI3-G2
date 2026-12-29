package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.client.PostClient;
import com.guideme.ms5airecommendations.client.PostDto;
import com.guideme.ms5airecommendations.domain.TypeInteraction;
import com.guideme.ms5airecommendations.messaging.EvenementCommentaire;
import com.guideme.ms5airecommendations.repository.InteractionRepository;
import com.guideme.ms5airecommendations.service.CommentaireService;
import feign.FeignException;
import org.apache.kafka.common.header.internals.RecordHeaders;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.kafka.support.serializer.JacksonJsonDeserializer;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-commentaire-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
class CommentaireTest {

    /** Exemple conforme au contrat CommentaireEvent de MS6. */
    private static final String JSON = """
            {"schemaVersion":1,"source":"MS6","eventId":"ms6:commentaire:9","eventType":"COMMENT_ADDED","postId":3,
             "postTitle":"Mon week-end","commentaireId":9,"auteurCommentaireId":801,"auteurCommentaireNom":"A B",
             "recipientId":4,"timestamp":"2026-12-10T10:00:00Z"}""";

    @Autowired CommentaireService service;
    @Autowired InteractionRepository interactions;
    @MockitoBean PostClient posts;

    @Test
    void unCommentaireCompteUneSeuleFoisPourLesThemesDuPost() {
        when(posts.post(3L)).thenReturn(new PostDto(3L, "Mon week-end", "Une nuit dans le désert"));
        EvenementCommentaire evenement;
        try (var lecteur = new JacksonJsonDeserializer<>(EvenementCommentaire.class, false)) {
            evenement = lecteur.deserialize("ms6.commentaire.events", new RecordHeaders(), JSON.getBytes(StandardCharsets.UTF_8));
        }
        service.traiter(evenement);
        service.traiter(evenement); // doublon : ignore

        var actions = interactions.findByIdTouriste(801L);
        assertEquals(1, actions.stream().filter(a -> a.getTheme().equals("DESERT")).count());
        assertTrue(actions.stream().allMatch(a -> a.getTypeAction() == TypeInteraction.COMMENTAIRE));
    }

    @Test
    void leTitreSuffitQuandMs6EstIndisponible() {
        when(posts.post(5L)).thenThrow(mock(FeignException.class));
        service.traiter(new EvenementCommentaire("ms6:commentaire:10", "COMMENT_ADDED", 5L, "Belle plage", 802L, null));
        assertTrue(interactions.findByIdTouriste(802L).stream().anyMatch(a -> a.getTheme().equals("PLAGE")));
    }
}

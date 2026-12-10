package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.domain.InteretsTouriste;
import com.guideme.ms5airecommendations.repository.InteretsTouristeRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-sse-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class NotificationTempsReelTest {

    @Autowired MockMvc mvc;
    @Autowired InteretsTouristeRepository interets;

    @Test
    void le_touriste_connecte_recoit_la_notification_sans_rafraichir() throws Exception {
        interets.save(new InteretsTouriste(801L, Set.of("DESERT")));
        interets.save(new InteretsTouriste(802L, Set.of("GASTRONOMIE")));

        MvcResult fluxConcerne = mvc.perform(get("/api/touristes/801/notifications/stream").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(request().asyncStarted()).andReturn();
        MvcResult fluxAutre = mvc.perform(get("/api/touristes/802/notifications/stream").accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(request().asyncStarted()).andReturn();

        mvc.perform(post("/api/touristes/offres-publiees").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idProduit\":9,\"titre\":\"Aventure dans le désert\",\"description\":\"4x4 au Sahara\","
                                + "\"categorie\":\"ACTIVITE\",\"destination\":\"Douz\"}"))
                .andExpect(status().isOk());

        String recu = fluxConcerne.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(recu.contains("event:connecte"), recu);
        assertTrue(recu.contains("event:notification"), recu);
        assertTrue(recu.contains("Aventure dans le désert"), recu);
        assertFalse(fluxAutre.getResponse().getContentAsString().contains("event:notification"));
    }
}

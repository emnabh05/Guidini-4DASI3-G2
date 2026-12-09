package com.guideme.ms5airecommendations.client;

import feign.RequestInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpHeaders;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Recopie le token JWT de l'appelant vers MS1, qui le verifie.
 * Pas de @Configuration : l'intercepteur ne doit concerner que les clients qui le declarent.
 */
public class TransmissionJeton {

    @Bean
    RequestInterceptor jetonDeLAppelant() {
        return appel -> {
            if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes requete) {
                String autorisation = requete.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
                if (autorisation != null) {
                    appel.header(HttpHeaders.AUTHORIZATION, autorisation);
                }
            }
        };
    }
}

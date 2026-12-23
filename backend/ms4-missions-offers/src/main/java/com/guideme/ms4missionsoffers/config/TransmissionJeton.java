package com.guideme.ms4missionsoffers.config;

import feign.RequestInterceptor;
import org.springframework.http.HttpHeaders;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * OpenFeign : relaie le Bearer token de l'utilisateur appelant vers les microservices appeles (le service appele le
 * revalide). Aucun secret de client n'est transmis entre services. Pas de @Configuration : declarer
 * {@code configuration = TransmissionJeton.class} sur chaque @FeignClient concerne.
 */
public class TransmissionJeton {

    @org.springframework.context.annotation.Bean
    RequestInterceptor jetonDeLAppelant() {
        return appel -> {
            if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes requete) {
                String autorisation = requete.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
                if (!appel.headers().containsKey(HttpHeaders.AUTHORIZATION) && autorisation != null && autorisation.regionMatches(true, 0, "Bearer ", 0, 7)) {
                    appel.header(HttpHeaders.AUTHORIZATION, autorisation);
                }
            }
        };
    }
}

package com.guideme.ms6posts.service;

import com.guideme.ms6posts.dto.AuteurInfo;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Résout l'identité des auteurs (nom, prénom, rôle) auprès de ms1-users avec mise en cache courte
 * et repli sur les champs enregistrés localement si ms1-users est indisponible.
 */
@Service
public class AuteurService {

    private static final long CACHE_TTL_SECONDS = 60;

    private final List<RestClient> clients;
    private final Map<Long, CachedAuteur> cache = new ConcurrentHashMap<>();

    public AuteurService(
            @Value("${ms1.url:http://localhost:8081}") String primaryUrl,
            @Value("${ms1.fallback-url:http://localhost:8080}") String fallbackUrl) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(1200);
        factory.setReadTimeout(2000);

        this.clients = List.of(primaryUrl, fallbackUrl).stream()
                .filter(u -> u != null && !u.isBlank())
                .distinct()
                .map(base -> RestClient.builder().baseUrl(base.trim()).requestFactory(factory).build())
                .toList();
    }

    public AuteurInfo resoudre(Long idAuteur, String nomLocal, String prenomLocal, String roleLocal) {
        if (idAuteur == null) {
            return AuteurInfo.fallback(null);
        }
        AuteurInfo remote = fetchCached(idAuteur);
        if (remote != null) {
            return remote;
        }
        if ((nomLocal != null && !nomLocal.isBlank()) || (prenomLocal != null && !prenomLocal.isBlank())) {
            return AuteurInfo.of(idAuteur, nomLocal, prenomLocal, roleLocal);
        }
        return AuteurInfo.fallback(idAuteur);
    }

    public Map<Long, AuteurInfo> resoudreTous(Collection<Long> ids) {
        Map<Long, AuteurInfo> result = new HashMap<>();
        if (ids == null) return result;
        for (Long id : ids.stream().filter(Objects::nonNull).distinct().toList()) {
            AuteurInfo info = fetchCached(id);
            if (info != null) {
                result.put(id, info);
            }
        }
        return result;
    }

    private AuteurInfo fetchCached(Long id) {
        CachedAuteur entry = cache.get(id);
        Instant now = Instant.now();
        if (entry != null && entry.expiresAt().isAfter(now)) {
            return entry.info();
        }
        AuteurInfo fetched = fetchFromMs1(id);
        if (fetched != null) {
            cache.put(id, new CachedAuteur(fetched, now.plusSeconds(CACHE_TTL_SECONDS)));
            return fetched;
        }
        return entry != null ? entry.info() : null;
    }

    private AuteurInfo fetchFromMs1(Long id) {
        for (RestClient client : clients) {
            try {
                Ms1UserDto user = client.get()
                        .uri("/api/utilisateurs/{id}", id)
                        .retrieve()
                        .body(Ms1UserDto.class);
                if (user != null) {
                    return AuteurInfo.of(id, user.nom(), user.prenom(), user.role());
                }
            } catch (Exception ignored) {
                // Essaie l'URL suivante ou utilise le repli local
            }
        }
        return null;
    }

    private record CachedAuteur(AuteurInfo info, Instant expiresAt) {}

    private record Ms1UserDto(Long idUtilisateur, String nom, String prenom, String role) {}
}


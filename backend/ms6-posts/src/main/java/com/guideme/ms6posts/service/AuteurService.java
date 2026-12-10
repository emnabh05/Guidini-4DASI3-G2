package com.guideme.ms6posts.service;

import com.guideme.ms6posts.client.Ms1UsersClient;
import com.guideme.ms6posts.dto.AuteurInfo;
import com.guideme.ms6posts.exception.BadRequestException;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Résout et vérifie l'identité des auteurs (nom, prénom, rôle) via OpenFeign vers ms1-users,
 * avec cache court (60 s) et repli local si ms1-users est temporairement indisponible.
 */
@Service
public class AuteurService {

    private static final Logger log = LoggerFactory.getLogger(AuteurService.class);
    private static final long CACHE_TTL_SECONDS = 60;

    private final Ms1UsersClient ms1UsersClient;
    private final Map<Long, CachedAuteur> cache = new ConcurrentHashMap<>();

    public AuteurService(Ms1UsersClient ms1UsersClient) {
        this.ms1UsersClient = ms1UsersClient;
    }

    /** Vérifie l'auteur auprès de MS1 (400 si MS1 confirme son absence) et retourne ses informations. */
    public AuteurInfo verifierEtResoudre(Long idAuteur, String nomLocal, String prenomLocal, String roleLocal) {
        if (idAuteur == null || idAuteur <= 0) {
            throw new BadRequestException("Identifiant d'auteur invalide.");
        }
        try {
            Ms1UsersClient.UtilisateurDto user = ms1UsersClient.consulterUtilisateur(idAuteur);
            if (user != null) {
                AuteurInfo info = AuteurInfo.of(idAuteur, user.nom(), user.prenom(), user.role());
                cache.put(idAuteur, new CachedAuteur(info, Instant.now().plusSeconds(CACHE_TTL_SECONDS)));
                return info;
            }
        } catch (FeignException.NotFound ex) {
            throw new BadRequestException("Utilisateur " + idAuteur + " introuvable dans MS1.");
        } catch (RuntimeException ex) {
            log.debug("MS1 indisponible lors de la vérification de l'auteur {} : {}", idAuteur, ex.getMessage());
        }
        return repliLocal(idAuteur, nomLocal, prenomLocal, roleLocal);
    }

    public AuteurInfo resoudre(Long idAuteur, String nomLocal, String prenomLocal, String roleLocal) {
        if (idAuteur == null) {
            return AuteurInfo.fallback(null);
        }
        AuteurInfo remote = fetchCached(idAuteur);
        if (remote != null) {
            return remote;
        }
        return repliLocal(idAuteur, nomLocal, prenomLocal, roleLocal);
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
        try {
            Ms1UsersClient.UtilisateurDto user = ms1UsersClient.consulterUtilisateur(id);
            if (user != null) {
                AuteurInfo info = AuteurInfo.of(id, user.nom(), user.prenom(), user.role());
                cache.put(id, new CachedAuteur(info, now.plusSeconds(CACHE_TTL_SECONDS)));
                return info;
            }
        } catch (RuntimeException ex) {
            log.debug("MS1 indisponible lors de la résolution de l'auteur {} : {}", id, ex.getMessage());
        }
        return entry != null ? entry.info() : null;
    }

    private static AuteurInfo repliLocal(Long idAuteur, String nomLocal, String prenomLocal, String roleLocal) {
        if ((nomLocal != null && !nomLocal.isBlank()) || (prenomLocal != null && !prenomLocal.isBlank())) {
            return AuteurInfo.of(idAuteur, nomLocal, prenomLocal, roleLocal);
        }
        return AuteurInfo.fallback(idAuteur);
    }

    private record CachedAuteur(AuteurInfo info, Instant expiresAt) {}
}

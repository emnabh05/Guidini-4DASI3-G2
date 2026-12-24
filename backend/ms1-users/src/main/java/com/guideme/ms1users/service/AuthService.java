package com.guideme.ms1users.service;

import com.guideme.ms1users.dto.LoginRequest;
import com.guideme.ms1users.dto.LoginResponse;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name = "guidini.legacy-login.enabled", havingValue = "true")
@Service
@RequiredArgsConstructor
public class AuthService {

    private final UtilisateurRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public LoginResponse login(LoginRequest req) {
        Utilisateur u = repository.findByEmail(req.email())
                .filter(x -> x.getMotDePasse() != null
                        && passwordEncoder.matches(req.motDePasse(), x.getMotDePasse()))
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Email ou mot de passe incorrect"));
        return new LoginResponse(jwtService.generate(u), "Bearer", u.getIdUtilisateur(),
                u.getNom(), u.getPrenom(), u.getEmail(), u.getRole(), u.getStatut());
    }
}
package com.guideme.ms1users.controller;

import com.guideme.ms1users.dto.LoginRequest;
import com.guideme.ms1users.dto.LoginResponse;
import com.guideme.ms1users.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name = "guidini.legacy-login.enabled", havingValue = "true")
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest req) {
        return authService.login(req);
    }
}
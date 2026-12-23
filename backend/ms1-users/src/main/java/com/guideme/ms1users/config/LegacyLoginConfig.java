package com.guideme.ms1users.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/** Ancien login MS1 (desactive par defaut, a supprimer a la fin du Sprint 8 apres validation de la migration). */
@Configuration
@ConditionalOnProperty(name = "guidini.legacy-login.enabled", havingValue = "true")
public class LegacyLoginConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}

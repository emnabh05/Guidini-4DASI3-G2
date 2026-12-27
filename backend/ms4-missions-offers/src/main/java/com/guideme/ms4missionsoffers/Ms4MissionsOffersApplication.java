package com.guideme.ms4missionsoffers;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.annotations.servers.Server;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.openfeign.EnableFeignClients;

@SpringBootApplication
@EnableFeignClients
@org.springframework.scheduling.annotation.EnableScheduling
@SecurityScheme(name = "jwt", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
// Swagger utilisable via la Gateway (8080, par defaut) ou en direct (8084).
@OpenAPIDefinition(servers = {
        @Server(url = "http://localhost:8080", description = "Via l'API Gateway"),
        @Server(url = "http://localhost:8084", description = "MS4 en direct")})
public class Ms4MissionsOffersApplication {
    @org.springframework.context.annotation.Bean
    java.time.Clock horloge() {
        return java.time.Clock.systemUTC();
    }

    public static void main(String[] args) {
        SpringApplication.run(Ms4MissionsOffersApplication.class, args);
    }
}

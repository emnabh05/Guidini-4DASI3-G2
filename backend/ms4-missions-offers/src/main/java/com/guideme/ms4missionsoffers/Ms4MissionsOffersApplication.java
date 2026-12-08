package com.guideme.ms4missionsoffers;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.openfeign.EnableFeignClients;

@SpringBootApplication
@EnableFeignClients
public class Ms4MissionsOffersApplication {
    public static void main(String[] args) {
        SpringApplication.run(Ms4MissionsOffersApplication.class, args);
    }
}

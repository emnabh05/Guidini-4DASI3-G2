package com.guideme.ms3_reservations_payments;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.client.discovery.EnableDiscoveryClient;
import org.springframework.cloud.openfeign.EnableFeignClients;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableDiscoveryClient
@EnableFeignClients(basePackages = "com.guideme.ms3_reservations_payments.client")
@EnableScheduling
public class Ms3ReservationsPaymentsApplication {

	public static void main(String[] args) {
		SpringApplication.run(Ms3ReservationsPaymentsApplication.class, args);
	}

}

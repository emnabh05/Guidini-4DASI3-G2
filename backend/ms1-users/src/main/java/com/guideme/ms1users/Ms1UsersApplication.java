package com.guideme.ms1users;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.openfeign.EnableFeignClients;

@SpringBootApplication
@EnableFeignClients
public class Ms1UsersApplication {

	public static void main(String[] args) {
		SpringApplication.run(Ms1UsersApplication.class, args);
	}

}

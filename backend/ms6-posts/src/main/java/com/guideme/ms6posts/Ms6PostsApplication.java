package com.guideme.ms6posts;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.cloud.openfeign.EnableFeignClients;

@SpringBootApplication
@EnableFeignClients
public class Ms6PostsApplication {

	public static void main(String[] args) {
		SpringApplication.run(Ms6PostsApplication.class, args);
	}

}

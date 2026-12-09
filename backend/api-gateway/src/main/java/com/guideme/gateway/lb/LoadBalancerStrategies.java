package com.guideme.gateway.lb;

import org.springframework.cloud.loadbalancer.annotation.LoadBalancerClient;
import org.springframework.context.annotation.Configuration;

/**
 * Atelier API Gateway, partie 3, question 3 : MS2 en Random, tous les autres services
 * gardent le Round Robin par defaut de Spring Cloud LoadBalancer.
 */
@Configuration
@LoadBalancerClient(name = "ms2-produit-offre-touristique", configuration = Ms2LoadBalancerConfig.class)
public class LoadBalancerStrategies {
}

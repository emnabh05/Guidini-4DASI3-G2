package com.guideme.ms6posts.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class AccueilController {

    @GetMapping("/")
    public Map<String, Object> accueil() {
        return Map.of(
                "service", "ms6-posts",
                "status", "UP",
                "frontend", "http://localhost:4200/communaute",
                "endpoints", List.of(
                        "GET /api/posts",
                        "POST /api/posts",
                        "GET /api/posts/{id}",
                        "GET /api/posts/auteur/{idAuteur}",
                        "GET /api/posts/{idPost}/commentaires",
                        "POST /api/posts/{idPost}/commentaires"
                )
        );
    }
}


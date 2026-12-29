package com.guideme.ms5airecommendations.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** MS6 : lecture publique des publications. */
@FeignClient(name = "ms6-posts", url = "${services.ms6.url:}")
public interface PostClient {

    @GetMapping("/api/posts/{id}")
    PostDto post(@PathVariable("id") Long id);
}

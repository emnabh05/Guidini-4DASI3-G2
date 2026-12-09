package com.guidini.ms2.web.dto;

import java.util.List;
import org.springframework.data.domain.Page;

public record PagePublique<T>(List<T> content, int page, int size, long totalElements, int totalPages) {
    public static <T> PagePublique<T> de(Page<T> page) {
        return new PagePublique<>(page.getContent(), page.getNumber(), page.getSize(),
                page.getTotalElements(), page.getTotalPages());
    }
}

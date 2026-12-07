package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** Une action du touriste rattachee a un theme. */
@Entity
@Table(name = "interactions")
public class Interaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long idTouriste;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TypeInteraction typeAction;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Theme theme;

    @Column(nullable = false)
    private LocalDateTime dateAction;

    protected Interaction() {
    }

    public Interaction(Long idTouriste, TypeInteraction typeAction, Theme theme, LocalDateTime dateAction) {
        this.idTouriste = idTouriste;
        this.typeAction = typeAction;
        this.theme = theme;
        this.dateAction = dateAction;
    }

    public TypeInteraction getTypeAction() {
        return typeAction;
    }

    public Theme getTheme() {
        return theme;
    }

    public LocalDateTime getDateAction() {
        return dateAction;
    }
}

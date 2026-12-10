package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** Une action du touriste rattachee a un centre d'interet. */
@Entity
@Table(name = "actions_touristes")
public class Interaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long idTouriste;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TypeInteraction typeAction;

    /** Code du centre d'interet. */
    @Column(nullable = false, length = 30)
    private String theme;

    @Column(nullable = false)
    private LocalDateTime dateAction;

    protected Interaction() {
    }

    public Interaction(Long idTouriste, TypeInteraction typeAction, String theme, LocalDateTime dateAction) {
        this.idTouriste = idTouriste;
        this.typeAction = typeAction;
        this.theme = theme;
        this.dateAction = dateAction;
    }

    public TypeInteraction getTypeAction() {
        return typeAction;
    }

    public String getTheme() {
        return theme;
    }

    public LocalDateTime getDateAction() {
        return dateAction;
    }
}

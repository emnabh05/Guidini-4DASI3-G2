package com.guideme.ms4missionsoffers.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.FetchType;
import jakarta.persistence.OrderColumn;

@Entity
@Table(name = "invitations")
public class Invitation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "mission_id", nullable = false)
    private Mission mission;

    @Column(nullable = false)
    private Long prestataireId;

    @Enumerated(EnumType.STRING)
    private TypePrestation typeProfessionnel;

    @Column(length = 2000)
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.VARCHAR)
    private StatutInvitation statut = StatutInvitation.EN_ATTENTE;

    @Version
    private Long version;

    @Column(precision = 12, scale = 3)
    private BigDecimal tarifPropose;

    private Instant notifieeLe;
    private Instant dateExpiration;
    private Instant rappelLe;
    private Instant expireeLe;

    public Instant getDateExpiration() { return dateExpiration; }
    public Instant getExpireeLe() { return expireeLe; }

    public boolean aRepondre() {
        return statut == StatutInvitation.EN_ATTENTE || statut == StatutInvitation.EN_NEGOCIATION;
    }

    public void renouveler(Instant depart) {
        Instant limite = mission.debut();
        Instant fin = depart.plusSeconds(mission.getDureeInvitationMinutes() * 60L);
        dateExpiration = fin.isBefore(limite) ? fin : limite;
        long secondes = java.time.Duration.between(depart, dateExpiration).getSeconds();
        rappelLe = dateExpiration.minusSeconds(Math.min(600, Math.max(0, secondes / 5)));
    }

    public void initialiserAncienDelai() {
        if (dateExpiration == null && aRepondre()) {
            Instant depart = historique.isEmpty() ? notifieeLe : historique.get(historique.size() - 1).horodatage();
            renouveler(depart == null ? mission.debut() : depart);
        }
    }

    public boolean estEchue(Instant maintenant) {
        return aRepondre() && dateExpiration != null && !maintenant.isBefore(dateExpiration);
    }

    public boolean prendreRappel(Instant maintenant) {
        if (!aRepondre() || rappelLe == null || maintenant.isBefore(rappelLe)) return false;
        rappelLe = null;
        return true;
    }

    public void expirer() {
        expireeLe = dateExpiration;
        statut = StatutInvitation.EXPIREE;
    }

    @Column(precision = 12, scale = 3)
    private BigDecimal tarifInitial;
    @Column(precision = 12, scale = 3)
    private BigDecimal tarifFinal;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "negociations", joinColumns = @JoinColumn(name = "invitation_id"))
    @OrderColumn(name = "rang")
    @org.hibernate.annotations.BatchSize(size = 50)
    private List<Echange> historique = new ArrayList<>();

    public BigDecimal getTarifInitial() { return tarifInitial; }
    public BigDecimal getTarifFinal() { return tarifFinal; }
    public List<Echange> getHistorique() { return List.copyOf(historique); }

    public boolean attendAgence() {
        return statut == StatutInvitation.EN_NEGOCIATION
                && historique.get(historique.size() - 1).auteurId().equals(prestataireId);
    }

    public void enregistrer(Echange.Action action, Long auteur, BigDecimal prix, Instant maintenant) {
        historique.add(new Echange(action, auteur, prix, maintenant));
        switch (action) {
            case PROPOSER -> {
                renouveler(maintenant);
                repondre(StatutInvitation.EN_NEGOCIATION, prix);
            }
            case ACCEPTER -> {
                tarifFinal = prix;
                repondre(StatutInvitation.ACCEPTEE, prix);
            }
            case REFUSER -> statut = StatutInvitation.REFUSEE;
            case RETIRER -> statut = StatutInvitation.RETIREE;
        }
    }

    public void retenir() {
        tarifFinal = tarifPropose;
        statut = StatutInvitation.RETENUE;
    }

    public boolean enCourse() {
        return statut == StatutInvitation.EN_ATTENTE || statut == StatutInvitation.EN_NEGOCIATION
                || statut == StatutInvitation.ACCEPTEE;
    }

    public void cloturer(StatutInvitation fin) { statut = fin; }

    protected Invitation() {
    }

    public Invitation(Mission mission, Long prestataireId, TypePrestation typeProfessionnel, String message, Instant maintenant) {
        this.mission = mission;
        this.prestataireId = prestataireId;
        this.typeProfessionnel = typeProfessionnel;
        this.message = message;
        if (!maintenant.isBefore(mission.debut())) throw new IllegalStateException("La mission a déjà commencé.");
        this.notifieeLe = maintenant;
        renouveler(maintenant);
        tarifInitial = mission.tarifPour(typeProfessionnel);
        tarifPropose = tarifInitial;
        if (tarifInitial != null) {
            historique.add(new Echange(Echange.Action.PROPOSER, mission.getCreateurId(), tarifInitial, notifieeLe));
        }
    }

    public void modifier(String message) {
        this.message = message;
    }

    public void repondre(StatutInvitation reponse, BigDecimal tarifPropose) {
        this.statut = reponse;
        this.tarifPropose = tarifPropose;
    }

    public BigDecimal getTarifPropose() {
        return tarifPropose;
    }

    public Instant getNotifieeLe() {
        return notifieeLe;
    }

    public Long getId() {
        return id;
    }

    public Mission getMission() {
        return mission;
    }

    public Long getPrestataireId() {
        return prestataireId;
    }

    public TypePrestation getTypeProfessionnel() {
        return typeProfessionnel == null ? mission.getTypePrestation() : typeProfessionnel;
    }

    public String getMessage() {
        return message;
    }

    public StatutInvitation getStatut() {
        return statut;
    }
}

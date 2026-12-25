package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.Echange;
import java.math.BigDecimal;

public record NegociationDemande(Echange.Action action, BigDecimal montant, Integer revision) {}

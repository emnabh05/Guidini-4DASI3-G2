package com.guideme.ms1users.dto;

import java.time.LocalDateTime;

/** Une ligne de l'historique. La date est nulle quand le service source ne la garde pas. */
public record EvenementHistorique(String action, String detail, LocalDateTime date) {}

package com.guideme.ms3_reservations_payments.validation;

import com.guideme.ms3_reservations_payments.dto.ReservationRequest;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.time.LocalDate;
import java.text.Normalizer;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class VoyageursValidesValidator implements ConstraintValidator<VoyageursValides, ReservationRequest> {
    private static final String NOM = "(?U)\\p{L}+(?:[ '\u2019-]\\p{L}+)+";
    @Override public boolean isValid(ReservationRequest r, ConstraintValidatorContext c) {
        if (r == null) return true;
        c.disableDefaultConstraintViolation(); boolean ok = true;
        int adults = r.nombreAdultes() == null ? 0 : r.nombreAdultes();
        int children = r.nombreEnfants() == null ? 0 : r.nombreEnfants();
        if (adults < 1) { add(c,"nombreAdultes","La réservation doit inclure au moins un adulte."); ok=false; }
        if (r.nombrePlaces() == null || adults + children != r.nombrePlaces()) { add(c,"nombrePlaces","Le total des voyageurs doit correspondre au nombre de places."); ok=false; }
        if (r.participants() == null || r.nombrePlaces() == null || r.participants().size() != r.nombrePlaces()) { add(c,"participants","Un nom complet est requis pour chaque place."); ok=false; }
        Set<String> uniques = new HashSet<>();
        if (r.participants() != null) for (int i=0;i<r.participants().size();i++) {
            String name = r.participants().get(i) == null ? "" : r.participants().get(i).trim().replaceAll("\\s+"," ");
            if (name.length()<2 || name.length()>50 || !name.matches(NOM)) { add(c,"participants","Chaque nom doit contenir 2 à 50 caractères et inclure prénom et nom."); ok=false; }
            String normalized = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}","").toLowerCase(Locale.ROOT);
            if (!uniques.add(normalized)) { add(c,"participants","Les noms des voyageurs doivent être distincts."); ok=false; }
        }
        if (r.dateExperience()!=null && r.dateExperience().toLocalDate().isBefore(LocalDate.now())) { add(c,"dateExperience","La date de l'expérience ne peut pas être passée."); ok=false; }
        return ok;
    }
    private static void add(ConstraintValidatorContext c,String field,String message){c.buildConstraintViolationWithTemplate(message).addPropertyNode(field).addConstraintViolation();}
}

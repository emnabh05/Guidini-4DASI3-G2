package com.guideme.ms3_reservations_payments.validation;

import com.guideme.ms3_reservations_payments.dto.ParticipantsRequest;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.text.Normalizer;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class ParticipantsValidesValidator implements ConstraintValidator<ParticipantsValides, ParticipantsRequest> {
    private static final String NOM = "(?U)\\p{L}+(?:[ '\u2019-]\\p{L}+)+";
    @Override public boolean isValid(ParticipantsRequest r, ConstraintValidatorContext c) {
        if (r == null || r.participants() == null) return true;
        c.disableDefaultConstraintViolation(); boolean ok=true; Set<String> uniques=new HashSet<>();
        for(String raw:r.participants()) {
            String nom=raw==null?"":raw.trim().replaceAll("\\s+"," ");
            if(nom.length()<2||nom.length()>50||!nom.matches(NOM)){c.buildConstraintViolationWithTemplate("Chaque nom doit contenir 2 à 50 caractères et inclure prénom et nom.").addPropertyNode("participants").addConstraintViolation();ok=false;}
            String normalized=Normalizer.normalize(nom,Normalizer.Form.NFD).replaceAll("\\p{M}","").toLowerCase(Locale.ROOT);
            if(!uniques.add(normalized)){c.buildConstraintViolationWithTemplate("Les noms des voyageurs doivent être distincts.").addPropertyNode("participants").addConstraintViolation();ok=false;}
        }
        return ok;
    }
}

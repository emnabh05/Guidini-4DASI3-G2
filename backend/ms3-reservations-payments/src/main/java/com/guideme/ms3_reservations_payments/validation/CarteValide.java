package com.guideme.ms3_reservations_payments.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Valide les données de carte en mémoire; le numéro, le CVV et l'OTP ne sont jamais persistés. */
@Documented
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = CarteValideValidator.class)
public @interface CarteValide {
    String message() default "Données de carte invalides";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

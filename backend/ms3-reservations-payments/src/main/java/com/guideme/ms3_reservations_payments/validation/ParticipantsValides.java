package com.guideme.ms3_reservations_payments.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.*;

@Documented
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = ParticipantsValidesValidator.class)
public @interface ParticipantsValides {
    String message() default "Noms de participants invalides";
    Class<?>[] groups() default {};
    Class<? extends Payload>[] payload() default {};
}

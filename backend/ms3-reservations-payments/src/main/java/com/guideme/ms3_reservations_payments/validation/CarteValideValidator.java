package com.guideme.ms3_reservations_payments.validation;

import com.guideme.ms3_reservations_payments.dto.PaiementRequest;
import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Locale;

public class CarteValideValidator implements ConstraintValidator<CarteValide, PaiementRequest> {
    private static final String NOM = "(?U)\\p{L}+(?:[ '\u2019-]\\p{L}+)+";

    @Override public boolean isValid(PaiementRequest r, ConstraintValidatorContext c) {
        if (r == null || r.mode() != ModePaiement.CARTE_BANCAIRE) return true;
        c.disableDefaultConstraintViolation();
        boolean ok = true;
        String numero = chiffres(r.numeroCarte());
        boolean visa = numero.matches("4(?:[0-9]{12}|[0-9]{15}|[0-9]{18})");
        boolean mc = numero.matches("(?:5[1-5][0-9]{14}|2(?:2(?:2[1-9]|[3-9][0-9])|[3-6][0-9]{2}|7(?:0[0-9]|1[0-9]|20))[0-9]{12})");
        if (!(visa || mc)) { add(c, "numeroCarte", "Numéro Visa ou Mastercard de longueur valide requis."); ok = false; }
        if ((visa || mc) && (!luhn(numero) || numero.chars().distinct().count() == 1)) { add(c, "numeroCarte", "Numéro de carte invalide."); ok = false; }
        String nom = r.titulaireCarte() == null ? "" : r.titulaireCarte().trim().replaceAll("\\s+", " ");
        if (nom.length() < 2 || nom.length() > 26 || !nom.matches(NOM)) { add(c, "titulaireCarte", "Nom du titulaire invalide (2 à 26 caractères, prénom et nom requis)."); ok = false; }
        try {
            YearMonth expiry = YearMonth.parse(r.expirationCarte(), DateTimeFormatter.ofPattern("MM/uu", Locale.ROOT));
            YearMonth now = YearMonth.now();
            if (expiry.isBefore(now) || expiry.isAfter(now.plusYears(10))) { add(c, "expirationCarte", "Carte expirée ou date au-delà de 10 ans."); ok = false; }
        } catch (DateTimeParseException | NullPointerException ex) { add(c, "expirationCarte", "Format d'expiration attendu : MM/AA."); ok = false; }
        if (r.cryptogramme() == null || !r.cryptogramme().matches("[0-9]{3}")) { add(c, "cryptogramme", "Le CVV doit contenir exactement 3 chiffres."); ok = false; }
        boolean echecOtpMax = r.simulationEchec() && r.otpEssais() != null && r.otpEssais() >= 3;
        if (!echecOtpMax && (r.codeSecure() == null || !r.codeSecure().matches("(?i)(?=.*[a-z])(?=.*[0-9])[a-z0-9]{6}"))) { add(c, "codeSecure", "Le code 3-D Secure doit contenir six caractères avec lettres et chiffres."); ok = false; }
        if (r.otpEssais() != null && (r.otpEssais() < 0 || r.otpEssais() > 3)) { add(c, "otpEssais", "Nombre de tentatives OTP invalide."); ok = false; }
        return ok;
    }
    private static void add(ConstraintValidatorContext c, String field, String msg) { c.buildConstraintViolationWithTemplate(msg).addPropertyNode(field).addConstraintViolation(); }
    private static String chiffres(String s) { return s == null ? "" : s.replaceAll("\\D", ""); }
    private static boolean luhn(String s) { int sum=0; boolean dbl=false; for(int i=s.length()-1;i>=0;i--){int n=s.charAt(i)-'0';if(dbl&&(n*=2)>9)n-=9;sum+=n;dbl=!dbl;}return !s.isEmpty()&&sum%10==0; }
}

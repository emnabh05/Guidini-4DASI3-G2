import { FormControl } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { codeSecure, cryptogrammeCarte, expirationCarte, luhnValide, nomComplet, numeroCarte } from './paiement.validators';

describe('validateurs de paiement', () => {
  it('accepte les numéros Visa et Mastercard valides par Luhn', () => {
    for (const numero of ['4242424242424242', '4000056655665556', '5555555555554444', '2223003122003222']) {
      expect(luhnValide(numero)).toBe(true);
      expect(numeroCarte()(new FormControl(numero))).toBeNull();
    }
  });

  it('refuse les répétitions, les longueurs invalides et une Mastercard hors plage', () => {
    expect(numeroCarte()(new FormControl('1111111111111111'))).toHaveProperty('repetitionCarte');
    expect(numeroCarte()(new FormControl('42424242'))).toHaveProperty('longueurCarte');
    expect(numeroCarte()(new FormControl('5100000000000000'))).toHaveProperty('luhnCarte');
    expect(numeroCarte()(new FormControl('5200000000000000'))).toHaveProperty('luhnCarte');
  });

  it('valide le nom, le CVV et l’expiration jusqu’à la fin du mois courant', () => {
    expect(nomComplet(2, 26)(new FormControl('Élise Ben-Hassine'))).toBeNull();
    expect(nomComplet(2, 26)(new FormControl('Emna'))).toHaveProperty('nomComplet');
    expect(cryptogrammeCarte(new FormControl('12'))).toHaveProperty('cryptogramme');
    const dateFixe = () => new Date(2026, 11, 25);
    const validateExpiration = expirationCarte(dateFixe);
    expect(validateExpiration(new FormControl('12/26'))).toBeNull();
    expect(validateExpiration(new FormControl('11/26'))).toHaveProperty('carteExpiree');
    expect(validateExpiration(new FormControl('12/36'))).toBeNull();
    expect(validateExpiration(new FormControl('01/37'))).toHaveProperty('expirationLointaine');
  });

  it('exige un code de six caractères mêlant lettres et chiffres', () => {
    expect(codeSecure(new FormControl('A7B2C9'))).toBeNull();
    expect(codeSecure(new FormControl('123456'))).toHaveProperty('codeSecure');
    expect(codeSecure(new FormControl('ABCDEF'))).toHaveProperty('codeSecure');
  });
});

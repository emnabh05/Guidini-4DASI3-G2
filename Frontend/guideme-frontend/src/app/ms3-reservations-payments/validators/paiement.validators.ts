import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const NOM = /^[\p{L}]+(?:[ '-][\p{L}]+)+$/u;

export function nomComplet(minimum: number, maximum: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valeur = String(control.value ?? '').trim().replace(/\s+/g, ' ');
    if (!valeur) return null;
    if (valeur.length < minimum || valeur.length > maximum) return { longueurNom: { minimum, maximum } };
    return NOM.test(valeur) ? null : { nomComplet: true };
  };
}

export function numeroCarte(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valeur = String(control.value ?? '').replace(/\D/g, '');
    if (!valeur) return null;
    if (!/^\d+$/.test(valeur)) return { chiffresCarte: true };
    if (/^(\d)\1+$/.test(valeur)) return { repetitionCarte: true };
    let marque: 'VISA' | 'MASTERCARD' | null = null;
    let longueurAttendue = '';
    if (valeur.startsWith('4')) {
      marque = 'VISA';
      longueurAttendue = '13, 16 ou 19';
      if (![13, 16, 19].includes(valeur.length)) return { longueurCarte: longueurAttendue };
    } else {
      const debutDeux = Number(valeur.slice(0, 2));
      const debutQuatre = Number(valeur.slice(0, 4));
      const mastercard = (debutDeux >= 51 && debutDeux <= 55) || (debutQuatre >= 2221 && debutQuatre <= 2720);
      if (mastercard) {
        marque = 'MASTERCARD';
        longueurAttendue = '16';
        if (valeur.length !== 16) return { longueurCarte: longueurAttendue };
      } else {
        if (valeur.length < 2) return { longueurCarte: '13, 16 ou 19 pour Visa, ou 16 pour Mastercard' };
        return { marqueCarte: true };
      }
    }
    let somme = 0;
    let doubler = false;
    for (let index = valeur.length - 1; index >= 0; index--) {
      let chiffre = Number(valeur[index]);
      if (doubler) {
        chiffre *= 2;
        if (chiffre > 9) chiffre -= 9;
      }
      somme += chiffre;
      doubler = !doubler;
    }
    return somme % 10 === 0 ? null : { luhnCarte: marque };
  };
}

export function expirationCarte(aujourdhui = () => new Date()): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valeur = String(control.value ?? '');
    if (!valeur) return null;
    const resultat = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(valeur);
    if (!resultat) return { formatExpiration: true };
    const mois = Number(resultat[1]);
    const annee = 2000 + Number(resultat[2]);
    const maintenant = aujourdhui();
    const finMois = new Date(annee, mois, 0, 23, 59, 59, 999);
    if (finMois < maintenant) return { carteExpiree: true };
    const limite = new Date(maintenant.getFullYear() + 10, maintenant.getMonth() + 1, 0, 23, 59, 59, 999);
    return finMois > limite ? { expirationLointaine: true } : null;
  };
}

export const cryptogrammeCarte: ValidatorFn = (control) => {
  const valeur = String(control.value ?? '');
  return !valeur || /^\d{3}$/.test(valeur) ? null : { cryptogramme: true };
};

export const codeSecure: ValidatorFn = (control) => {
  const valeur = String(control.value ?? '').toLocaleUpperCase('fr');
  return !valeur || /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6}$/.test(valeur) ? null : { codeSecure: true };
};

export const participantsDistincts: ValidatorFn = (control) => {
  if (!Array.isArray(control.value)) return null;
  const noms = control.value.map((nom: unknown) => String(nom ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr'));
  return new Set(noms).size === noms.length ? null : { participantsDupliques: true };
};

export function luhnValide(numeroBrut: string): boolean {
  const control: AbstractControl = { value: numeroBrut } as AbstractControl;
  return numeroCarte()(control) === null;
}

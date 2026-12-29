const calendrier = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Tunis' });

export function aujourdHui(): string {
  return calendrier.format(new Date());
}

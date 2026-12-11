const ENGLISH_SOURCE_LABELS: Record<string, string> = {
  manuell: 'Manual',
  'E-Mail': 'Email',
  eingehend: 'Inbound',
  'KI-Assistent': 'AI assistant',
  'KI-Entwurf': 'AI draft',
  'KI-Buchung': 'AI booking',
  'KI-Telefonagent': 'AI phone agent',
  Zahlungslink: 'Payment link',
  'Live-Chat': 'Live chat',
  'Google Lead-Formular': 'Google lead form',
  'Affiliate-Programm': 'Affiliate program',
  Terminerinnerung: 'Appointment reminder',
  Terminnachfassen: 'Appointment follow-up',
  Terminabsage: 'Appointment cancellation',
  Warteliste: 'Waitlist',
  'Kampagnen-Test': 'Campaign test',
  'CSV-Import': 'CSV import',
  Vertrag: 'Contract',
  Mahnwesen: 'Dunning',
  'KI-Agent': 'AI agent',
  'KI-Studio': 'AI Studio',
  Gutschein: 'Gift card',
  Bewertungsanfrage: 'Review request',
  'Event-Tickets': 'Event tickets',
  'Import (Community)': 'Community import',
  'Cloud-Warteliste': 'Cloud waitlist',
  Liste: 'List',
  Kontaktseite: 'Contact page',
  intern: 'Internal',
  umzug: 'Migration',
};

/** Translate built-in legacy German source labels while keeping customer-defined source text unchanged. */
export function sourceLabel(source: unknown): string {
  const value = String(source ?? '');
  return ENGLISH_SOURCE_LABELS[value] ?? value;
}

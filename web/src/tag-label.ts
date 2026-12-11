const BUILT_IN_TAG_LABELS: Record<string, string> = {
  fehlermeldung: 'Bug report',
  wunsch: 'Feature request',
  frage: 'Question',
  'auto-fehler': 'Automatic error',
  'webinar-teilgenommen': 'Webinar attended',
  'webinar-verpasst': 'Webinar missed',
  'webinar-angebot-geklickt': 'Webinar offer clicked',
  'webinar-gekauft': 'Webinar purchased',
  'webinar-replay': 'Webinar replay',
  'zahlung:offen': 'Payment due',
  'kuendigung:vorgemerkt': 'Cancellation scheduled',
  'loeschung:geplant': 'Deletion scheduled',
  'testphase:endet-bald': 'Trial ending soon',
  'partner:agentur': 'Agency partner',
  presse: 'Press',
  'GoHigh-Nutzer': 'HyperLevel user',
  'termin-vereinbart': 'Appointment scheduled',
  'falsche-nummer': 'Wrong number',
};

/** Show English for built-in tags while leaving their stored identifiers unchanged. */
export function tagLabel(name: string): string {
  return BUILT_IN_TAG_LABELS[name] ?? name;
}

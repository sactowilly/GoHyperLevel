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
};

/** Show English for built-in webinar tags while leaving their stored identifiers unchanged. */
export function tagLabel(name: string): string {
  return BUILT_IN_TAG_LABELS[name] ?? name;
}

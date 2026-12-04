import type { Catalog } from '../registry';

/**
 * English – reports: dashboards, the report builder, the library, templates and e-mail schedules (pages/Reports.tsx,
 * ReportBuilder.tsx, ReportDashboard.tsx, ReportKit.tsx), plus the server's labels of report sources, fields, values,
 * measures, date ranges and dashboard templates (server/services/report-sources.ts, report-engine.ts, report-templates.ts
 * and the modules that add sources), translated where they are shown. Saved names and widget titles stay as they were saved.
 */
export default {
  // Reports.tsx – templates, dashboards, library, schedules
  weitere: 'more',
  'Dashboard „{name}“ erstellt': 'Dashboard “{name}” created',
  'Wird erstellt …': 'Creating …',
  'Dashboard aus Vorlage': 'Dashboard from template',
  'Neues Dashboard': 'New dashboard',
  'z. B. Wochenüberblick': 'e.g. Weekly overview',
  'Sichtbar für': 'Visible to',
  'Oder fertig aus einer Vorlage unter „Vorlagen“.': 'Or ready-made from a template under “Templates”.',
  'Leeres Dashboard': 'Blank dashboard',
  'Noch keine eigenen Dashboards. Starte mit einer Vorlage – mit einem Klick fertig:': 'No dashboards of your own yet. Start with a template – ready with one click:',
  'Dashboard wählen': 'Choose a dashboard',
  '+ Neues Dashboard …': '+ New dashboard …',
  'Bericht erstellen': 'Create report',
  'Noch keine gespeicherten Berichte.': 'No saved reports yet.',
  Sichtbar: 'Visible',
  Geändert: 'Changed',
  '„{name}“ löschen?': 'Delete “{name}”?',
  Montag: 'Monday',
  Dienstag: 'Tuesday',
  Mittwoch: 'Wednesday',
  Donnerstag: 'Thursday',
  Freitag: 'Friday',
  Samstag: 'Saturday',
  Sonntag: 'Sunday',
  Täglich: 'Daily',
  'Jeden {day}': 'Every {day}',
  'Am {n}. jeden Monats': 'On day {n} of every month',
  '{when}, {hour}:00 Uhr': '{when}, {hour}:00',
  'Noch keine Zeitpläne. Auf einem Dashboard „Per E-Mail“ wählen, um eine Zusammenfassung regelmäßig zu verschicken.': 'No schedules yet. Choose “By email” on a dashboard to send a summary regularly.',
  'Dashboard / Bericht': 'Dashboard / report',
  Wann: 'When',
  Empfänger: 'Recipients',
  Zuletzt: 'Last',
  pausiert: 'paused',
  'nächster Versand:': 'next send:',
  Vorschau: 'Preview',
  Versendet: 'Sent',
  'Jetzt senden': 'Send now',
  Pausieren: 'Pause',
  Fortsetzen: 'Resume',
  'Zeitplan löschen?': 'Delete the schedule?',
  'Zeitplan: {name}': 'Schedule: {name}',
  'E-Mail-Vorschau': 'Email preview',
  Berichte: 'Reports',
  'Eigene Auswertungen über alle Bereiche – als Dashboard, Bericht oder E-Mail.': 'Your own analyses across all areas – as a dashboard, report or email.',
  '+ Bericht': '+ Report',
  Dashboards: 'Dashboards',


  // ReportBuilder.tsx
  von: 'from',
  bis: 'to',
  entfernen: 'remove',
  '+ Wert': '+ Value',
  'Wert wählen': 'Choose a value',
  Wert: 'Value',
  'Filter entfernen': 'Remove filter',
  'Gruppierung entfernen': 'Remove grouping',
  'Bericht speichern': 'Save report',
  'Bericht aktualisieren': 'Update report',
  'Als Kopie speichern': 'Save as copy',
  'Zum Dashboard hinzugefügt': 'Added to the dashboard',
  'Zum Dashboard hinzufügen': 'Add to dashboard',
  Hinzufügen: 'Add',
  '+ Neues Dashboard': '+ New dashboard',
  'Name des neuen Dashboards': 'Name of the new dashboard',
  'Neuer Bericht': 'New report',
  'Keine Datenquellen verfügbar.': 'No data sources available.',
  'Bericht gespeichert': 'Report saved',
  'Widget aktualisiert': 'Widget updated',
  Datenquelle: 'Data source',
  Darstellung: 'Chart type',
  Kennzahlen: 'Measures',
  'Kennzahl entfernen': 'Remove measure',
  '+ Kennzahl': '+ Measure',
  'Das Diagramm zeigt die erste Kennzahl, die Tabelle alle.': 'The chart shows the first measure, the table all of them.',
  'Gruppieren nach': 'Group by',
  '+ Gruppierung': '+ Grouping',
  Filter: 'Filter',
  '+ Filter': '+ Filter',
  Zeitraum: 'Period',
  'Mit Vorperiode vergleichen': 'Compare with the previous period',
  'Zeitraum im Dashboard beibehalten': 'Keep this period on the dashboard',
  'Sub-Accounts': 'Sub-accounts',
  'Nur dieser Sub-Account': 'This sub-account only',
  'Alle meine Sub-Accounts (Agentur)': 'All my sub-accounts (agency)',
  'Höchstens (Top N)': 'At most (top N)',
  'leer = alle': 'empty = all',
  'Titel des Berichts': 'Report title',
  'Diagramm zeigen': 'Show chart',
  'Tabelle zeigen': 'Show table',
  Diagramm: 'Chart',
  Tabelle: 'Table',
  'CSV erstellt': 'CSV created',
  'Widget aktualisieren': 'Update widget',
  'Zum Dashboard': 'Go to dashboard',
  'In Bibliothek speichern': 'Save to library',
  'Geteilter Bericht – Änderungen bitte als Kopie speichern.': 'Shared report – please save changes as a copy.',
  ' · Vorperiode {dates}': ' · previous period {dates}',

  // ReportDashboard.tsx
  'Verschieben (Pfeiltasten, mit Umschalt: Größe)': 'Move (arrow keys, with Shift: size)',
  'Im Builder bearbeiten': 'Edit in the builder',
  'Gespeicherten Bericht öffnen': 'Open saved report',
  'Bericht öffnen': 'Open report',
  'Widget entfernen': 'Remove widget',
  Titel: 'Title',
  Entfernen: 'Remove',
  Teilen: 'Share',
  'Freigabe gespeichert': 'Sharing saved',
  'Wer darf dieses Dashboard sehen?': 'Who may see this dashboard?',
  'Alle sehen nur Zahlen aus den Sub-Accounts und Bereichen, auf die sie selbst Zugriff haben.': 'Everyone only sees numbers from the sub-accounts and areas they have access to themselves.',
  'Nur die Person, die das Dashboard angelegt hat, ändert die Freigabe.': 'Only the person who created the dashboard changes the sharing.',
  'Kein Standard mehr': 'No longer the default',
  'Ist jetzt dein Standard-Dashboard': 'Is now your default dashboard',
  'Nicht mehr mein Standard': 'No longer my default',
  'Als mein Standard-Dashboard': 'As my default dashboard',
  'Zeitplan angelegt': 'Schedule created',
  'Per E-Mail senden: {name}': 'Send by email: {name}',
  'Wie oft': 'How often',
  Wöchentlich: 'Weekly',
  Monatlich: 'Monthly',
  Wochentag: 'Weekday',
  Am: 'On',
  Uhrzeit: 'Time',
  'Zeitraum im Bericht': 'Period in the report',
  'Passend (gestern / letzte Woche / letzter Monat)': 'Matching (yesterday / last week / last month)',
  'Letzte 7 Tage': 'Last 7 days',
  'Letzte 30 Tage': 'Last 30 days',
  'Dieser Monat': 'This month',
  'Letzter Monat': 'Last month',
  'Dieses Quartal': 'This quarter',
  'Dieses Jahr': 'This year',
  'E-Mail-Adressen, mit Komma getrennt. Versand über den E-Mail-Versand des Sub-Accounts.': 'Email addresses, separated by commas. Sent through the sub-account’s email sending.',
  'chef@firma.de, vertrieb@firma.de': 'boss@company.com, sales@company.com',
  'Widget hinzufügen': 'Add widget',
  'Neuen Bericht bauen': 'Build a new report',
  'Aus der Bibliothek': 'From the library',
  'Dieses Dashboard gibt es nicht (mehr) oder es ist nicht für dich freigegeben.': 'This dashboard does not exist (any more) or is not shared with you.',
  Benutzerdefiniert: 'Custom',
  '· aktualisiert': '· updated',
  'TV-Modus beenden': 'Exit TV mode',
  Standard: 'Default',
  Admins: 'Admins',
  '+ Widget': '+ Widget',
  'Per E-Mail': 'By email',
  'TV-Modus': 'TV mode',
  'Dashboard „{name}“ löschen?': 'Delete dashboard “{name}”?',
  'Dashboard gelöscht': 'Dashboard deleted',
  'Dieser Sub-Account': 'This sub-account',
  'Alle Sub-Accounts': 'All sub-accounts',
  'Auto-Update': 'Auto refresh',
  'Auto-Update aus': 'Auto refresh off',
  'Auto-Update: 1 Min.': 'Auto refresh: 1 min',
  'Auto-Update: 5 Min.': 'Auto refresh: 5 min',
  'Auto-Update: 15 Min.': 'Auto refresh: 15 min',
  'Auto-Update: stündlich': 'Auto refresh: hourly',
  'Mit Vorperiode': 'With previous period',
  'Aktualisiert {time}': 'Updated {time}',
  'Ziehen am Griff verschiebt, die Ecke unten rechts ändert die Größe.': 'Drag the handle to move, the bottom-right corner to resize.',
  'Noch keine Widgets auf diesem Dashboard.': 'No widgets on this dashboard yet.',
  '+ Widget hinzufügen': '+ Add widget',

  // ReportKit.tsx – chart types, operators, time units, visibility, measures, values
  Kennzahl: 'Number',

  Fläche: 'Area',


  Heatmap: 'Heatmap',
  ist: 'is',


  enthält: 'contains',


  mindestens: 'at least',

  höchstens: 'at most',
  zwischen: 'between',


  ja: 'yes',
  nein: 'no',


  Tag: 'Day',
  Woche: 'Week',
  Monat: 'Month',

  Jahr: 'Year',


  'Zahlenfelder': 'Number fields',
  'Eindeutig zählen': 'Count unique',


  'KW {week}/{year}': 'W{week}/{year}',
  '{hour} Uhr': '{hour}:00',
  'Benutzerdefiniert …': 'Custom …',
  Von: 'From',
  Bis: 'To',
  'Fehler {status}': 'Error {status}',

  // the server's date ranges, weekdays and defaults (services/report-engine.ts)


  Anzahl: 'Count',


  // report sources (services/report-sources.ts): sources, fields, values, measures
  Ja: 'Yes',


  Kontakt: 'Contact',

  'Kontakt: Quelle': 'Contact: source',
  Unbekannt: 'Unknown',

  'Kontakt: Stadt': 'Contact: city',
  'Kontakt: Land': 'Contact: country',
  'Kontakt: Firma': 'Contact: company',

  'Kontakt: Erstellt am': 'Contact: created on',


  Gespeichert: 'Saved',


  'E-Mail': 'Email',
  'Live-Chat': 'Live chat',
  WhatsApp: 'WhatsApp',
  Messenger: 'Messenger',
  Instagram: 'Instagram',
  Anruf: 'Call',
  Entwurf: 'Draft',


  Angenommen: 'Accepted',

  Kontakte: 'Contacts',


  'Erstellt am': 'Created on',
  'Letzte Aktivität': 'Last activity',
  Quelle: 'Source',
  Zuständig: 'Owner',
  Stadt: 'City',
  Land: 'Country',
  Firma: 'Company',
  Tags: 'Tags',


  Kunde: 'Customer',

  'Erste Quelle (Attribution)': 'First source (attribution)',
  Attribution: 'Attribution',
  'Erstes Medium (Attribution)': 'First medium (attribution)',
  'Erste Kampagne (Attribution)': 'First campaign (attribution)',
  'Letzte Quelle (Attribution)': 'Last source (attribution)',


  Opportunities: 'Opportunities',


  'Abgeschlossen am': 'Closed on',
  'Gewonnen am': 'Won on',
  'Verloren am': 'Lost on',
  'Phase geändert am': 'Stage changed on',
  'Erwarteter Abschluss': 'Expected close',
  Pipeline: 'Pipeline',

  Status: 'Status',


  Verlustgrund: 'Loss reason',

  Währung: 'Currency',
  'Abschluss überfällig': 'Close overdue',


  'Fällig am': 'Due on',
  'Erledigt am': 'Done on',
  Erledigt: 'Done',


  'Termin am': 'Appointment on',
  'Gebucht am': 'Booked on',
  Kalender: 'Calendar',


  Herkunft: 'Origin',


  'Gesendet/empfangen am': 'Sent/received on',
  Kanal: 'Channel',


  Konversationen: 'Conversations',


  'Begonnen am': 'Started on',
  'Letzte Nachricht': 'Last message',


  'Anruf am': 'Call on',

  Voicemail: 'Voicemail',

  'Nicht erreicht': 'Not reached',
  Abgebrochen: 'Aborted',

  Läuft: 'In progress',


  Mitarbeiter: 'Team member',


  Rechnungsdatum: 'Invoice date',
  'Bezahlt am': 'Paid on',
  Art: 'Type',
  Rechnung: 'Invoice',
  Angebot: 'Quote',


  'Produkt/Position': 'Product/line',


  Menge: 'Quantity',


  'Angelegt am': 'Created on',
  'Nächste Rechnung': 'Next invoice',


  'Versendet am': 'Sent on',
  Kampagne: 'Campaign',


  'Eingegangen am': 'Received on',
  Formular: 'Form',


  Zeitpunkt: 'Time',

  Termin: 'Appointment',
  Chat: 'Chat',
  Kauf: 'Purchase',

  Medium: 'Medium',
  Einstiegsseite: 'Landing page',
  Funnel: 'Funnel',


  'Freigegeben am': 'Approved on',
  'Ausgezahlt am': 'Paid out on',
  Partner: 'Partner',


  Ungültig: 'Invalid',


  'Eingeschrieben am': 'Enrolled on',
  'Zuletzt aktiv': 'Last active',


  'Zugang über': 'Access via',


  Abschlussquote: 'Completion rate',


  // dashboard templates (services/report-templates.ts)


  Marketing: 'Marketing',


  // sources from other areas (feedback, helpdesk, companies, lead scores, time tracking, team inbox, video studio)


  Fehler: 'Bug',
  Frage: 'Question',


  Blockiert: 'Blocking',


  Bereich: 'Area',

  Wunsch: 'Request',


  Tickets: 'Tickets',


  'Erste Antwort am': 'First response on',
  'Gelöst am': 'Resolved on',
  'Geschlossen am': 'Closed on',


  Kategorie: 'Category',

  Team: 'Team',


  'Zufriedenheit (CSAT)': 'Satisfaction (CSAT)',


  'Bewertet am': 'Rated on',


  Kommentar: 'Comment',


  'Beantwortet am': 'Answered on',
  Gruppe: 'Group',


  'Berechnet am': 'Calculated on',


  Name: 'Name',


  Ort: 'City',
  Domain: 'Domain',


  Modell: 'Model',


  Score: 'Score',


  Person: 'Person',
  Projekt: 'Project',

  Aufgabe: 'Task',


  Abgelehnt: 'Rejected',
  Timer: 'Timer',


  Überschritten: 'Missed',


  'Nachricht eingegangen am': 'Message received on',


  Link: 'Link',
  Datei: 'File',

  Clips: 'Clips',


  Geplant: 'Planned',
  Sofort: 'Immediately',


} satisfies Catalog;

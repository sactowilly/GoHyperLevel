import type { Catalog } from '../registry';

/** English – Ersteinstieg: the welcome wizard, the "Erste Schritte" card, the academy hint and the practice-company banner (web/src/onboarding, web/src/tour/welcome.tsx). */
export default {
  // welcome wizard (onboarding/FirstRun.tsx)
  'Willkommen! Was machst du?': 'Welcome! What do you do?',
  'Woher kommen deine Daten?': 'Where does your data come from?',
  'Dein erster Erfolg': 'Your first win',
  'Überspringen': 'Skip',
  'Zurück': 'Back',
  'Weiter': 'Next',
  'Übungs-Firma wird angelegt …': 'Setting up the practice company …',
  'Los geht’s': 'Let’s go',
  'Schritt {n} von {total}': 'Step {n} of {total}',
  'Wir zeigen dir nur die Bereiche, die du dafür brauchst. Alles andere liegt unter „Mehr“ – nichts wird gelöscht oder gesperrt.':
    'We only show the areas you need for it. Everything else is under “More” – nothing is deleted or locked.',
  'Mit echten Daten macht HyperLevel sofort Sinn. Du kannst das jederzeit später nachholen.': 'HyperLevel makes sense right away with real data. You can always do this later.',
  'Such dir eine Sache aus, die heute live geht. Die Seite öffnet sich direkt mit dem passenden Dialog.': 'Pick one thing that goes live today. The page opens with the right dialog straight away.',
  'Danach zeigt dir die Karte „Erste Schritte“ auf dem Dashboard, was noch fehlt.': 'After that, the “First steps” card on the dashboard shows you what is still missing.',
  // choices and steps (onboarding/first-run-model.ts)


  'Leer starten': 'Start empty',


  // "Erste Schritte" card (onboarding/FirstSteps.tsx)
  'Geschafft – du bist startklar!': 'Done – you’re all set!',
  'Erste Schritte': 'First steps',
  '{done} von {total} erledigt': '{done} of {total} done',
  'Ausblenden': 'Hide',
  'Live:': 'Live:',
  'Tour starten': 'Start the tour',
  'Jetzt erledigen': 'Do it now',
  // academy hint (tour/welcome.tsx)
  'Academy': 'Academy',
  'In 10 Minuten startklar – Academy starten': 'Ready in 10 minutes – start the Academy',
  'Die geführte Tour zeigt dir Menü, Suche, Hilfe und die wichtigsten Bereiche – direkt in der echten Oberfläche, Schritt für Schritt. Danach findest du für jeden Bereich eine eigene Tour.':
    'The guided tour shows you the menu, search, help and the most important areas – right in the real interface, step by step. After that there is a tour for every area.',
  'Academy starten': 'Start the Academy',
  'Alle Touren ansehen': 'See all tours',
  'Schließen': 'Close',
  // practice company banner (tour/help.tsx#SandboxBanner)
  'Übungs-Firma:': 'Practice company:',
  'Hier ist alles erfunden – probier ruhig alles aus.': 'Everything here is made up – try anything you like.',
  'E-Mails und SMS werden nur gespeichert, nie verschickt.': 'Emails and texts are only saved, never sent.',
  'Zur Akademie': 'To the Academy',
} satisfies Catalog;

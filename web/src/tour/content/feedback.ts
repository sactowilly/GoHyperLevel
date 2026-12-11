import type { Tour } from '../types';

/** Bug reports, My reports and the wish list, available to every user. */
export const FEEDBACK_TOURS: Tour[] = [
  {
    id: 'feedback',
    title: "Bug reports & wish list",
    summary: "Report a bug with a screenshot, read replies under “My reports” and vote for new features.",
    icon: 'bug',
    group: 'start',
    minutes: 4,
    routes: ['feedback', 'wishes'],
    keywords: 'report bug feedback screenshot issue request wish list roadmap vote idea what is new changelog support',
    learned: ['Report a bug with a screenshot and diagnostic data', 'Review and remove diagnostic details', 'Track replies and status under **My reports**', 'Vote for requests and submit your own', 'Read the roadmap and **What’s new**'],
    docs: { label: 'Bugs & requests', file: 'bug-reports', anchor: 'report-a-bug' },
    steps: [
      { title: "Something not working?", target: 'feedback-button', text: 'Use **Feedback** in the top right to report bugs, ask questions and submit requests. A red dot marks team replies and updates in **What’s new**.' },
      { title: 'The menu', target: 'feedback-button', kind: 'click', text: 'You can also open **My reports**, the wish list and **What’s new** here.', do: 'Click **Feedback**.', demo: { click: true, label: 'Show me' } },
      { title: 'Report a bug', target: 'fb-menu-report', kind: 'click', text: 'You can also press **Ctrl + Shift + F** from any page.', do: 'Click **Report a bug**.', demo: { click: true, label: 'Show me' } },
      { title: 'Bug, request or question', target: 'fb-category', text: 'Only the team can see bugs and questions. Feature requests go to the wish list without your name, where others can vote for them.' },
      { title: 'What happened?', target: 'fb-what', kind: 'fill', text: 'One or two sentences are enough. You can add what you expected and the steps to reproduce the issue below.', do: 'Briefly describe what happened.', demo: { fill: 'Practice: the spinner keeps going after I click Save' } },
      { title: 'How serious is it?', target: 'fb-severity', text: 'Severity sets the team’s priority. **Blocking me** is handled sooner than a minor issue.' },
      { title: 'Screenshot', target: 'fb-screenshot', text: 'A picture can explain a lot: paste from the clipboard with **Ctrl + V**, choose a file or use **Capture screen** to take a picture of this page.' },
      { title: 'Diagnostic data', target: 'fb-diagnostics', text: 'The page, version, browser and recent technical errors are included automatically—never form contents or passwords. Click **View** to review everything or ✕ to remove individual details.' },
      { title: 'Send', target: 'fb-send', text: 'After sending, you will get a ticket number. For this practice report, close the window with ✕ in the top right.' },
      { title: 'My reports', route: 'feedback', target: 'page-head', text: 'See all your reports, their status (New, Confirmed, In progress, Fixed, Released) and team replies. You can add details or reopen a completed report.' },
      { title: 'Notifications', target: 'fb-prefs', text: 'When the status changes or the team replies, you will see it here and receive a push notification and email. **Automatically report errors** sends technical errors to the team without page contents.' },
      { title: 'The wish list', route: 'wishes', target: 'wish-filters', text: 'Browse everyone’s requests, search, filter by area and sort by votes, recency or status. Click ▲ to vote; click again to remove your vote.' },
      { title: 'Your own request', target: 'wish-new', text: 'Missing a feature? Add a title, short description and area, with an optional screenshot. You and everyone who voted will hear when it is planned or complete.' },
      { title: 'Roadmap and What’s new', target: 'tab-roadmap', text: 'The roadmap shows Idea → Planned → In progress → Done. **What’s new** lists delivered requests and fixed bugs with their version number.' },
      { title: 'For the agency', route: 'agency/feedback', target: 'agency-feedback-settings', admin: true, text: 'All reports become tickets in the support sub-account (the **Bugs & requests** pipeline). A ticket field shows diagnostics, screenshots and affected users; use it to mark duplicates and record the version that fixed an issue.' },
    ],
  },
];

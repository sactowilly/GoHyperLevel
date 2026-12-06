/**
 * Page templates of the Wiki. Plain Markdown in the wiki's own syntax (checklists, callouts, tables);
 * `{{datum}}`, `{{autor}}` and `{{projekt}}` are filled in when a page is created from a template.
 */

export interface WikiTemplate {
  key: string;
  name: string;
  description: string;
  icon: string;
  title: string;
  body: string;
  /** Sub-pages created below the page (the handbook). */
  children?: { title: string; icon?: string; body: string }[];
}

export const WIKI_TEMPLATES: WikiTemplate[] = [
  {
    key: 'meeting',
    name: 'Meeting notes',
    description: 'Agenda, notes, decisions, and action items for a meeting.',
    icon: '📝',
    title: 'Meeting {{datum}}',
    body: `| | |
|---|---|
| **Date** | {{datum}} |
| **Attendees** | |
| **Notes by** | {{autor}} |

## Agenda
1. First item
2. Second item

## Notizen
-

## Entscheidungen
> [!TIP] Decision
> What was decided, and by whom?

## Aufgaben
- [ ] Action item – owner – due date
- [ ] Action item – owner – due date

## Next meeting
`,
  },
  {
    key: 'sop',
    name: 'Process / SOP',
    description: 'A standard operating procedure with its purpose, steps, checklist, and common mistakes.',
    icon: '📋',
    title: 'Process: Name of the process',
    body: `> [!INFO] Purpose
> In one sentence, what is this process for and when should it be used?

| | |
|---|---|
| **Owner** | {{autor}} |
| **Applies to** | {{projekt}} |
| **Last reviewed** | {{datum}} |

## Voraussetzungen
- Access to …
- Template / materials …

## Schritte
1. First step – what exactly happens?
2. Second step
3. Third step
4. Review and document the result

## Checkliste vor dem Abschluss
- [ ] Everything is complete
- [ ] Customer has been informed
- [ ] Result has been filed

## Common mistakes
> [!WARNING] Caution
> What tends to go wrong, and how can it be avoided?

## Questions?
Contact: {{autor}}
`,
  },
  {
    key: 'brief',
    name: 'Project brief',
    description: 'Goals, scope, milestones, and risks on one page.',
    icon: '🎯',
    title: 'Brief: Project name',
    body: `> [!NOTE] At a glance
> What is this about, who is it for, and how will we know it succeeded?

## Ziel
-

## Background
Why now? What prompted this?

## Zielgruppe
-

## Umfang
**Included:**
- …

**Not included:**
- …

## Meilensteine
| Milestone | Owner | Due |
|---|---|---|
| Kick-off | {{autor}} | |
| First draft | | |
| Approval | | |

## Budget & Zeitplan
-

## Risiken
- [ ] Risk – mitigation

## Beteiligte
- {{autor}} (Project lead)

*Stand: {{datum}}*
`,
  },
  {
    key: 'handbook',
    name: 'Onboarding handbook',
    description: 'A welcome page with three subpages: first week, tools and access, and team and culture.',
    icon: '🚀',
    title: 'Welcome to {{projekt}}',
    body: `> [!SUCCESS] We are glad you are here!
> This handbook will guide you through your first few weeks. It contains the essentials; please add anything that is missing.

## How this handbook is organized
- **First week** – a step-by-step guide to your first few days
- **Tools & access** – what we use and how to get access
- **Team & culture** – who does what and how we work together

## Your point of contact
{{autor}} can help with any questions.

## Quick links
- Ask questions in the team chat in the #general channel
- Important processes are documented as separate pages (Process / SOP) in this wiki

*Last updated: {{datum}}*
`,
    children: [
      {
        title: 'First week',
        icon: '📅',
        body: `## Tag 1
- [ ] Get access (email, CRM, team chat)
- [ ] Meet the team
- [ ] Read this handbook

## Tag 2–3
- [ ] Shadow a customer case
- [ ] Review the key processes (SOPs)
- [ ] Take on a first small task

## End of the week
- [ ] Have a feedback conversation with {{autor}}
- [ ] Collect open questions and add them here
`,
      },
      {
        title: 'Tools & access',
        icon: '🧰',
        body: `| Tool | Purpose | Access through |
|---|---|---|
| HyperLevel | CRM, Posteingang, Aufgaben | {{autor}} |
| Team chat | Quick coordination | Invitation in the CRM |
| Wiki | Knowledge and processes | You already have access |

> [!WARNING] Passwords
> Never put passwords in the wiki. Use the password manager instead.
`,
      },
      {
        title: 'Team & culture',
        icon: '🤝',
        body: `## Who does what
| Name | Role | Contact |
|---|---|---|
| {{autor}} | Onboarding contact | Team chat |

## How we work together
- Questions are welcome. It is better to ask twice than not at all.
- We document decisions in the wiki or in a task.
- We respond to customer requests the same day.
`,
      },
    ],
  },
  {
    key: 'blank',
    name: 'Blank page',
    description: 'Start with a blank page.',
    icon: '📄',
    title: "New page",
    body: '',
  },
];

export const templateByKey = (key: string) => WIKI_TEMPLATES.find((t) => t.key === key);

/** Fills the placeholders of a template. */
export function fillTemplate(text: string, vars: { datum: string; autor: string; projekt: string }): string {
  return text.replace(/\{\{\s*(datum|autor|projekt)\s*\}\}/g, (_m, k: 'datum' | 'autor' | 'projekt') => vars[k] ?? '');
}

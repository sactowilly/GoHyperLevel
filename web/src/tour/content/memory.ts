import type { Tour } from '../types';

/** Knowledge memory (Cognee): the agency connects the server; each sub-account chooses what to share, query and remember. */
export const MEMORY_TOURS: Tour[] = [
  {
    id: 'cognee-memory',
    title: "Knowledge memory (Cognee)",
    summary: "Query a knowledge graph built from the wiki, notes, tickets & co. – only with what your sub-account explicitly shares, with redaction and deletion.",
    icon: 'sparkles',
    group: 'settings',
    perm: 'settings',
    minutes: 5,
    routes: ['settings/memory', 'agency/integrations'],
    keywords: 'cognee knowledge graph memory rag wiki ai agent mcp privacy redact sharing datasets',
    learned: ['Choose what a sub-account shares (nothing is shared by default)', 'Choose data types, redact sensitive information and delete data from Cognee', 'Query memory and open sources', 'Read the status and activity log'],
    docs: { label: "Knowledge memory (Cognee)", file: 'cognee' },
    steps: [
      { title: 'Agency server', route: 'agency/integrations/setup', target: 'cognee-agency', admin: true, text: 'Enter the address and credentials for your self-hosted Cognee server here. We recommend a dedicated Cognee user for HyperLevel. The password is encrypted and never shown again.' },
      { title: 'Test the connection', target: 'cognee-test', admin: true, optional: true, missing: 'Save the address and credentials first.', text: 'The test checks connectivity, access control (ENABLE_BACKEND_ACCESS_CONTROL), sign-in and the dataset list, and reports any issue. HyperLevel will not send data without access control.' },
      { title: 'All sub-accounts', target: 'cognee-overview', admin: true, optional: true, missing: 'This appears after the connection is set up.', text: 'See who shares data, entry counts, the last sync and any errors. You can turn sharing off, delete data from Cognee and give a sub-account its own Cognee credentials.' },
      { title: 'This sub-account’s memory', route: 'settings/memory', target: 'cognee-intro', text: 'Sharing is off by default. Data is sent only after you turn it on and select data types. Each sub-account uses its own datasets; data is never shared with another account.' },
      { title: 'What is shared', target: 'cognee-types', text: 'Only the wiki is selected by default. Turn on notes, tickets, course content, conversations and contacts individually; personal data types are marked. You can redact email addresses, phone numbers and IBANs before sending.' },
      { title: 'Save', target: 'cognee-save', text: 'Sharing settings change only after you click **Save**. When you turn sharing off, HyperLevel offers to delete data already sent to Cognee.' },
      { title: 'Ask memory', target: 'cognee-ask', optional: true, missing: 'This appears after the agency sets up Cognee and you turn memory on.', text: 'Ask a question in one sentence. You will get short passages with their sources and links. **Generate an answer** also asks the Cognee server’s model to respond.' },
      { title: 'Status and activity log', target: 'cognee-status', text: 'See the status for each data type, entry counts, last sync and errors, plus a warning if the server has no access control. Recent activity appears below as counts only, never as content.' },
      { title: 'Saved memories', target: 'cognee-memories', optional: true, missing: 'Enable **Saved memories (manual)** to use this.', text: 'These are short notes you explicitly asked to remember; the AI agent can save them too. They are also stored in HyperLevel. Delete them here to remove them from Cognee as well.' },
    ],
  },
];

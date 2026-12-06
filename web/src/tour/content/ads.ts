import type { Tour } from '../types';

/** Ads: create and manage Meta and Google campaigns from HyperLevel. */
export const ADS_TOURS: Tour[] = [
  {
    id: 'ads',
    title: "Ads: Meta & Google",
    summary: "Create, review and manage campaigns on Facebook, Instagram and Google directly in HyperLevel – everything starts paused, and money is only spent after your confirmation.",
    icon: 'ads',
    group: 'marketing',
    perm: 'campaigns',
    minutes: 8,
    routes: ['ads'],
    keywords: 'ads advertising meta facebook instagram google campaign budget audience lookalike lead ads instant form rules pause approval customer match performance max',
    learned: ['Connect Meta and Google with your own sign-in and choose an ad account', 'Build a campaign in the wizard, review it and create it paused', 'Confirm before activation or budget changes; agents and MCP clients can only request them', 'Use Smart List audiences, lead forms and rules such as pausing when CPL is too high'],
    docs: { label: 'Ads manager', file: 'ads-manager' },
    steps: [
      { title: 'Ads', route: 'ads', target: 'nav-ads', text: 'Create and manage **Meta** (Facebook and Instagram) and **Google Ads** campaigns here. Metrics come from the ads report, and leads are added to your CRM as contacts.' },
      { title: 'Connect accounts', route: 'ads/connections', target: 'ads-connect-meta', optional: true, missing: 'Connections are in Settings, and your account needs permission to manage them.', text: 'Click **Connect Meta** to sign in to Facebook and choose an ad account, page and pixel. HyperLevel never sees your password, and access is renewed automatically before it expires.' },
      { title: 'Google Ads', target: 'ads-connect-google', optional: true, text: 'Google uses the Google app and the agency’s developer token. Sign in and choose the customer account.' },
      { title: 'Daily limit', target: 'ads-limit', optional: true, text: 'Budgets cannot exceed this daily limit. It helps prevent typos and overzealous AI agents. Set it to match your budget.' },
      { title: 'Agency credentials', target: 'ads-agency', admin: true, optional: true, missing: 'Only agency admins can see this section.', text: 'Configure these once per installation: the Meta app ID and secret, Google Ads developer token and, optionally, the manager account. Each sub-account can then connect by signing in.' },
      { title: 'Your campaigns', route: 'ads', target: 'ads-table', optional: true, missing: 'There are no campaigns yet. Let’s create one.', text: 'See each campaign’s status, budget, spend, clicks, CRM leads and cost per lead. You can pause immediately; activation and budget changes require confirmation.' },
      { title: 'New campaign', target: 'ads-new', text: 'The wizard has five steps: goal, budget, audience, ad and review. Nothing is created on Meta or Google until the final step.' },
      { title: 'The five steps', route: 'ads/new', target: 'ads-steps', text: 'Choose a goal (leads, traffic, conversions or reach), budget and dates, audience, then an ad linked to your funnel (UTM tags are added automatically). Review everything at the end.' },
      { title: 'Goal and platform', target: 'ads-step-goal', optional: true, text: 'Choose a platform and goal. For leads, Meta supports instant forms on Facebook and Instagram; Google supports Search or Performance Max.' },
      { title: 'AI copy and images', target: 'ads-ai', optional: true, missing: 'Find ad copy in step four, **Ad**, along with AI suggestions and images from the media library or AI Studio.', text: 'In the **Ad** step, AI suggests copy that respects character limits. Choose images from the media library or generate them in AI Studio.' },
      { title: 'Review and create paused', target: 'ads-publish', optional: true, missing: 'This button appears in the final **Review & create** step.', text: 'Review all settings, the ad and its destination URL with UTM tags. **Create paused** keeps everything paused; no money is spent.' },
      { title: 'Approvals', route: 'ads', target: 'ads-approvals', optional: true, missing: 'There is nothing to approve right now. Requests to activate a campaign or change its budget from an API key, MCP client or AI agent appear here.', text: 'Automations never spend money by themselves. They submit a request for you to approve, and the log records who requested and approved it.' },
      { title: 'Audiences from Smart Lists', route: 'ads/audiences', target: 'ads-audience-new', optional: true, text: 'Turn a Smart List into a customer audience on Meta or Google. Only SHA-256 hashes are sent; unsubscribed contacts are excluded. Meta can use the audience to create lookalikes.' },
      { title: 'Leads from lead ads', route: 'ads/leads', target: 'ads-leads-enable', optional: true, text: 'Turn on lead imports. Each response becomes a contact with tags and a note, and starts the **New lead from ad** automation. A check every 10 minutes catches missed webhooks.' },
      { title: 'Rules', route: 'ads/rules', target: 'ads-rule-new', optional: true, text: 'For example: **Pause when cost per lead exceeds $25.** Rules run every 30 minutes and can only pause campaigns or send alerts; they cannot activate campaigns or increase budgets.' },
    ],
  },
];

import type { App, Module } from '../core/app.js';
import { render } from '../core/template.js';
import { DISCORD_WEBHOOK, SLACK_WEBHOOK, connectorFetch, discordPayload, registerConnector, slackPayload, type ConnectorConfig } from '../services/connectors.js';

/**
 * Native connectors Slack and Discord (incoming webhooks, no Composio needed) and the workflow
 * action "Benachrichtigung an Slack/Discord" (`chat_notify`). A step may name another webhook URL
 * of the same service (another channel) instead of the saved one.
 */

type Service = 'slack' | 'discord';
const LABEL: Record<Service, string> = { slack: 'Slack', discord: 'Discord' };

async function post(app: App, service: Service, url: string, text: string, title?: string): Promise<string> {
  const ok = service === 'slack' ? SLACK_WEBHOOK.test(url) : DISCORD_WEBHOOK.test(url);
  if (!ok) throw new Error(`Invalid ${LABEL[service]} webhook URL`);
  const body = JSON.stringify(service === 'slack' ? slackPayload(text, title) : discordPayload(text, title, 'HyperLevel'));
  const r = await connectorFetch(app)(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, timeoutMs: 15_000, maxBytes: 64 * 1024 });
  if (!r.ok) {
    await r.text();
    if (r.status === 404 || r.status === 410) throw new Error(`${LABEL[service]}: the webhook no longer exists (${r.status}); enter a new URL`);
    throw new Error(`${LABEL[service]} delivery failed (${r.status}); please check the webhook URL and try again`);
  }
  return `${LABEL[service]}: sent`;
}

export const connectorChatModule: Module = {
  name: 'connector-chat',
  register(app) {
    const fields = (service: Service) => [
      {
        key: 'webhook_url',
        label: 'Incoming webhook URL',
        secret: true,
        required: true,
        max: 400,
        pattern: service === 'slack' ? SLACK_WEBHOOK : DISCORD_WEBHOOK,
        placeholder: service === 'slack' ? 'https://hooks.slack.com/services/…' : 'https://discord.com/api/webhooks/…',
        patternHint: service === 'slack' ? 'Slack webhook URLs start with https://hooks.slack.com/services/' : 'Discord webhook URLs start with https://discord.com/api/webhooks/',
        help: service === 'slack' ? 'Slack → Apps → “Incoming Webhooks” → choose a channel → copy the webhook URL.' : 'Discord → Edit channel → Integrations → Webhooks → New Webhook → copy the URL.',
      },
    ];
    for (const service of ['slack', 'discord'] as Service[]) {
      registerConnector(app, {
        key: service,
        name: `${LABEL[service]} (Webhook)`,
        category: 'Communication',
        icon: 'chat',
        description: `Send workflow notifications directly to a ${LABEL[service]} channel without Composio or a bot.`,
        credentials: `${LABEL[service]} incoming webhook URL under Apps → Direct connections (stored encrypted).`,
        fields: fields(service),
        steps: ["Notify Slack/Discord"],
        test: (a, cfg) => post(a, service, cfg.webhook_url, '✅ HyperLevel is connected. Workflow notifications will appear here.'),
        guide:
          service === 'slack'
            ? ['In Slack, open api.slack.com/apps → Create an app → enable “Incoming Webhooks” → “Add New Webhook to Workspace” → choose a channel.', 'Enter and test the webhook URL under Apps → Direct connections → Slack.', 'Add the “Slack/Discord notification” step to a workflow.']
            : ['In Discord, open server settings or edit a channel → Integrations → Webhooks → “New Webhook” → copy the URL.', 'Enter and test it under Apps → Direct connections → Discord.', 'Add the “Slack/Discord notification” step to a workflow.'],
      });
    }

    app.services.workflowActions = {
      ...(app.services.workflowActions ?? {}),
      chat_notify: async (run: any, step: any, vars: Record<string, any>) => {
        const service: Service = step.service === 'discord' ? 'discord' : 'slack';
        const text = render(String(step.text ?? ''), vars).trim();
        if (!text) throw new Error("No text for the notification");
        const title = step.title ? render(String(step.title), vars) : undefined;
        let url = String(step.webhook_url ?? '').trim();
        if (!url) {
          const cfg: ConnectorConfig | null = app.services.connectorConfig?.(run.location_id, service) ?? null;
          if (!cfg) throw new Error(`${LABEL[service]} is not set up in this sub-account (Apps → Direct connections).`);
          url = cfg.webhook_url;
        }
        return post(app, service, url, text, title);
      },
    };
  },
};

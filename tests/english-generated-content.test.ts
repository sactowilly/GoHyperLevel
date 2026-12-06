import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { replySystem, replyUser, brandVoice } from '../server/services/review-replies.js';
import { commentReplySystem, commentReplyUser } from '../server/services/social-comments.js';
import { UMZUG_TOOLS } from '../server/modules/umzug-tools.js';

const root = process.cwd();

describe('English generated content and public tool metadata', () => {
  it('keeps review replies in English even when the review and brand voice are German', () => {
    const system = replySystem({
      locationName: 'Sample Co', tone: 'freundlich', formality: 'sie',
      voice: brandVoice({ persona: 'Freundlich und persönlich.', facts: 'Established in 1999.' }),
      instructions: 'Bitte freundlich bleiben.', contact: {},
    }).map((block) => block.text).join('\n');
    const user = replyUser({ author: 'Alex', rating: 5, text: 'Toller Service!', language: 'de' });
    expect(system).toContain('Always write the reply in English');
    expect(system).toContain('must always be in English');
    expect(user).toContain('Write the reply now in English.');
    expect(user).toContain('<review>');
  });

  it('keeps social comment replies in English and treats source comments as data', () => {
    const system = commentReplySystem({ locationName: 'Sample Co', platform: 'instagram', voice: 'Write naturally.', formality: 'du' }).map((block) => block.text).join('\n');
    const user = commentReplyUser({ author: 'Alex', text: 'Wie viel kostet das?', platform: 'instagram' });
    expect(system).toContain('Always reply in English');
    expect(system).toContain('must always be in English');
    expect(user).toContain('Write the reply now in English.');
    expect(user).toContain('<comment>');
  });

  it('exposes English migration tool copy without changing tool names', () => {
    const status = UMZUG_TOOLS.find((tool) => tool.name === 'ghl_umzug_status')!;
    const mail = UMZUG_TOOLS.find((tool) => tool.name === 'ghl_mail_domain_check')!;
    expect(status.title).toBe('Migration: progress and report');
    expect(status.description).toContain('warnings');
    expect(mail.title).toBe('Check email delivery (SPF, DKIM, DMARC, MX)');
    expect(mail.description).toContain('English remediation steps');
    expect(mail.name).toBe('ghl_mail_domain_check');
  });

  it('sets the team chat agent instructions and pending message in English', () => {
    const source = readFileSync(join(root, 'server/modules/teamchat-commands.ts'), 'utf8');
    expect(source).toContain('Reply briefly and specifically in English');
    expect(source).toContain('The agent is thinking');
  });
});

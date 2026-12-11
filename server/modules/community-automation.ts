import type { Module } from '../core/app.js';
import { HttpError } from '../core/http.js';
import { getContact } from '../services/contacts.js';
import { cleanGroupAccess, getGroup } from '../services/community.js';
import { award, createPost, type Author } from '../services/community-actions.js';
import { TEAM, sendDm } from '../services/community-dm.js';
import { awardBadge, badgesOf } from '../services/community-gamify.js';
import { sendWelcome } from '../services/community-join.js';
import { activateMembership, endMembership, grants, membershipOf, openMembership, tiersOf } from '../services/community-tiers.js';
import { communityUi } from '../services/community-ui.js';
import { registerActions, registerTriggers, text, type ActionDef, type FieldDef, type TriggerMeta } from '../services/wfx-kit.js';
import type { Tool } from './mcp.js';

/**
 * Community in the automations and for AI agents: nine triggers (left, trial started/converted, join requested, challenge joined
 * and completed, badge earned, message received, call attended), four steps (grant a badge, send a message as the team, give points,
 * post as the team) and the memberships behind the older steps „In Community aufnehmen“ / „Aus Community entfernen“ and the MCP tools ghl_community_members / _post / _stats / _grant. The events
 * come from the community services; the data of each is listed in docs/community.md.
 */

const GROUP: FieldDef = { key: 'group_id', label: "Community group", type: 'group', help: 'Leave blank for any group' };
const GROUP_REQUIRED: FieldDef = { ...GROUP, required: true, help: undefined };
const grp = { groupId: 'g1', group: { id: 'g1', name: 'My Club' } };

export const COMMUNITY_TRIGGERS: TriggerMeta[] = [
  { type: 'community.member_left', label: "Member left the community", category: 'content', summary: 'A membership ended because of cancellation, failed payment, removal, or a refund.', doc: 'Runs when access ends. {{event.reason}} gives the reason (for example, canceled, payment_failed, removed, or refunded). Use it for a farewell email, survey, or win-back offer.', fields: [GROUP], sample: { ...grp, tier: { id: 't1', name: 'Pro' }, reason: 'payment_failed' }, keywords: 'kündigung abgemeldet churn austritt' },
  { type: 'community.trial_started', label: "Community trial started", category: 'content', summary: 'Someone starts a free trial of a membership tier.', doc: 'Runs when the trial starts. {{event.trial_ends_at}} is its end time, which you can use to schedule a reminder.', fields: [GROUP, { key: 'tier_id', label: 'Tier (ID)', type: 'text', placeholder: 'Leave blank for any tier' }], sample: { ...grp, tier: { id: 't1', name: 'Pro' }, trial_ends_at: '2026-11-11T12:00:00.000Z' }, keywords: 'probe trial test kostenlos' },
  { type: 'community.trial_converted', label: "Trial converted to subscription", category: 'content', summary: 'The first payment after a trial succeeds.', doc: 'Runs once per person when they make their first payment after the trial.', fields: [GROUP, { key: 'tier_id', label: 'Tier (ID)', type: 'text', placeholder: 'Leave blank for any tier' }], sample: { ...grp, tier: { id: 't1', name: 'Pro' } }, keywords: 'conversion bezahlt abo' },
  { type: 'community.join_requested', label: "Join request sent", category: 'content', summary: 'Someone requests to join a community that requires approval.', doc: 'Runs when the request enters the queue. {{event.answers}} contains the answers to the membership questions.', fields: [GROUP], sample: { ...grp, tier: { id: 't1', name: 'Member' }, answers: { 'What is your goal?': 'Get more customers' } }, keywords: 'anfrage freigabe warteschlange' },
  { type: 'community.challenge_joined', label: "Challenge started", category: 'content', summary: 'A member joins a challenge.', doc: 'Runs when they first join or check in.', fields: [GROUP, { key: 'challenge_id', label: 'Challenge (ID)', type: 'text', placeholder: 'Leave blank for any challenge' }], sample: { ...grp, challenge: { id: 'c1', title: '30 Days of Writing' } }, keywords: 'challenge mitmachen' },
  { type: 'community.challenge_completed', label: "Challenge completed", category: 'content', summary: 'A member completes a challenge.', doc: 'Runs at the final required check-in. {{event.checkins}} is the number of check-ins.', fields: [GROUP, { key: 'challenge_id', label: 'Challenge (ID)', type: 'text', placeholder: 'Leave blank for any challenge' }], sample: { ...grp, challenge: { id: 'c1', title: '30 Days of Writing' }, checkins: 30 }, keywords: 'challenge ziel abgeschlossen' },
  { type: 'community.badge_earned', label: "Badge earned", category: 'content', summary: 'A member receives a badge manually or through a rule.', doc: '{{event.badge.name}} is the badge name; {{event.by}} is who awarded it (blank means automatic).', fields: [GROUP, { key: 'badge_id', label: 'Badge (ID)', type: 'text', placeholder: 'Leave blank for any badge' }], sample: { ...grp, badge: { id: 'b1', name: 'Founding member', emoji: '🌟' }, by: '' }, keywords: 'badge auszeichnung' },
  { type: 'community.dm_received', label: "Community message received", category: 'content', summary: 'A member receives a message or sends one to the team.', doc: 'Use “Direction” to distinguish messages to the team (the member is the sender) from messages to a member. {{event.message.text}} contains the start of the message.', fields: [{ key: 'direction', label: "Direction", type: 'select', options: [['', 'Both'], ['to_team', 'To the team'], ['to_member', 'To a member']] }], sample: { from: { id: 'k1', name: 'Anna', team: false }, toTeam: true, message: { id: 'm1', text: 'I have a question about my subscription.' }, threadId: 't1' }, keywords: 'dm direktnachricht privat' },
  { type: 'community.event_attended', label: "Live call attended", category: 'content', summary: 'A member enters the room for a live call.', doc: 'Runs once per person and call. {{event.event.title}} is the event title.', fields: [GROUP, { key: 'event_id', label: 'Event (ID)', type: 'text', placeholder: 'Leave blank for any event' }], sample: { ...grp, event: { id: 'e1', title: 'Q&A session' } }, keywords: 'live call teilnahme anwesend' },
];

type Filter = (c: Record<string, any>, d: Record<string, any>) => boolean;
const inGroup: Filter = (c, d) => !c.group_id || c.group_id === d.groupId;
const FILTERS: Record<string, Filter> = {
  'community.member_left': inGroup,
  'community.trial_started': (c, d) => inGroup(c, d) && (!c.tier_id || c.tier_id === d.tier?.id),
  'community.trial_converted': (c, d) => inGroup(c, d) && (!c.tier_id || c.tier_id === d.tier?.id),
  'community.join_requested': inGroup,
  'community.challenge_joined': (c, d) => inGroup(c, d) && (!c.challenge_id || c.challenge_id === d.challenge?.id),
  'community.challenge_completed': (c, d) => inGroup(c, d) && (!c.challenge_id || c.challenge_id === d.challenge?.id),
  'community.badge_earned': (c, d) => inGroup(c, d) && (!c.badge_id || c.badge_id === d.badge?.id),
  'community.dm_received': (c, d) => !c.direction || (c.direction === 'to_team' ? !!d.toTeam : !d.toTeam),
  'community.event_attended': (c, d) => inGroup(c, d) && (!c.event_id || c.event_id === d.event?.id),
};

const one = (v: unknown) => String(v ?? '').trim();

export const communityAutomationModule: Module = {
  name: 'community-automation',
  register(app) {
    const { db } = app;
    registerTriggers(app, COMMUNITY_TRIGGERS);
    app.services.workflowTriggerFilters = { ...(app.services.workflowTriggerFilters ?? {}), ...FILTERS };

    const groupOf = (locationId: string, v: unknown, required = true) => {
      const id = one(v);
      if (!id) {
        if (required) throw new Error("Please choose a community group");
        return undefined;
      }
      const g = getGroup(app, locationId, id);
      if (!g) throw new Error("This community group does not exist in this sub-account");
      return g as unknown as { id: string; location_id: string; name: string; slug: string; access: any; [k: string]: any };
    };
    const contactOf = (run: { location_id: string; contact_id: string }) => {
      const c = run.contact_id ? getContact(app, run.location_id, run.contact_id) : undefined;
      if (!c) throw new Error("This step needs a contact");
      return c;
    };
    const fail = <T>(fn: () => T): T => {
      try {
        return fn();
      } catch (e) {
        if (e instanceof HttpError) throw new Error(e.message);
        throw e;
      }
    };
    const tierByName = (g: { id: string }, v: string) => {
      const w = v.toLowerCase();
      return tiersOf(app, g.id).find((t) => t.id === v || t.name.toLowerCase() === w);
    };

    /** Puts a contact into a community that lets people in by joining: a free membership in the tier, with the welcome automation. */
    const addTo = (g: ReturnType<typeof groupOf> & object, contact: { id: string; email: string }, tierName: string, by: string) => {
      if (cleanGroupAccess(g.access).mode !== 'join') throw new Error("This group does not let members in via the community page");
      const tier = tierName ? tierByName(g, tierName) : (tiersOf(app, g.id, true)[0] ?? undefined);
      if (tierName && !tier) throw new Error(`Level “${tierName}” does not exist`);
      const cur = membershipOf(app, g.id, contact.id);
      if (cur && grants(app, cur)) return 'Already a member';
      const full = getContact(app, g.location_id, contact.id)!;
      const m = openMembership(app, g, full, { tier_id: tier?.id ?? null, billing: 'free', source: 'workflow', status: 'pending', consent: 0 });
      activateMembership(app, g, m, { by });
      void sendWelcome(app, g, full);
      return `Membership added${tier ? ` (tier ${tier.name})` : ''}`;
    };

    // The existing steps "In Community aufnehmen" / "Aus Community entfernen" (modules/wfx-crm.ts) hand groups that let people in
    // by joining (memberships with tiers) over to these two functions.
    const removeFrom = (g: NonNullable<ReturnType<typeof groupOf>>, contact: { id: string }) => {
      const m = membershipOf(app, g.id, contact.id);
      if (!m || !grants(app, m)) return `Was not a member of “${g.name}”`;
      endMembership(app, g, m, 'workflow');
      return `Membership in “${g.name}” ended`;
    };
    // The step hands over the raw row of the group; the functions read it again with its settings parsed.
    const parsed = (g: { id: string; location_id: string }) => groupOf(g.location_id, g.id)!;
    app.services.communityMembers = {
      joinMode: (g: { id: string; location_id: string }) => cleanGroupAccess(parsed(g).access).mode === 'join',
      add: (g: { id: string; location_id: string }, contact: { id: string; email: string }, tier: string) => fail(() => addTo(parsed(g), contact, tier, "workflow")),
      remove: (g: { id: string; location_id: string }, contact: { id: string }) => fail(() => removeFrom(parsed(g), contact)),
    };

    const badgeBy = (g: { id: string }, v: string) => badgesOf(app, g.id).find((b) => b.id === v || b.name.toLowerCase() === v.toLowerCase());
    const grantBadge: ActionDef = {
      meta: {
        type: 'community_grant_badge',
        label: "Award community badge",
        category: 'content',
        icon: 'trophy',
        summary: 'Award the member a badge once, with a notification and any bonus points.',
        doc: 'Choose the badge by name or ID. The person must be a member of the group. If they already have it, nothing changes. This triggers “Badge earned.”',
        fields: [GROUP_REQUIRED, { key: 'badge', label: 'Badge (name or ID)', type: 'text', required: true }, { key: 'reason', label: "Reason (optional)", type: 'text' }],
        keywords: 'badge abzeichen auszeichnung belohnung',
        needs: 'A badge under Community → Badges',
        sample: { group_id: '', badge: 'Founding member' },
      },
      run: (run, step) => {
        const g = groupOf(run.location_id, step.group_id)!;
        const c = contactOf(run);
        const b = badgeBy(g, one(step.badge));
        if (!b) throw new Error(`The badge “${one(step.badge)}” does not exist in “${g.name}”`);
        const done = fail(() => awardBadge(app, g, c.id, b, "workflow", one(step.reason)));
        return { result: done ? `Awarded badge “${b.name}”` : `Already had badge “${b.name}”` };
      },
    };
    const sendMessage: ActionDef = {
      meta: {
        type: 'community_send_dm',
        label: "Send community message (as team)",
        category: 'content',
        icon: 'chat',
        summary: 'Send the member a private community message with an in-app and push notification.',
        doc: 'The message appears in the community inbox, from “Team” or the name you provide. Members can reply; their replies appear under Community → Messages and can trigger “Community message received.” Merge fields such as {{contact.first_name}} are supported.',
        fields: [{ key: 'from_name', label: "Sender", type: 'text', placeholder: 'Team' }, { key: 'text', label: "Message", type: 'textarea', required: true }],
        keywords: 'community dm direktnachricht privat nachricht team',
        needs: 'The contact must belong to a community group',
        sample: { from_name: 'Team', text: 'Hello {{contact.first_name}}, glad you are here!' },
      },
      run: (run, step, vars) => {
        const c = contactOf(run);
        const inAny = db.get('SELECT 1 FROM community_members WHERE location_id = ? AND contact_id = ? AND banned_at IS NULL', run.location_id, c.id);
        if (!inAny) throw new Error("The contact is not in any community; the message would not reach them");
        const body = text(step.text, vars);
        if (!body.trim()) throw new Error('Message is required');
        fail(() => sendDm(app, run.location_id, TEAM, c.id, body, { fromName: text(step.from_name, vars).trim() || 'Team', skipLimits: true, via: run.workflow_id }));
        return { result: 'Message sent' };
      },
    };
    const givePoints: ActionDef = {
      meta: {
        type: 'community_award_points',
        label: "Award community points",
        category: 'content',
        icon: 'trophy',
        summary: 'Add points to the member or deduct points; the change can trigger a level-up.',
        doc: 'Points count toward the group leaderboard and levels. Negative values deduct points. The person must be a member of the group.',
        fields: [GROUP_REQUIRED, { key: 'points', label: 'Points', type: 'number', required: true, default: 10 }, { key: 'reason', label: "Reason (optional)", type: 'text' }],
        keywords: 'punkte bonus level belohnung community',
        sample: { group_id: '', points: 10, reason: 'Course completed' },
      },
      run: (run, step) => {
        const g = groupOf(run.location_id, step.group_id)!;
        const c = contactOf(run);
        const pts = Math.round(Number(step.points));
        if (!Number.isFinite(pts) || pts === 0 || Math.abs(pts) > 10_000) throw new Error("Points: a number between -10000 and 10000 (not 0)");
        if (!db.get('SELECT 1 FROM community_members WHERE group_id = ? AND contact_id = ?', g.id, c.id)) throw new Error(`${c.email || 'The contact'} is not a member of “${g.name}”`);
        award(app, g, c.id, pts, 'manual', one(step.reason).slice(0, 120), 'workflow');
        return { result: `${pts > 0 ? '+' : ''}${pts} points in “${g.name}”` };
      },
    };
    const postAsTeam: ActionDef = {
      meta: {
        type: 'community_post',
        label: "Write community post (as team)",
        category: 'content',
        icon: 'chat',
        summary: 'Publish a post as the team, optionally notifying all members.',
        doc: 'The post appears in the selected channel (leave blank to use the first available channel). Merge fields such as {{contact.first_name}} are supported, for example “Welcome, {{contact.first_name}}!” for a new member.',
        fields: [GROUP_REQUIRED, { key: 'channel', label: 'Channel (name)', type: 'text', placeholder: 'Leave blank for the first available channel' }, { key: 'title', label: "Title", type: 'text', required: true }, { key: 'body', label: 'Text (Markdown)', type: 'textarea', required: true }, { key: 'pinned', label: "Pin", type: 'bool' }, { key: 'notify', label: 'Notify everyone', type: 'bool' }],
        keywords: 'community beitrag post veröffentlichen ankündigung',
        sample: { group_id: '', title: 'New in the club', body: 'Say hello!', notify: false },
      },
      run: (run, step, vars) => {
        const g = groupOf(run.location_id, step.group_id)!;
        const wanted = one(step.channel).toLowerCase();
        const channels = db.all<any>('SELECT * FROM community_channels WHERE group_id = ? ORDER BY position, created_at', g.id);
        const ch = wanted ? channels.find((c) => c.id === one(step.channel) || c.name.toLowerCase() === wanted || c.slug === wanted) : channels.find((c) => !c.admin_only) ?? channels[0];
        if (!ch) throw new Error(wanted ? `Channel “${one(step.channel)}” does not exist` : "The group has no channel");
        const author: Author = { kind: 'team', userId: 'workflow', name: 'Team' };
        const ui = communityUi(app);
        const post = fail(() => createPost(app, g, ch, author, { title: text(step.title, vars), body: text(step.body, vars) }, { pinned: step.pinned === true || step.pinned === 'true', notifyAll: step.notify === true || step.notify === 'true' }));
        ui.postExtras.forEach((h) => h.attach?.(post, g, undefined, 'team'));
        return { result: `Posted “${post.title}” in ${ch.name}`, vars: { community_post_id: post.id } };
      },
    };
    registerActions(app, [grantBadge, sendMessage, givePoints, postAsTeam]);

    app.services.mcpTools = [...(app.services.mcpTools ?? []), ...COMMUNITY_TOOLS];
  },
};

const LOC = { location_id: { type: 'string', description: 'Sub-account or project ID (from ghl_list_projects)' } };
const GROUP_ARG = { group_id: { type: 'string', description: 'Community group ID (from ghl_community_members without group_id)' } };

export const COMMUNITY_TOOLS: Tool[] = [
  {
    name: 'ghl_community_members',
    title: 'Community members',
    description: 'Without group_id, lists the project’s community groups (name, members, and access). With group_id, lists the group’s members with name, email, points, level, posts, and join date. Search by q (name or email); use banned=true to list only banned members.',
    inputSchema: { type: 'object', properties: { ...LOC, ...GROUP_ARG, q: { type: 'string' }, banned: { type: 'boolean' }, limit: { type: 'number', description: 'Maximum 200; default 50' } }, required: ['location_id'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (call, a) => {
      if (!a.group_id) {
        const groups: any[] = await call.api('GET', '/api/community/groups', { location: a.location_id });
        return groups.map((g) => ({ id: g.id, name: g.name, slug: g.slug, status: g.status, members: g.stats?.members ?? g.members, access: g.access?.mode }));
      }
      const qs = new URLSearchParams();
      if (a.q) qs.set('q', String(a.q));
      if (a.banned) qs.set('banned', '1');
      const rows: any[] = await call.api('GET', `/api/community/groups/${encodeURIComponent(String(a.group_id))}/members?${qs}`, { location: a.location_id });
      const limit = Math.min(Math.max(Math.round(Number(a.limit) || 50), 1), 200);
      return rows.slice(0, limit).map((r) => ({ contact_id: r.contact_id, name: r.display_name || [r.first_name, r.last_name].filter(Boolean).join(' '), email: r.email, handle: r.handle, points: r.points, level: r.level, level_name: r.level_name, posts: r.posts, comments: r.comments, joined_at: r.joined_at, banned: !!r.banned_at }));
    },
  },
  {
    name: 'ghl_community_post',
    title: 'Publish community post',
    description: 'Publish a post as the team in a community group (Markdown in the body). Optional: channel_id, pin the post, notify everyone, add a poll (poll {question, options[], days}), or include a video link (YouTube/Vimeo/Loom/MP4) or GIF link.',
    inputSchema: {
      type: 'object',
      properties: { ...LOC, ...GROUP_ARG, title: { type: 'string' }, body: { type: 'string' }, channel_id: { type: 'string' }, pinned: { type: 'boolean' }, notify: { type: 'boolean', description: 'Notify all members' }, poll: { type: 'object', properties: { question: { type: 'string' }, options: { type: 'array', items: { type: 'string' } }, days: { type: 'number' }, multi: { type: 'boolean' } } }, video_url: { type: 'string' }, gif_url: { type: 'string' } },
      required: ['location_id', 'group_id', 'title'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async (call, a) => {
      const { location_id, group_id, ...body } = a;
      const p = await call.api('POST', `/api/community/groups/${encodeURIComponent(String(group_id))}/posts`, { location: String(location_id), body });
      return { id: p.id, title: p.title, channel_id: p.channel_id, url: p.url ?? null };
    },
  },
  {
    name: 'ghl_community_stats',
    title: 'Community metrics',
    description: 'Community group metrics: member growth, net MRR, churn, trial conversion, daily active members, posts and comments per day, top contributors, and engagement rate. Without group_id, returns an overview of all groups. days: 7–366 (default 30).',
    inputSchema: { type: 'object', properties: { ...LOC, ...GROUP_ARG, days: { type: 'number' }, series: { type: 'boolean', description: 'Include daily series instead of totals only' } }, required: ['location_id'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (call, a) => {
      const days = Math.min(Math.max(Math.round(Number(a.days) || 30), 7), 366);
      if (!a.group_id) return call.api('GET', `/api/community/overview?days=${days}`, { location: a.location_id });
      const r = await call.api('GET', `/api/community/groups/${encodeURIComponent(String(a.group_id))}/analytics?days=${days}`, { location: a.location_id });
      if (a.series) return r;
      const { members: _m, dau: _d, activity: _a, ...rest } = r;
      return rest;
    },
  },
  {
    name: 'ghl_community_grant',
    title: 'Community: membership, badges, and points',
    description: 'Apply a membership change: grant=member (add to the group, optional tier_id), remove (end membership), tier (change tier, tier_id), badge (award by name or ID), or points (add or deduct points). Find the person by contact_id or email.',
    inputSchema: {
      type: 'object',
      properties: { ...LOC, ...GROUP_ARG, grant: { type: 'string', enum: ['member', 'remove', 'tier', 'badge', 'points'] }, contact_id: { type: 'string' }, email: { type: 'string' }, tier_id: { type: 'string' }, badge: { type: 'string', description: 'Badge name or ID' }, points: { type: 'number' }, reason: { type: 'string' } },
      required: ['location_id', 'group_id', 'grant'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    run: async (call, a) => {
      const loc = String(a.location_id);
      const gid = encodeURIComponent(String(a.group_id));
      const contactId = async () => {
        if (a.contact_id) return String(a.contact_id);
        if (!a.email) throw new Error("Give contact_id or email");
        const found = await call.api('GET', `/api/contacts?q=${encodeURIComponent(String(a.email))}`, { location: loc });
        const c = (found.contacts ?? []).find((x: any) => String(x.email).toLowerCase() === String(a.email).trim().toLowerCase());
        if (!c) throw new Error(`No contact with the email ${a.email}`);
        return c.id as string;
      };
      const membership = async (cid: string) => {
        const rows: any[] = await call.api('GET', `/api/community/groups/${gid}/memberships`, { location: loc });
        const m = rows.find((r) => r.contact_id === cid);
        if (!m) throw new Error("This person has no membership in the group");
        return m;
      };
      switch (a.grant) {
        case 'member': {
          const body: Record<string, unknown> = { send_login_link: true, ...(a.tier_id ? { tier_id: a.tier_id } : {}) };
          if (a.contact_id) body.contact_id = a.contact_id;
          else if (a.email) body.email = a.email;
          else throw new Error("Give contact_id or email");
          const m = await call.api('POST', `/api/community/groups/${gid}/memberships`, { location: loc, body });
          return { ok: true, membership_id: m.id, status: m.status };
        }
        case 'remove': {
          const m = await membership(await contactId());
          await call.api('PATCH', `/api/community/memberships/${encodeURIComponent(m.id)}`, { location: loc, body: { action: 'end' } });
          return { ok: true };
        }
        case 'tier': {
          if (!a.tier_id) throw new Error("Give tier_id");
          const m = await membership(await contactId());
          await call.api('PATCH', `/api/community/memberships/${encodeURIComponent(m.id)}`, { location: loc, body: { action: 'tier', tier_id: a.tier_id } });
          return { ok: true };
        }
        case 'badge': {
          if (!a.badge) throw new Error("Give the badge (name or ID)");
          const list = await call.api('GET', `/api/community/groups/${gid}/badges`, { location: loc });
          const b = (list.badges as any[]).find((x) => x.id === a.badge || String(x.name).toLowerCase() === String(a.badge).toLowerCase());
          if (!b) throw new Error(`Badge “${a.badge}” not found`);
          return call.api('POST', `/api/community/badges/${encodeURIComponent(b.id)}/award`, { location: loc, body: { contact_id: await contactId(), reason: a.reason } });
        }
        case 'points':
          return call.api('POST', `/api/community/groups/${gid}/points`, { location: loc, body: { contact_id: await contactId(), points: a.points, reason: a.reason } });
        default:
          throw new Error("grant: member, remove, tier, badge or points");
      }
    },
  },
];


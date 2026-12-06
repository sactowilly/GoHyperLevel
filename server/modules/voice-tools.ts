import type { Tool } from './mcp.js';

/**
 * MCP tools of the voice layer: the HyperLevel Agent, Claude and Codex can read and change voice settings, list
 * voices, try one out and transcribe an audio file. Every tool is a thin relay onto the REST API (modules/voice.ts), so
 * permissions, validation and the audit log apply. Audio itself is never returned (too large for a model's context).
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects)' } };
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const RO = { readOnlyHint: true, openWorldHint: false };
const W = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
const OUT = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };
const q = (params: Record<string, unknown>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
};

const SETTINGS_SCHEMA = {
  type: 'object',
  description: 'Provide only the fields to change. tts: {connection_id, model, voice, language, speed 0.5–2, instructions}. stt: {connection_id, model, language}. phone: {engine "twilio"|"own", transport "auto"|"stream"|"turns", tts_connection_id, tts_model, tts_voice, stt_connection_id, stt_model, tts_ws, endpoint_ms 300–2500, barge_in, filler}. agent: {read_aloud, auto_send}. voicemail_transcribe, call_summary (booleans).',
  additionalProperties: true,
};

export const VOICE_TOOLS: Tool[] = [
  {
    name: 'ghl_voice_get_settings',
    title: 'Voice: settings',
    description:
      'Voice settings for a sub-account (text-to-speech, speech recognition, phone agent voice or Twilio voice, and agent voice controls), including connected providers, the configuration for the next call, usage over the last 30 days, and response times.',
    inputSchema: obj({ ...LOC }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', '/api/voice/settings', { location: a.location_id }),
  },
  {
    name: 'ghl_voice_update_settings',
    title: 'Voice: update settings',
    description: 'Updates voice settings (only the specified fields). Connections must exist under Settings → AI Providers. Returns the updated settings.',
    inputSchema: obj({ ...LOC, settings: SETTINGS_SCHEMA }, ['location_id', 'settings']),
    annotations: W,
    run: (call, a) => call.api('PUT', '/api/voice/settings', { location: a.location_id, body: a.settings }),
  },
  {
    name: 'ghl_voice_list_voices',
    title: 'Voice: available voices',
    description: 'Lists voices from the text-to-speech provider (live from the provider or from the built-in list), optionally filtered by language (e.g. "en"). Any voice ID can be entered in the voice setting; free text is always allowed.',
    inputSchema: obj({ ...LOC, connection_id: { type: 'string', description: 'Connection (uses the default mapping if omitted)' }, language: { type: 'string', description: 'Language code, e.g. en or en-US' } }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', `/api/voice/voices${q({ connection_id: a.connection_id, language: a.language })}`, { location: a.location_id }),
  },
  {
    name: 'ghl_voice_test_voice',
    title: 'Test a voice',
    description: 'Speaks a short text with the selected voice (the provider may charge for a few characters) and reports whether it worked: provider, model, voice, and duration. The audio itself is not returned.',
    inputSchema: obj({ ...LOC, text: { type: 'string', description: 'Text (up to 300 characters)' }, voice: { type: 'string' }, connection_id: { type: 'string' }, model: { type: 'string' }, language: { type: 'string' } }, ['location_id']),
    annotations: OUT,
    run: async (call, a) => {
      const { location_id, ...body } = a;
      const r = await call.api('POST', '/api/voice/test', { location: location_id as string, body });
      const { audio: _audio, ...rest } = r as Record<string, unknown>;
      return { ok: true, ...rest };
    },
  },
  {
    name: 'ghl_voice_transcribe',
    title: 'Transcribe audio to text',
    description: 'Transcribes an audio file (voicemail or recording) using the sub-account speech recognition provider. Provide either upload_id (a file from the media library) or url (a public HTTPS address, up to 15 MB).',
    inputSchema: obj({ ...LOC, upload_id: { type: 'string', description: 'ID of a media library file' }, url: { type: 'string', description: 'HTTPS address of the audio file' }, language: { type: 'string', description: 'Language code; defaults to en' }, vocabulary: { type: 'string', description: 'Names and terms to recognize' } }, ['location_id']),
    annotations: OUT,
    run: (call, a) => {
      const { location_id, ...body } = a;
      return call.api('POST', '/api/voice/transcribe-url', { location: location_id as string, body });
    },
  },
  {
    name: 'ghl_voice_phone_latency',
    title: 'Voice: phone response times',
    description: 'How quickly the phone agent responds: summary (median/95th percentile for total time, speech recognition, AI, text-to-speech, and interruptions) and the latest conversation turns.',
    inputSchema: obj({ ...LOC, limit: { type: 'integer', description: 'Number of turns (default 60, maximum 200)' } }, ['location_id']),
    annotations: RO,
    run: (call, a) => call.api('GET', `/api/voice/latency${q({ limit: a.limit })}`, { location: a.location_id }),
  },
];

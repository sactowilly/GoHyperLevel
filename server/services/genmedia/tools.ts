import type { App } from '../../core/app.js';
import { render } from '../../core/template.js';
import type { Caller, Tool } from '../../modules/mcp.js';
import { createJob, kick } from './engine.js';
import { sleep } from './http.js';

/**
 * MCP tools (thin relays onto /api/genmedia – same scoping, checks and audit log as the UI; the
 * in-app agent picks them up from app.services.mcpTools) and the workflow actions
 * “Generate AI image,” “Generate AI video,” and “Text to speech.”
 */

const LOC = { location_id: { type: 'string', description: 'Sub-account/project ID (from ghl_list_projects; optional when using a sub-account key)' } };
const COMMON = {
  connection_id: { type: 'string', description: 'AI provider connection (BYOK); leave empty to use the sub-account default for this capability' },
  model: { type: 'string', description: 'Provider model ID, for example: fal-ai/flux/dev, google/nano-banana, gpt-image-1, veo-3.1-generate-preview' },
  params: { type: 'object', description: 'Raw provider parameters, applied last' },
  wait_seconds: { type: 'integer', minimum: 0, maximum: 120, description: 'How long to wait for the result (otherwise check later with ghl_get_media_job)' },
};
const W = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };

/** Starts a job and waits up to `wait` seconds for it. */
async function startAndWait(call: Caller, a: Record<string, any>, body: Record<string, any>, waitDefault: number) {
  const job = await call.api('POST', '/api/genmedia/jobs', { location: a.location_id, body: { ...body, source: 'mcp', library: true } });
  return waitFor(call, a.location_id, job, Math.max(0, Math.min(120, Number(a.wait_seconds ?? waitDefault) || 0)));
}

/** As an MCP task (Tasks extension): start the job and wait until it is done, up to 30 minutes (modules/mcp.ts → Tool.task). */
const TASK_WAIT_S = 30 * 60;
async function startAndFinish(call: Caller, a: Record<string, any>, body: Record<string, any>) {
  const job = await call.api('POST', '/api/genmedia/jobs', { location: a.location_id, body: { ...body, source: 'mcp', library: true } });
  return waitFor(call, a.location_id, job, TASK_WAIT_S, 4000);
}

async function waitFor(call: Caller, location: string | undefined, job: any, seconds: number, everyMs = 1500) {
  const until = Date.now() + seconds * 1000;
  let cur = job;
  while (!['succeeded', 'failed', 'canceled'].includes(cur.status) && Date.now() < until) {
    await sleep(everyMs);
    cur = await call.api('GET', `/api/genmedia/jobs/${encodeURIComponent(cur.id)}`, { location });
  }
  return summary(cur);
}

function summary(j: any) {
  return {
    job_id: j.id,
    status: j.status,
    capability: j.capability,
    provider: j.provider,
    model: j.model,
    url: j.url,
    files: (j.results ?? []).map((r: any) => ({ url: r.library_url ?? r.url, mime: r.mime, upload_id: r.upload_id })),
    text: j.text ?? undefined,
    cost: j.cost ?? undefined,
    error: j.error ?? undefined,
    hint: j.status === 'queued' || j.status === 'running' ? 'Still running; check later with ghl_get_media_job.' : undefined,
  };
}

export const GENMEDIA_TOOLS: Tool[] = [
  {
    name: 'ghl_generate_image',
    title: "Generate AI image",
    description: 'Generates an image with the sub-account’s connected AI provider (BYOK: fal.ai, kie.ai, Replicate, OpenAI, Gemini, Stability, Runway, Luma, or a custom HTTP template). The result is saved to the media library; its URL is permanent. Optionally pass image_url as a reference for editing or variation.',
    inputSchema: {
      type: 'object',
      properties: { ...LOC, prompt: { type: 'string' }, negative_prompt: { type: 'string' }, aspect_ratio: { type: 'string', enum: ['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '21:9'] }, seed: { type: 'integer' }, image_url: { type: 'string', description: 'Reference image (https)' }, ...COMMON },
      required: ['prompt'],
    },
    annotations: W,
    run: (call, a) => startAndWait(call, a, { capability: 'image', prompt: a.prompt, negative_prompt: a.negative_prompt, aspect_ratio: a.aspect_ratio, seed: a.seed, image_url: a.image_url, connection_id: a.connection_id, model: a.model, params: a.params }, 60),
    task: (call, a) => startAndFinish(call, a, { capability: 'image', prompt: a.prompt, negative_prompt: a.negative_prompt, aspect_ratio: a.aspect_ratio, seed: a.seed, image_url: a.image_url, connection_id: a.connection_id, model: a.model, params: a.params }),
  },
  {
    name: 'ghl_generate_video',
    title: "Generate AI video",
    description: 'Generates a short video (text to video or image to video, for example Veo, Kling, Sora, Runway, or Luma) with the connected AI provider. It usually takes minutes: without wait_seconds, the job_id is returned immediately; check it later with ghl_get_media_job.',
    inputSchema: {
      type: 'object',
      properties: { ...LOC, prompt: { type: 'string' }, negative_prompt: { type: 'string' }, aspect_ratio: { type: 'string', enum: ['16:9', '9:16', '1:1'] }, duration: { type: 'integer', minimum: 1, maximum: 60, description: 'Seconds' }, seed: { type: 'integer' }, image_url: { type: 'string', description: 'Starting image (https) for image to video' }, ...COMMON },
      required: ['prompt'],
    },
    annotations: W,
    run: (call, a) => startAndWait(call, a, { capability: 'video', prompt: a.prompt, negative_prompt: a.negative_prompt, aspect_ratio: a.aspect_ratio, duration: a.duration, seed: a.seed, image_url: a.image_url, connection_id: a.connection_id, model: a.model, params: a.params }, 0),
    task: (call, a) => startAndFinish(call, a, { capability: 'video', prompt: a.prompt, negative_prompt: a.negative_prompt, aspect_ratio: a.aspect_ratio, duration: a.duration, seed: a.seed, image_url: a.image_url, connection_id: a.connection_id, model: a.model, params: a.params }),
  },
  {
    name: 'ghl_generate_audio',
    title: 'Generate AI audio (speech or music)',
    description: 'kind=tts: convert text to speech (ElevenLabs, OpenAI, Gemini, fal, and others; voice = voice ID). kind=music: generate music or sound from a description (Suno via kie.ai, Eleven Music, Lyria, Stable Audio, and others; duration is in seconds). Results are saved as MP3/WAV files in the media library.',
    inputSchema: {
      type: 'object',
      properties: { ...LOC, kind: { type: 'string', enum: ['tts', 'music'] }, text: { type: 'string', description: 'tts: the text to speak; music: the description' }, voice: { type: 'string' }, language: { type: 'string' }, duration: { type: 'integer', minimum: 1, maximum: 600 }, ...COMMON },
      required: ['kind', 'text'],
    },
    annotations: W,
    run: (call, a) => startAndWait(call, a, { capability: a.kind === 'music' ? 'audio_music' : 'audio_tts', prompt: a.text, voice: a.voice, language: a.language, duration: a.kind === 'music' ? a.duration : undefined, connection_id: a.connection_id, model: a.model, params: a.params }, 60),
    task: (call, a) => startAndFinish(call, a, { capability: a.kind === 'music' ? 'audio_music' : 'audio_tts', prompt: a.text, voice: a.voice, language: a.language, duration: a.kind === 'music' ? a.duration : undefined, connection_id: a.connection_id, model: a.model, params: a.params }),
  },
  {
    name: 'ghl_transcribe',
    title: 'Speech to text (transcription)',
    description: 'Transcribes an audio or video file (https link or media library file via upload_id) using the connected provider (OpenAI, ElevenLabs, Gemini, fal Wizper/Whisper, Replicate, and others).',
    inputSchema: {
      type: 'object',
      properties: { ...LOC, audio_url: { type: 'string' }, upload_id: { type: 'string', description: 'File from the media library' }, language: { type: 'string', description: 'For example: en' }, prompt: { type: 'string', description: 'Technical terms or hints' }, ...COMMON },
    },
    annotations: W,
    run: (call, a) => startAndWait(call, a, { capability: 'stt', audio_url: a.audio_url, audio_upload_id: a.upload_id, language: a.language, prompt: a.prompt, connection_id: a.connection_id, model: a.model, params: a.params }, 90),
    task: (call, a) => startAndFinish(call, a, { capability: 'stt', audio_url: a.audio_url, audio_upload_id: a.upload_id, language: a.language, prompt: a.prompt, connection_id: a.connection_id, model: a.model, params: a.params }),
  },
  {
    name: 'ghl_get_media_job',
    title: 'Get AI media job',
    description: 'Gets the status and result (file URLs, text, cost, errors) of an AI media job; wait_seconds waits up to 120 seconds for it to finish.',
    inputSchema: { type: 'object', properties: { ...LOC, job_id: { type: 'string' }, wait_seconds: COMMON.wait_seconds }, required: ['job_id'] },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: async (call, a) => {
      const job = await call.api('GET', `/api/genmedia/jobs/${encodeURIComponent(a.job_id)}`, { location: a.location_id });
      return waitFor(call, a.location_id, job, Math.max(0, Math.min(120, Number(a.wait_seconds ?? 0) || 0)));
    },
  },
];

// --- workflow actions -----------------------------------------------------------------------------------

const TARGET_TEXT: Record<string, string> = { field: 'custom field', note: 'contact note', social_draft: 'social draft', none: "AI Studio" };

function action(app: App, capability: 'image' | 'video' | 'audio_tts') {
  return async (run: any, step: any, vars: Record<string, any>) => {
    const prompt = render(String(capability === 'audio_tts' ? (step.text ?? step.prompt ?? '') : (step.prompt ?? '')), vars).trim();
    if (!prompt) throw new Error(capability === 'audio_tts' ? "Text is missing" : "Prompt is missing");
    const kind = ['field', 'note', 'social_draft'].includes(step.target) ? step.target : 'none';
    const target = kind === 'none' ? null : { type: kind, contactId: run.contact_id, field: step.field, integrationIds: Array.isArray(step.integration_ids) ? step.integration_ids : [], content: render(String(step.social_text ?? ''), vars) };
    const job = await createJob(app, {
      locationId: run.location_id,
      userId: null,
      source: 'workflow',
      target,
      body: { capability, prompt, connection_id: step.connection_id || undefined, model: step.model || undefined, aspect_ratio: step.aspect_ratio || undefined, duration: step.duration || undefined, voice: step.voice || undefined, params: step.params || undefined, library: true },
    });
    kick(app, job.id);
    return `Started (${job.model || job.provider}); result will be added to: ${TARGET_TEXT[kind]}`;
  };
}

export function workflowActions(app: App) {
  return { genmedia_image: action(app, 'image'), genmedia_video: action(app, 'video'), genmedia_tts: action(app, 'audio_tts') };
}

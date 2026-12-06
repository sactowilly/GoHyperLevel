import type { Preset } from './ai-presets.js';

/**
 * More text-model providers for the AI provider gallery (BYOK). Every entry was checked against the provider's own
 * documentation and a live request to its (unauthenticated) model list or error answer in October 2026 – the source
 * is in `docs`; `eu` is only set where the provider's documentation states where data is processed.
 *
 * Skipped on purpose: Lambda Inference API (Lambda announced its wind-down in May 2026 – docs.lambda.ai).
 * The price is an editable estimate in USD per million tokens; where a provider's model list states real prices
 * (OpenRouter, Vercel, Requesty, Novita, Venice, SambaNova, OVHcloud, Featherless) the gallery shows and uses those.
 */

const P = (p: Preset): Preset => p;
const T = ['text'] as const;
const TV = ['text', 'vision'] as const;

export const EXTRA_PRESETS: Preset[] = [
  // --- Gateways: one key, many models ---
  P({
    id: 'requesty', label: 'Requesty', group: 'text', wire: 'openai', baseUrl: 'https://router.requesty.ai/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Requesty API key',
    capabilities: [...TV], models: { text: ['deepseek/deepseek-chat', 'xai/grok-4', 'google/gemini-3.1-flash-lite'] }, listModels: 'openai', infoKind: 'requesty', price: { input: 1, output: 3 },
    keyUrl: 'https://app.requesty.ai/sign-up', docs: 'https://docs.requesty.ai/quickstart', tags: ['gateway'], verified: '2026-10',
    note: 'LLM gateway: one key for many providers, including EU-hosted providers such as Scaleway. The list shows prices by model.',
  }),
  P({
    id: 'vercel', label: 'Vercel AI Gateway', group: 'text', wire: 'openai', baseUrl: 'https://ai-gateway.vercel.sh/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'AI Gateway key',
    capabilities: [...TV], models: { text: ['anthropic/claude-sonnet-5.5', 'openai/gpt-6.1-sol', 'deepseek/deepseek-v4.1-flash'] }, listModels: 'openai', infoKind: 'vercel', price: { input: 3, output: 15 },
    keyUrl: 'https://vercel.com/dashboard/ai-gateway', docs: 'https://vercel.com/docs/ai-gateway/sdks-and-apis/openai-chat-completions', tags: ['gateway'], verified: '2026-10',
    note: 'Model IDs use a provider prefix (anthropic/claude-sonnet-5.5). The list shows prices by model.',
  }),
  P({
    id: 'cloudflare', label: 'Cloudflare (Workers AI & AI Gateway)', group: 'text', wire: 'openai', baseUrl: 'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/v1', customUrl: true, auth: 'bearer', headers: { 'cf-aig-gateway-id': 'default' }, keyRequired: true, keyHint: 'Cloudflare API token (Workers AI: Read)',
    capabilities: [...TV], models: { text: ['@cf/openai/gpt-oss-120b', '@cf/moonshotai/kimi-k2.6', '@cf/meta/llama-3.3-70b-instruct-fp8-fast'] }, listModels: 'none', price: { input: 0.5, output: 1.5 },
    keyUrl: 'https://dash.cloudflare.com/profile/api-tokens', docs: 'https://developers.cloudflare.com/ai-gateway/usage/rest-api/', tags: ['gateway', 'cheap'], verified: '2026-10',
    note: 'Replace {account_id} in the URL with your Cloudflare account ID. Workers AI model IDs use @cf/provider/model; other providers use provider/model. Billing goes through Cloudflare.',
  }),
  // --- Open-model inference ---
  P({
    id: 'nebius', label: 'Nebius Token Factory', group: 'text', wire: 'openai', baseUrl: 'https://api.tokenfactory.nebius.com/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Nebius API key',
    capabilities: [...T], models: { text: ['deepseek-ai/DeepSeek-R1-0528'] }, listModels: 'openai', price: { input: 0.5, output: 1.5 },
    keyUrl: 'https://tokenfactory.nebius.com/', docs: 'https://docs.tokenfactory.nebius.com/', tags: ['cheap'], verified: '2026-10',
  }),
  P({
    id: 'novita', label: 'Novita AI', group: 'text', wire: 'openai', baseUrl: 'https://api.novita.ai/openai/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Novita API key',
    capabilities: [...TV], models: { text: ['deepseek/deepseek-v4.1-flash', 'zai-org/glm-5.3', 'moonshotai/kimi-k3'] }, listModels: 'openai', infoKind: 'novita', price: { input: 0.4, output: 1.5 },
    keyUrl: 'https://novita.ai/settings/key-management', docs: 'https://docs.novita.ai/guides/llm-api', tags: ['cheap'], verified: '2026-10',
  }),
  P({
    id: 'hyperbolic', label: 'Hyperbolic', group: 'text', wire: 'openai', baseUrl: 'https://api.hyperbolic.xyz/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Hyperbolic API key',
    capabilities: [...TV], models: { text: ['meta-llama/Meta-Llama-3.1-70B-Instruct'] }, listModels: 'openai', price: { input: 0.4, output: 0.4 },
    keyUrl: 'https://app.hyperbolic.ai/settings', docs: 'https://www.hyperbolic.ai/docs/inference/quickstart', tags: ['cheap'], verified: '2026-10',
  }),
  P({
    id: 'sambanova', label: 'SambaNova Cloud', group: 'text', wire: 'openai', baseUrl: 'https://api.sambanova.ai/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'SambaNova API key',
    capabilities: [...T], models: { text: ['DeepSeek-V3.1', 'gpt-oss-120b', 'Meta-Llama-3.3-70B-Instruct'] }, listModels: 'openai', infoKind: 'sambanova', price: { input: 0.6, output: 1.2 },
    keyUrl: 'https://cloud.sambanova.ai/apis', docs: 'https://docs.sambanova.ai/docs/en/features/openai-compatibility', tags: ['fast'], verified: '2026-10',
  }),
  P({
    id: 'featherless', label: 'Featherless', group: 'text', wire: 'openai', baseUrl: 'https://api.featherless.ai/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Featherless API key',
    capabilities: [...T], models: { text: ['meta-llama/Llama-3.3-70B-Instruct'] }, listModels: 'openai', infoKind: 'featherless', price: { input: 0.1, output: 0.2 },
    keyUrl: 'https://featherless.ai/account/api-keys', docs: 'https://featherless.ai/docs/api-overview-and-common-options', tags: ['cheap'], verified: '2026-10',
    note: 'A very large selection of open-source models (over 20,000), usually included in a fixed-price subscription. Search the list from the top.',
  }),
  P({
    id: 'venice', label: 'Venice', group: 'text', wire: 'openai', baseUrl: 'https://api.venice.ai/api/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Venice API key',
    capabilities: [...TV], models: { text: ['zai-org-glm-5', 'kimi-k2-6'] }, listModels: 'openai', infoKind: 'venice', price: { input: 0.7, output: 2.5 },
    keyUrl: 'https://venice.ai/settings/api', docs: 'https://docs.venice.ai/overview/getting-started', verified: '2026-10',
    note: 'Privacy-focused provider. Review Venice’s data handling at docs.venice.ai/overview/privacy to decide whether it fits your use case.',
  }),
  // --- Models from China, via the international platforms ---
  P({
    id: 'moonshot', label: 'Moonshot AI (Kimi)', group: 'text', wire: 'openai', baseUrl: 'https://api.moonshot.ai/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'sk-…',
    capabilities: [...T], models: { text: ['kimi-k3', 'kimi-k2.6', 'kimi-k2.7-code-highspeed'] }, listModels: 'openai', price: { input: 0.6, output: 2.5 },
    keyUrl: 'https://platform.kimi.ai/console/api-keys', docs: 'https://platform.kimi.ai/docs/guide/start-using-kimi-api', tags: ['cheap'], verified: '2026-10',
    note: 'International platform (api.moonshot.ai). Data is processed by Moonshot outside the EU.',
  }),
  P({
    id: 'zai', label: 'Zhipu GLM (Z.ai)', group: 'text', wire: 'openai', baseUrl: 'https://api.z.ai/api/paas/v4', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Z.ai API key',
    capabilities: [...TV], models: { text: ['glm-5.3', 'glm-5.3-flash'] }, listModels: 'none', price: { input: 0.6, output: 2.2 },
    keyUrl: 'https://z.ai/manage-apikey/apikey-list', docs: 'https://docs.z.ai/guides/overview/quick-start', tags: ['cheap'], verified: '2026-10',
    note: 'General API (paas/v4). The “GLM Coding Plan” has a separate endpoint intended only for coding tools and should not be used here. Data is processed by Z.ai outside the EU.',
  }),
  P({
    id: 'qwen', label: 'Alibaba Qwen (Model Studio)', group: 'text', wire: 'openai', baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', customUrl: true, auth: 'bearer', keyRequired: true, keyHint: 'sk-… (regional Model Studio key)',
    capabilities: [...TV], models: { text: ['qwen-plus', 'qwen3.8-max'] }, listModels: 'none', price: { input: 0.4, output: 1.2 },
    keyUrl: 'https://modelstudio.console.alibabacloud.com/', docs: 'https://www.alibabacloud.com/help/en/model-studio/compatibility-of-openai-with-dashscope', tags: ['cheap'], verified: '2026-10',
    note: 'Keys work only in their region. Newer accounts use a URL with a workspace ID (https://<workspace>.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1; US: https://dashscope-us.aliyuncs.com/compatible-mode/v1). Enter it here. The API does not provide a model list.',
  }),
  P({
    id: 'minimax', label: 'MiniMax', group: 'text', wire: 'openai', baseUrl: 'https://api.minimax.io/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'MiniMax API key',
    capabilities: [...T], models: { text: ['MiniMax-M3', 'MiniMax-M2.7'] }, listModels: 'none', price: { input: 0.3, output: 1.2 },
    keyUrl: 'https://platform.minimax.io/user-center/basic-information/interface-key', docs: 'https://platform.minimax.io/docs/api-reference/text-openai-api', tags: ['cheap'], verified: '2026-10',
    note: 'According to MiniMax, MiniMax-M3.1-Flash-Preview is currently available only through “M Plan” and “MiniMax Code,” not this API.',
  }),
  // --- Specialists ---
  P({
    id: 'cohere', label: 'Cohere (Compatibility API)', group: 'text', wire: 'openai', baseUrl: 'https://api.cohere.ai/compatibility/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Cohere API key',
    capabilities: ['text', 'embeddings'], models: { text: ['command-a-plus-05-2026'], embeddings: ['embed-v5.0-pro'] }, listModels: 'none', price: { input: 2.5, output: 10 },
    keyUrl: 'https://dashboard.cohere.com/api-keys', docs: 'https://docs.cohere.com/docs/compatibility-api', verified: '2026-10',
    note: 'Cohere’s OpenAI-compatible layer supports chat (including tools), embeddings, and transcription. Unsupported parameters include n, logit_bias, and parallel_tool_calls.',
  }),
  P({
    id: 'ai21', label: 'AI21 (Jamba)', group: 'text', wire: 'openai', baseUrl: 'https://api.ai21.com/studio/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'AI21 API key',
    capabilities: [...T], models: { text: ['jamba-large', 'jamba-mini'] }, listModels: 'none', price: { input: 2, output: 8 },
    keyUrl: 'https://docs.ai21.com/docs/create-api-key', docs: 'https://docs.ai21.com/reference/jamba-1-6-api-ref', verified: '2026-10',
    note: 'Jamba models: up to 4,096 output tokens per response.',
  }),
  // --- kie.ai as chat provider (the media preset "kie" stays as it is) ---
  P({
    id: 'kie_llm', label: 'kie.ai (Claude models)', group: 'text', wire: 'anthropic', baseUrl: 'https://api.kie.ai/anthropic', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'kie.ai API key (same as for media)',
    capabilities: [...TV], models: { text: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-4-5'] }, listModels: 'anthropic', price: { input: 3, output: 15 },
    keyUrl: 'https://kie.ai/api-key', docs: 'https://docs.kie.ai/ai-agent/claude-code.md', referral: 'kie', verified: '2026-10',
    note: 'kie.ai uses the Anthropic API (URL https://api.kie.ai/anthropic, bearer authentication). Model IDs match Anthropic’s. kie.ai GPT and Gemini chat models each have their own URL; enter them as “Custom.”',
  }),
  // --- EU hosting (DSGVO): the documentation says where data is processed ---
  P({
    id: 'ionos', label: 'IONOS AI Model Hub', group: 'text', wire: 'openai', baseUrl: 'https://openai.inference.de-txl.ionos.com/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'IONOS-Token (Token Manager)',
    capabilities: ['text', 'vision', 'embeddings'], models: { text: ['meta-llama/Llama-3.3-70B-Instruct', 'openai/gpt-oss-120b'], embeddings: ['BAAI/bge-m3'] }, listModels: 'openai', price: { input: 0.7, output: 0.9 },
    keyUrl: 'https://dcd.ionos.com/', docs: 'https://docs.ionos.com/cloud/ai/ai-model-hub/how-tos/text-generation', verified: '2026-10',
    eu: { region: 'Germany', source: 'https://docs.ionos.com/cloud/ai/ai-model-hub/ai-model-hub.md', note: 'IONOS states that processing takes place only in Germany and that prompts are not used for training.' },
    note: 'Create the token in IONOS Data Center Designer under “Management → Token Manager.” New customers first need a Public Cloud contract.',
  }),
  P({
    id: 'stackit', label: 'STACKIT AI Model Serving', group: 'text', wire: 'openai', baseUrl: 'https://api.openai-compat.model-serving.eu01.onstackit.cloud/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'STACKIT-Auth-Token',
    capabilities: ['text', 'vision', 'embeddings'], models: { text: [], embeddings: ['intfloat/e5-mistral-7b-instruct'] }, listModels: 'openai', price: { input: 0.7, output: 0.9 },
    keyUrl: 'https://portal.stackit.cloud/', docs: 'https://docs.stackit.cloud/products/data-and-ai/ai-model-serving/how-tos/use-the-models/', verified: '2026-10',
    eu: { region: 'EU', source: 'https://stackit.com/en/products/data-ai', note: 'STACKIT states that the service is hosted entirely in European data centers and is GDPR-compliant; requests are not stored.' },
    note: 'Create an auth token in the STACKIT portal under “AI Model Serving → Auth Tokens.” Model IDs appear in the list in provider/model format.',
  }),
  P({
    id: 'ovh', label: 'OVHcloud AI Endpoints', group: 'text', wire: 'openai', baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'OVHcloud AI Endpoints key',
    capabilities: [...TV], models: { text: ['gpt-oss-120b', 'Meta-Llama-3_3-70B-Instruct', 'Mistral-Small-3.2-24B-Instruct-2506'] }, listModels: 'openai', infoKind: 'ovh', price: { input: 0.3, output: 0.5 },
    keyUrl: 'https://www.ovhcloud.com/en/public-cloud/ai-endpoints/', docs: 'https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-getting-started', tags: ['cheap'], verified: '2026-10',
    eu: { region: 'France', source: 'https://docs.ovhcloud.com/en/guides/public-cloud/ai-machine-learning/ai-endpoints-capabilities', note: 'OVHcloud states that the infrastructure runs in Gravelines, France, and that data is neither stored nor shared. The product page says availability is “Worldwide (non-EU)”; check whether your country is included.' },
    note: 'Create a key in OVHcloud Manager under Public Cloud → AI & Machine Learning → AI Endpoints. Without a key, the limit is very low (2 requests per minute).',
  }),
  P({
    id: 'scaleway', label: 'Scaleway Generative APIs', group: 'text', wire: 'openai', baseUrl: 'https://api.scaleway.ai/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Scaleway-API-Secret-Key',
    capabilities: ['text', 'vision', 'embeddings'], models: { text: ['gpt-oss-120b', 'llama-3.3-70b-instruct', 'mistral-small-3.2-24b-instruct-2506'], embeddings: ['qwen3-embedding-8b'] }, listModels: 'openai', price: { input: 0.9, output: 0.9 },
    keyUrl: 'https://console.scaleway.com/iam/api-keys', docs: 'https://www.scaleway.com/en/docs/generative-apis/quickstart/', tags: ['cheap'], verified: '2026-10',
    eu: { region: 'EU', source: 'https://www.scaleway.com/en/docs/generative-apis/quickstart.md', note: 'Scaleway states that the service is hosted in European data centers.' },
  }),
  P({
    id: 'mistral_eu', label: 'Mistral AI – EU endpoint', group: 'text', wire: 'openai', baseUrl: 'https://api.eu.mistral.ai/v1', customUrl: false, auth: 'bearer', keyRequired: true, keyHint: 'Mistral API key (same as Mistral AI)',
    capabilities: ['text', 'vision', 'embeddings'], models: { text: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest'], embeddings: ['mistral-embed'] }, listModels: 'openai', price: { input: 2.2, output: 6.6 },
    keyUrl: 'https://console.mistral.ai/api-keys', docs: 'https://docs.mistral.ai/inference/regional-inference.md', referral: 'mistral', verified: '2026-10',
    eu: { region: 'EU', source: 'https://docs.mistral.ai/inference/regional-inference.md', note: 'Regional inference processes data in data centers in the EU and EFTA countries. Account management and billing remain with Mistral outside this region.' },
    note: 'Use the same account and key as “Mistral AI,” but connect through api.eu.mistral.ai. It costs 10% more. Agents, batch, and files are unavailable; only tool calls are supported. Model availability varies by region; the list shows what is available.',
  }),
];

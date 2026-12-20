export interface SiliconFlowEnv {
  SILICONFLOW_API_KEY?: string;
  SILICONFLOW_BASE_URL?: string;
}

export const DEFAULT_BASE_URL = 'https://api.siliconflow.cn/v1';
export const DEFAULT_LLM_MODEL = 'Qwen/Qwen2.5-7B-Instruct';
export const DEFAULT_IMAGE_MODEL = 'Kwai-Kolors/Kolors';
export const VOICE_MODEL = 'FunAudioLLM/CosyVoice2-0.5B';

const PASTEL_PALETTES = [
  { bgTint: '#FFF6E8', borderTint: '#F4C08A' },
  { bgTint: '#FFECEE', borderTint: '#F49EA7' },
  { bgTint: '#E9F5FF', borderTint: '#8FC8F5' },
  { bgTint: '#ECF9F0', borderTint: '#95CFA8' },
  { bgTint: '#F4ECFF', borderTint: '#C3A6EA' },
  { bgTint: '#FFFBE2', borderTint: '#F0D066' },
];

const STYLE_PROMPT_SUFFIX =
  'cute children picture book illustration, soft pastel colors, clean bold rounded warm-brown outlines, centered single friendly smiling subject on a solid warm cream-white (#FFFDF7) background, minimalist toddler flashcard style, adorable kawaii proportions, soft watercolor-vector finish, no text, no letters, no numbers, no border, no watermark, square 1:1 composition';

function getBaseUrl(env: SiliconFlowEnv): string {
  return (env.SILICONFLOW_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function resolveApiKey(request: Request, env: SiliconFlowEnv): string {
  const headerKey = request.headers.get('X-SiliconFlow-Key')?.trim();
  if (headerKey) return headerKey;
  return env.SILICONFLOW_API_KEY?.trim() || '';
}

function extractUpstreamDetail(rawBody: string): string {
  try {
    const parsed = JSON.parse(rawBody) as { message?: string; error?: string | { message?: string } };
    if (typeof parsed.message === 'string') return parsed.message.trim();
    if (typeof parsed.error === 'string') return parsed.error.trim();
    if (parsed.error && typeof parsed.error.message === 'string') return parsed.error.message.trim();
  } catch {
    // plain text fallback
  }
  return rawBody.slice(0, 140).trim();
}

export function mapUpstreamError(status: number, rawBody: string): string {
  const lower = rawBody.toLowerCase();
  const detail = extractUpstreamDetail(rawBody);
  if (status === 401 || lower.includes('invalid token') || lower.includes('unauthorized')) {
    const suffix = detail ? `（${detail}）` : '';
    return `API Key 无效或已过期${suffix}。若已配置 .env.local，请先清空上方浏览器手动输入框后重试。`;
  }
  if (
    status === 403 ||
    rawBody.includes('实名') ||
    lower.includes('real-name') ||
    lower.includes('identity') ||
    lower.includes('verify')
  ) {
    return '权限受限：使用自定义声音克隆前，请先在 cloud.siliconflow.cn 完成账号实名认证。';
  }
  if (status === 402 || rawBody.includes('余额') || lower.includes('insufficient')) {
    return '硅基流动账户余额不足，请前往控制台充值或查看免费额度。';
  }
  if (status === 429 || lower.includes('rate limit')) {
    return '请求太快啦，请稍等几秒再试一次。';
  }
  return detail ? `云端服务返回错误（${status}）：${detail}` : `云端服务返回错误（${status}），请稍后重试。`;
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function sanitizeCustomVoiceName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length >= 3) return cleaned.slice(0, 40);
  return `parent_voice_${Date.now().toString(36).slice(-5)}`;
}

export function handleHealth(env: SiliconFlowEnv): Response {
  return jsonResponse({
    ok: true,
    serverKeyConfigured: Boolean(env.SILICONFLOW_API_KEY?.trim()),
    baseUrl: getBaseUrl(env),
  });
}

export async function handleTestConnection(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  const headerKey = request.headers.get('X-SiliconFlow-Key')?.trim();
  const serverKey = env.SILICONFLOW_API_KEY?.trim();
  const keySource: 'header' | 'server' | 'none' = headerKey
    ? 'header'
    : serverKey
      ? 'server'
      : 'none';
  const apiKey = headerKey || serverKey || '';

  if (!apiKey) {
    return jsonResponse({
      ok: false,
      keySource: 'none',
      error: '未配置硅基流动 API Key',
    }, 401);
  }

  const upstream = await fetch(`${getBaseUrl(env)}/models?type=text&sub_type=chat`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });

  if (!upstream.ok) {
    const raw = await upstream.text();
    return jsonResponse({
      ok: false,
      keySource,
      error: mapUpstreamError(upstream.status, raw),
    }, upstream.status);
  }

  return jsonResponse({
    ok: true,
    keySource,
  });
}

interface RawGeneratedItem {
  zhName?: string;
  enName?: string;
  zhPrompt?: string;
  enPrompt?: string;
  zhPraise?: string;
  enPraise?: string;
  imageSubject?: string;
}

export async function handleGenerateItems(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  const apiKey = resolveApiKey(request, env);
  if (!apiKey) {
    return jsonResponse(
      { error: '未配置硅基流动 API Key，请在 Cloudflare 环境变量或家长专区填入密钥。' },
      401,
    );
  }

  let body: {
    themeName?: string;
    count?: number;
    existingNames?: string[];
    llmModel?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: '请求格式不正确。' }, 400);
  }

  const themeName = (body.themeName || '').trim();
  if (!themeName) {
    return jsonResponse({ error: '请输入想要生成的主题名称。' }, 400);
  }

  const count = Math.max(2, Math.min(12, Math.round(Number(body.count) || 4)));
  const existingNames = Array.isArray(body.existingNames)
    ? body.existingNames.map((n) => String(n).trim()).filter(Boolean)
    : [];
  const model = (body.llmModel || DEFAULT_LLM_MODEL).trim() || DEFAULT_LLM_MODEL;

  const avoidClause =
    existingNames.length > 0
      ? `请绝对不要重复这些已有词条：${existingNames.join('、')}。`
      : '';

  const systemPrompt =
    '你是专业的2岁幼儿早教绘本编辑。请严格输出合法JSON对象，不要包含任何额外说明或markdown。';
  const userPrompt = `请为主题「${themeName}」构思 ${count} 个非常适合2岁宝宝识别、外形特征鲜明、可爱具体、容易画成单独卡通卡片的物品。${avoidClause}

严格按以下 JSON 结构返回：
{
  "themeEnTitle": "English Theme Title",
  "items": [
    {
      "zhName": "简短中文名（1-4字，如小恐龙）",
      "enName": "Simple English Name (1-2 words)",
      "zhPrompt": "温柔口语化的中文提问（如：哪一个是小恐龙呀？）",
      "enPrompt": "Friendly English question (e.g. Where is the dinosaur?)",
      "zhPraise": "热情表扬语（如：太棒啦！这就是小恐龙！）",
      "enPraise": "Warm praise (e.g. Yay! That is the dinosaur!)",
      "imageSubject": "English visual description of the single cute smiling object for illustration (e.g. a cute friendly baby green T-Rex dinosaur waving)"
    }
  ]
}`;

  const upstream = await fetch(`${getBaseUrl(env)}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.85,
      max_tokens: 3200,
      response_format: { type: 'json_object' },
    }),
  });

  if (!upstream.ok) {
    const errText = await upstream.text();
    return jsonResponse({ error: mapUpstreamError(upstream.status, errText) }, upstream.status);
  }

  const data = (await upstream.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || '';

  let parsed: { themeEnTitle?: string; items?: RawGeneratedItem[] };
  try {
    parsed = JSON.parse(stripJsonFences(content)) as typeof parsed;
  } catch {
    return jsonResponse({ error: '大模型返回的题目格式解析失败，请再试一次。' }, 502);
  }

  const existingSet = new Set(existingNames.map((n) => n.toLowerCase()));
  const seenInBatch = new Set<string>();
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

  const items = rawItems
    .map((item, idx) => {
      const zhName = String(item.zhName || '').trim();
      const enName = String(item.enName || zhName).trim();
      const subject = String(item.imageSubject || `a cute friendly smiling ${enName}`).trim();
      const palette = PASTEL_PALETTES[idx % PASTEL_PALETTES.length];

      return {
        zhName,
        enName,
        zhPrompt: String(item.zhPrompt || `哪一个是${zhName}呀？`).trim(),
        enPrompt: String(item.enPrompt || `Where is the ${enName.toLowerCase()}?`).trim(),
        zhPraise: String(item.zhPraise || `太棒啦！这就是${zhName}！`).trim(),
        enPraise: String(item.enPraise || `Yay! That is the ${enName.toLowerCase()}!`).trim(),
        imagePrompt: `${subject}, ${STYLE_PROMPT_SUFFIX}`,
        bgTint: palette.bgTint,
        borderTint: palette.borderTint,
      };
    })
    .filter((item) => {
      if (!item.zhName) return false;
      const keyZh = item.zhName.toLowerCase();
      const keyEn = item.enName.toLowerCase();
      if (existingSet.has(keyZh) || existingSet.has(keyEn)) return false;
      if (seenInBatch.has(keyZh)) return false;
      seenInBatch.add(keyZh);
      return true;
    })
    .slice(0, count);

  if (items.length === 0) {
    return jsonResponse({ error: '未能生成新的不重复词条，请换个主题或再试一次。' }, 502);
  }

  return jsonResponse({
    themeEnTitle: String(parsed.themeEnTitle || themeName).trim(),
    items,
  });
}

export async function handleGenerateImage(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  const apiKey = resolveApiKey(request, env);
  if (!apiKey) {
    return jsonResponse({ error: '未配置硅基流动 API Key。' }, 401);
  }

  let body: { prompt?: string; imageModel?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: '请求格式不正确。' }, 400);
  }

  const prompt = (body.prompt || '').trim();
  if (!prompt) {
    return jsonResponse({ error: '缺少绘图提示词。' }, 400);
  }

  const model = (body.imageModel || DEFAULT_IMAGE_MODEL).trim() || DEFAULT_IMAGE_MODEL;

  const upstream = await fetch(`${getBaseUrl(env)}/images/generations`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      prompt,
      image_size: '1024x1024',
      batch_size: 1,
      num_inference_steps: 20,
    }),
  });

  if (!upstream.ok) {
    const errText = await upstream.text();
    return jsonResponse({ error: mapUpstreamError(upstream.status, errText) }, upstream.status);
  }

  const data = (await upstream.json()) as {
    images?: Array<{ url?: string }>;
    data?: Array<{ url?: string }>;
  };
  const imgUrl = data.images?.[0]?.url || data.data?.[0]?.url;
  if (!imgUrl) {
    return jsonResponse({ error: '生图接口未返回有效图片地址。' }, 502);
  }

  const imgRes = await fetch(imgUrl);
  if (!imgRes.ok) {
    return jsonResponse({ error: '下载生成的卡通插画失败，请重试。' }, 502);
  }

  const contentType = imgRes.headers.get('Content-Type') || 'image/jpeg';
  const imgBytes = await imgRes.arrayBuffer();

  return new Response(imgBytes, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
    },
  });
}

export async function handleVoiceClone(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  const apiKey = resolveApiKey(request, env);
  if (!apiKey) {
    return jsonResponse({ error: '未配置硅基流动 API Key。' }, 401);
  }

  let body: { audioDataUri?: string; text?: string; customName?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: '请求格式不正确。' }, 400);
  }

  const audioDataUri = (body.audioDataUri || '').trim();
  const text = (body.text || '').trim();
  if (!audioDataUri.startsWith('data:audio/')) {
    return jsonResponse({ error: '音频数据无效，请重新录音或上传音频文件。' }, 400);
  }
  if (!text) {
    return jsonResponse({ error: '请填写与录音内容完全一致的参考文字。' }, 400);
  }

  const customName = sanitizeCustomVoiceName(body.customName || 'parent_voice');

  const upstream = await fetch(`${getBaseUrl(env)}/uploads/audio/voice`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: VOICE_MODEL,
      customName,
      text,
      audio: audioDataUri,
    }),
  });

  if (!upstream.ok) {
    const errText = await upstream.text();
    return jsonResponse({ error: mapUpstreamError(upstream.status, errText) }, upstream.status);
  }

  const data = (await upstream.json()) as { uri?: string };
  if (!data.uri) {
    return jsonResponse({ error: '声音克隆接口未返回音色 ID（uri）。' }, 502);
  }

  return jsonResponse({
    uri: data.uri,
    customName,
  });
}

export async function handleVoiceDelete(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  const apiKey = resolveApiKey(request, env);
  if (!apiKey) {
    return jsonResponse({ error: '未配置硅基流动 API Key。' }, 401);
  }

  let body: { uri?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: '请求格式不正确。' }, 400);
  }

  const uri = (body.uri || '').trim();
  if (!uri) {
    return jsonResponse({ error: '缺少音色 uri。' }, 400);
  }

  const upstream = await fetch(`${getBaseUrl(env)}/audio/voice/deletions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ uri }),
  });

  if (!upstream.ok) {
    const errText = await upstream.text();
    return jsonResponse({ error: mapUpstreamError(upstream.status, errText) }, upstream.status);
  }

  return jsonResponse({ ok: true });
}

export async function handleVoiceSpeak(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  const apiKey = resolveApiKey(request, env);
  if (!apiKey) {
    return jsonResponse({ error: '未配置硅基流动 API Key。' }, 401);
  }

  let body: { text?: string; voiceUri?: string; speed?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: '请求格式不正确。' }, 400);
  }

  const text = (body.text || '').trim();
  const voiceUri = (body.voiceUri || '').trim();
  if (!text || !voiceUri) {
    return jsonResponse({ error: '缺少要朗读的文字或音色 uri。' }, 400);
  }

  const speed = Math.max(0.5, Math.min(1.5, Number(body.speed) || 0.9));

  const upstream = await fetch(`${getBaseUrl(env)}/audio/speech`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: VOICE_MODEL,
      input: text,
      voice: voiceUri,
      response_format: 'mp3',
      sample_rate: 44100,
      speed,
      gain: 0,
    }),
  });

  if (!upstream.ok) {
    const errText = await upstream.text();
    return jsonResponse({ error: mapUpstreamError(upstream.status, errText) }, upstream.status);
  }

  const audioBytes = await upstream.arrayBuffer();
  return new Response(audioBytes, {
    status: 200,
    headers: {
      'Content-Type': upstream.headers.get('Content-Type') || 'audio/mpeg',
      'Cache-Control': 'no-store',
    },
  });
}

export async function routeSiliconFlowApi(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');

  if (path === '/api/health' && request.method === 'GET') {
    return handleHealth(env);
  }
  if (path === '/api/test-connection' && request.method === 'POST') {
    return handleTestConnection(request, env);
  }
  if (path === '/api/generate-items' && request.method === 'POST') {
    return handleGenerateItems(request, env);
  }
  if (path === '/api/generate-image' && request.method === 'POST') {
    return handleGenerateImage(request, env);
  }
  if (path === '/api/voice/clone' && request.method === 'POST') {
    return handleVoiceClone(request, env);
  }
  if (path === '/api/voice/delete' && request.method === 'POST') {
    return handleVoiceDelete(request, env);
  }
  if (path === '/api/voice/speak' && request.method === 'POST') {
    return handleVoiceSpeak(request, env);
  }
  return null;
}

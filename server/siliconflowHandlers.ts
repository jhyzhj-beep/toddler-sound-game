import { getCuratedThemePool } from './builtinThemePools';

export interface CloudflareAiBinding {
  run: (model: string, inputs: Record<string, unknown>) => Promise<unknown>;
}

export interface CloudflareKvBinding {
  get: (key: string, options?: { type?: 'text' | 'json' | 'arrayBuffer' }) => Promise<unknown>;
  put: (key: string, value: string | ArrayBuffer | ArrayBufferView) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

export interface SiliconFlowEnv {
  SILICONFLOW_API_KEY?: string;
  SILICONFLOW_BASE_URL?: string;
  AI?: CloudflareAiBinding;
  CATALOG_KV?: CloudflareKvBinding;
  SYNC_MODE?: 'local-lan' | 'cloudflare-kv';
  LAN_URLS?: string[];
}

export const DEFAULT_BASE_URL = 'https://api.siliconflow.cn/v1';
export const DEFAULT_LLM_MODEL = 'Qwen/Qwen3-30B-A3B-Instruct-2507';
export const DEFAULT_IMAGE_MODEL = 'Kwai-Kolors/Kolors';
export const VOICE_MODEL = 'FunAudioLLM/CosyVoice2-0.5B';
export const CF_LLM_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const CF_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';

const PASTEL_PALETTES = [
  { bgTint: '#FFF6E8', borderTint: '#F4C08A' },
  { bgTint: '#FFECEE', borderTint: '#F49EA7' },
  { bgTint: '#E9F5FF', borderTint: '#8FC8F5' },
  { bgTint: '#ECF9F0', borderTint: '#95CFA8' },
  { bgTint: '#F4ECFF', borderTint: '#C3A6EA' },
  { bgTint: '#FFFBE2', borderTint: '#F0D066' },
];

export const ZH_STYLE_SUFFIX =
  '儿童绘本扁平卡通插画，单一主角居中完整展示，柔和马卡龙色调，圆润棕色粗描边，纯奶白色简洁背景，可爱微笑表情，无文字，无边框';

export const EN_FLUX_STYLE_SUFFIX =
  'cute children picture book flat cartoon illustration, single centered smiling subject, full body visible, soft pastel colors, bold rounded warm-brown outlines, clean solid warm cream-white background, toddler flashcard style, no text, no letters, no numbers, no border, no watermark';

export const DEFAULT_NEGATIVE_PROMPT =
  '文字, 字母, 数字, 水印, 签名, 边框, 多个物体, 复杂背景, 写实照片, 模糊, 畸形, 多余肢体, 拼贴图, 人物';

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
    cfAiAvailable: Boolean(env.AI),
    cloudSyncAvailable: Boolean(env.CATALOG_KV),
    syncMode: env.SYNC_MODE ?? (env.CATALOG_KV ? 'cloudflare-kv' : 'none'),
    lanUrls: env.LAN_URLS ?? [],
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
  zhImageDesc?: string;
  enImageDesc?: string;
  imageSubject?: string;
}

function extractTextFromCfLlmResult(result: unknown): string {
  if (!result) return '';
  if (typeof result === 'string') return result;
  if (typeof result === 'object') {
    const obj = result as {
      response?: unknown;
      choices?: Array<{ message?: { content?: string } }>;
    };
    if (typeof obj.response === 'string') return obj.response;
    if (obj.response && typeof obj.response === 'object') {
      return JSON.stringify(obj.response);
    }
    const content = obj.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content;
  }
  return '';
}

function extractJsonObject(raw: string): string {
  const stripped = stripJsonFences(raw);
  const firstBrace = stripped.indexOf('{');
  const lastBrace = stripped.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return stripped.slice(firstBrace, lastBrace + 1);
  }
  return stripped;
}

function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function normalizeCfImageResult(result: unknown): Promise<Uint8Array | null> {
  if (!result) return null;
  if (result instanceof Uint8Array) return result;
  if (result instanceof ArrayBuffer) return new Uint8Array(result);
  if (typeof result === 'object') {
    const obj = result as { image?: unknown };
    if (typeof obj.image === 'string' && obj.image.length > 0) {
      return decodeBase64ToUint8Array(obj.image);
    }
    if (typeof ReadableStream !== 'undefined' && result instanceof ReadableStream) {
      const buf = await new Response(result).arrayBuffer();
      return new Uint8Array(buf);
    }
  }
  return null;
}

function normalizeRootZhName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/^小(?=[\u4e00-\u9fa5]{2,})/, '')
    .replace(/(幼崽|宝宝|小号|迷你)$/g, '')
    .trim();
}

export async function handleGenerateItems(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  let body: {
    themeName?: string;
    count?: number;
    existingNames?: string[];
    llmModel?: string;
    aiProvider?: 'free' | 'siliconflow';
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

  const aiProvider = body.aiProvider === 'siliconflow' ? 'siliconflow' : 'free';
  const apiKey = resolveApiKey(request, env);
  if (aiProvider === 'siliconflow' && !apiKey) {
    return jsonResponse(
      { error: '未配置硅基流动 API Key，请切换为「免费通道」或在家长专区填入密钥。' },
      401,
    );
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

严格要求：
1. 所有词条必须 100% 严格属于「${themeName}」主题，绝不可混入普通鸟类、水果、蔬菜或无关背景物品；
2. 禁止出现重复物种或“幼崽 / 宝宝 / 小号”变体（例如有了“三角龙”就不能再出“三角龙幼崽”）；
3. 每个词条的中文名、英文名、画面描述必须 100% 准确对应，严禁把中文名按字面误译（如“剑龙”是背上有菱形骨板的恐龙而不是拿剑的恐龙，“腕龙”是长脖子恐龙而不是手臂）；
4. zhImageDesc 用 18-35 个具体直白的中文字描写唯一主角真实外观；enImageDesc 用 10-25 个准确的英文单词描写同一个唯一主角（颜色、外形、标志特征），绝不要包含无关物体词（如 bird/tomato）；
5. zhPrompt 必须包含完整的 zhName，统一使用“哪一个是XXX呀？”或“找一找XXX在哪里？”句式，严禁使用“这是XXX吗？”这种是非问句。

严格按以下 JSON 结构返回：
{
  "themeEnTitle": "English Theme Title",
  "items": [
    {
      "zhName": "简短准确中文名（1-4字，如三角龙）",
      "enName": "Accurate English Name (1-2 words, e.g. Triceratops)",
      "zhPrompt": "哪一个是三角龙呀？",
      "enPrompt": "Where is the triceratops?",
      "zhPraise": "太棒啦！这就是三角龙！",
      "enPraise": "Yay! That is the triceratops!",
      "zhImageDesc": "头部有三个明显圆润的角和宽大颈盾，身体圆胖，浅蓝色皮肤，四条短腿",
      "enImageDesc": "a cute friendly light-blue baby triceratops dinosaur with three rounded horns and a wide neck frill"
    }
  ]
}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ];

  let content = '';
  let lastStatus = 502;
  let lastErr = '';

  const callSiliconFlowLlm = async (): Promise<boolean> => {
    if (!apiKey) return false;
    const upstream = await fetch(`${getBaseUrl(env)}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
        max_tokens: 3200,
        response_format: { type: 'json_object' },
      }),
    });
    if (!upstream.ok) {
      lastStatus = upstream.status;
      lastErr = mapUpstreamError(upstream.status, await upstream.text());
      return false;
    }
    const data = (await upstream.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    content = data.choices?.[0]?.message?.content || '';
    return Boolean(content.trim());
  };

  let parsed: { themeEnTitle?: string; items?: RawGeneratedItem[] } | null = null;

  if (aiProvider === 'siliconflow') {
    const ok = await callSiliconFlowLlm();
    if (!ok) {
      return jsonResponse({ error: lastErr || '硅基流动出题失败，请稍后重试。' }, lastStatus);
    }
    try {
      parsed = JSON.parse(extractJsonObject(content)) as NonNullable<typeof parsed>;
    } catch {
      return jsonResponse({ error: '大模型返回的题目格式解析失败，请再试一次。' }, 502);
    }
  } else {
    // 0. Fast-path curated preschool bank for all preset themes (instant, 0-cost, 100% accurate!)
    const curated = getCuratedThemePool(themeName);
    if (curated) {
      const existingLower = new Set(existingNames.map((n) => n.toLowerCase()));
      const existingRoots = new Set(existingNames.map(normalizeRootZhName).filter(Boolean));
      const available = curated.items.filter((item) => {
        const keyZh = item.zhName.toLowerCase();
        const keyEn = item.enName.toLowerCase();
        const rootZh = normalizeRootZhName(item.zhName);
        if (existingLower.has(keyZh) || existingLower.has(keyEn)) return false;
        if (rootZh && existingRoots.has(rootZh)) return false;
        return true;
      });
      if (available.length > 0) {
        const shuffled = [...available].sort(() => Math.random() - 0.5);
        parsed = {
          themeEnTitle: curated.themeEnTitle,
          items: shuffled.slice(0, count),
        };
      }
    }

    // 1. Try Cloudflare Workers AI (10,000 free Neurons/day, zero API key)
    if (!parsed && env.AI) {
      try {
        const cfResult = await env.AI.run(CF_LLM_MODEL, {
          messages,
          temperature: 0.4,
          max_tokens: 3200,
        });
        content = extractTextFromCfLlmResult(cfResult);
        if (content.trim()) {
          parsed = JSON.parse(extractJsonObject(content)) as NonNullable<typeof parsed>;
        }
      } catch (err) {
        lastErr = err instanceof Error ? err.message : 'Cloudflare Workers AI 调用失败';
      }
    }

    // 2. Fallback to Pollinations free keyless text API (model: openai-fast, NO response_format!)
    if (!parsed) {
      try {
        const pollRes = await fetch('https://text.pollinations.ai/openai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'openai-fast',
            messages,
          }),
        });
        if (pollRes.ok) {
          const pollData = (await pollRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          content = pollData.choices?.[0]?.message?.content || '';
          if (content.trim()) {
            parsed = JSON.parse(extractJsonObject(content)) as NonNullable<typeof parsed>;
          }
        } else if (pollRes.status === 402 || pollRes.status === 429) {
          lastErr =
            '免费出题通道正在冷却（约需等待 30-45 秒），请稍后再试；预设热门主题（恐龙/海洋动物/蔬菜/工程车/乐器/日常用品）可直接秒生成。';
        }
      } catch {
        // Keep lastErr
      }
    }

    // IMPORTANT: Never fall back to SiliconFlow in free mode to avoid 0-balance errors!
    if (!parsed) {
      return jsonResponse(
        {
          error:
            lastErr ||
            '免费出题通道暂时繁忙，请稍后再试；预设热门主题（恐龙/海洋动物/蔬菜/工程车/乐器/日常用品）可直接秒生成。',
        },
        502,
      );
    }
  }

  const existingSet = new Set(existingNames.map((n) => n.toLowerCase()));
  const existingRootSet = new Set(existingNames.map(normalizeRootZhName).filter(Boolean));
  const seenZhRoots = new Set<string>();
  const seenEn = new Set<string>();
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];

  const items = rawItems
    .map((item, idx) => {
      const zhName = String(item.zhName || '').trim();
      const enName = String(item.enName || zhName).trim();
      const zhDesc = String(item.zhImageDesc || item.imageSubject || `可爱的${zhName}`)
        .replace(/^[，,。\s]+|[，,。\s]+$/g, '')
        .trim();
      const enDesc = String(item.enImageDesc || item.imageSubject || `a cute friendly ${enName}`)
        .replace(/^[,.\s]+|[,.\s]+$/g, '')
        .trim();
      const palette = PASTEL_PALETTES[idx % PASTEL_PALETTES.length];

      const rawZhPrompt = String(item.zhPrompt || '').trim();
      const zhPrompt =
        rawZhPrompt && rawZhPrompt.includes(zhName) && !/吗[？?]$/.test(rawZhPrompt)
          ? rawZhPrompt
          : `哪一个是${zhName}呀？`;

      const rawZhPraise = String(item.zhPraise || '').trim();
      const zhPraise =
        rawZhPraise && rawZhPraise.includes(zhName)
          ? rawZhPraise
          : `太棒啦！这就是${zhName}！`;

      const rawEnPrompt = String(item.enPrompt || '').trim();
      const enLower = enName.toLowerCase();
      const enPrompt =
        rawEnPrompt && rawEnPrompt.toLowerCase().includes(enLower)
          ? rawEnPrompt
          : `Where is the ${enLower}?`;

      const rawEnPraise = String(item.enPraise || '').trim();
      const enPraise =
        rawEnPraise && rawEnPraise.toLowerCase().includes(enLower)
          ? rawEnPraise
          : `Yay! That is the ${enLower}!`;

      return {
        zhName,
        enName,
        zhPrompt,
        enPrompt,
        zhPraise,
        enPraise,
        imagePrompt: `${zhName}，${zhDesc}，${ZH_STYLE_SUFFIX}`,
        enImagePrompt: `${enDesc}, ${EN_FLUX_STYLE_SUFFIX}`,
        bgTint: palette.bgTint,
        borderTint: palette.borderTint,
      };
    })
    .filter((item) => {
      if (!item.zhName) return false;
      const keyZh = item.zhName.toLowerCase();
      const rootZh = normalizeRootZhName(item.zhName);
      const keyEn = item.enName.toLowerCase();
      if (existingSet.has(keyZh) || existingSet.has(keyEn)) return false;
      if (rootZh && existingRootSet.has(rootZh)) return false;
      if (rootZh && seenZhRoots.has(rootZh)) return false;
      if (keyEn && seenEn.has(keyEn)) return false;
      if (rootZh) seenZhRoots.add(rootZh);
      if (keyEn) seenEn.add(keyEn);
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
  let body: {
    prompt?: string;
    enPrompt?: string;
    negativePrompt?: string;
    imageModel?: string;
    aiProvider?: 'free' | 'siliconflow';
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: '请求格式不正确。' }, 400);
  }

  const prompt = (body.prompt || '').trim();
  const enPrompt = (body.enPrompt || '').trim();
  if (!prompt && !enPrompt) {
    return jsonResponse({ error: '缺少绘图提示词。' }, 400);
  }

  const aiProvider = body.aiProvider === 'siliconflow' ? 'siliconflow' : 'free';
  const apiKey = resolveApiKey(request, env);
  const fluxPrompt = enPrompt || prompt;

  const callSiliconFlowImage = async (): Promise<Response> => {
    if (!apiKey) {
      return jsonResponse({ error: '未配置硅基流动 API Key。' }, 401);
    }
    const model = (body.imageModel || DEFAULT_IMAGE_MODEL).trim() || DEFAULT_IMAGE_MODEL;
    const negativePrompt = (body.negativePrompt || DEFAULT_NEGATIVE_PROMPT).trim();

    const upstream = await fetch(`${getBaseUrl(env)}/images/generations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        prompt: prompt || fluxPrompt,
        negative_prompt: negativePrompt,
        image_size: '1024x1024',
        batch_size: 1,
        num_inference_steps: 25,
        guidance_scale: 7.5,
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
        'X-Image-Provider': 'siliconflow',
      },
    });
  };

  if (aiProvider === 'siliconflow') {
    return callSiliconFlowImage();
  }

  // 1. Cloudflare Workers AI: FLUX.1-schnell (10,000 free Neurons/day, zero API key)
  if (env.AI) {
    try {
      const cfResult = await env.AI.run(CF_IMAGE_MODEL, {
        prompt: fluxPrompt,
        steps: 4,
      });
      const bytes = await normalizeCfImageResult(cfResult);
      if (bytes && bytes.byteLength > 0) {
        return new Response(bytes as unknown as BodyInit, {
          status: 200,
          headers: {
            'Content-Type': 'image/jpeg',
            'Cache-Control': 'no-store',
            'X-Image-Provider': 'cloudflare-flux',
          },
        });
      }
    } catch {
      // Fall through to Pollinations free fallback
    }
  }

  // 2. Pollinations.ai free keyless FLUX fallback (works in local npm run dev too!)
  let sawRateLimit = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const seed = Math.floor(Math.random() * 1_000_000);
      const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        fluxPrompt,
      )}?model=flux&width=512&height=512&seed=${seed}&nologo=true`;
      const pollRes = await fetch(pollUrl);
      const ct = pollRes.headers.get('Content-Type') || '';
      if (pollRes.ok && ct.startsWith('image/')) {
        const imgBytes = await pollRes.arrayBuffer();
        if (imgBytes.byteLength > 0) {
          return new Response(imgBytes, {
            status: 200,
            headers: {
              'Content-Type': ct,
              'Cache-Control': 'no-store',
              'X-Image-Provider': 'pollinations-flux',
            },
          });
        }
      } else if (pollRes.status === 402 || pollRes.status === 429) {
        sawRateLimit = true;
        break;
      } else {
        const errBody = await pollRes.text().catch(() => '');
        if (errBody.includes('FREE_LIMIT') || errBody.includes('limit')) {
          sawRateLimit = true;
        }
      }
    } catch {
      // Retry once briefly
    }
  }

  // IMPORTANT: Never fall back to SiliconFlow in free mode to avoid 0-balance errors!
  return jsonResponse(
    {
      error: sawRateLimit
        ? '本地模式没有 Cloudflare FLUX 免费引擎，公共生图通道限速（约每 45 秒 1 张）。请直接打开你的 Cloudflare 线上网址生成（每天免费约 50 张且不限速），或稍等 45 秒后再试。'
        : '免费生图通道暂时繁忙或今日额度已达上限，请稍后再试，或使用下方「相册手动添加卡片」。',
    },
    sawRateLimit ? 429 : 502,
  );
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

// ---------- Cloud Catalog Sync (Cloudflare KV, optional) ----------

const KV_THEMES_KEY = 'catalog:themes';
const KV_ITEMS_KEY = 'catalog:items';
const KV_SETTINGS_KEY = 'catalog:settings';
const KV_DELETED_THEMES_KEY = 'catalog:deletedThemes';
const KV_DELETED_ITEMS_KEY = 'catalog:deletedItems';
const KV_IMG_PREFIX = 'img:';
const MAX_TOMBSTONES = 200;

export interface CloudSyncedSettings {
  language: 'zh' | 'en' | 'bilingual';
  cardCount: 2 | 3 | 4 | 'auto';
  eggInterval: number;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  hintAfterTwoMisses: boolean;
  hiddenThemeIds: string[];
  updatedAt: number;
}

export function applyCorsHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, X-SiliconFlow-Key');
  headers.set('Access-Control-Max-Age', '86400');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function handleSettingsGet(env: SiliconFlowEnv): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({ enabled: false, settings: null });
  }
  try {
    const val = (await env.CATALOG_KV.get(KV_SETTINGS_KEY, { type: 'json' })) as CloudSyncedSettings | null;
    return jsonResponse({ enabled: true, settings: val ?? null });
  } catch {
    return jsonResponse({ enabled: true, settings: null });
  }
}

export async function handleSettingsPost(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({ ok: false, enabled: false });
  }
  let body: Partial<CloudSyncedSettings>;
  try {
    body = (await request.json()) as Partial<CloudSyncedSettings>;
  } catch {
    return jsonResponse({ error: '请求格式不正确' }, 400);
  }
  const clean: CloudSyncedSettings = {
    language:
      body.language === 'zh' || body.language === 'en' || body.language === 'bilingual'
        ? body.language
        : 'zh',
    cardCount:
      body.cardCount === 2 || body.cardCount === 3 || body.cardCount === 4 || body.cardCount === 'auto'
        ? body.cardCount
        : 2,
    eggInterval:
      typeof body.eggInterval === 'number' && body.eggInterval >= 2 && body.eggInterval <= 12
        ? Math.round(body.eggInterval)
        : 3,
    soundEnabled: typeof body.soundEnabled === 'boolean' ? body.soundEnabled : true,
    voiceEnabled: typeof body.voiceEnabled === 'boolean' ? body.voiceEnabled : true,
    hintAfterTwoMisses:
      typeof body.hintAfterTwoMisses === 'boolean' ? body.hintAfterTwoMisses : true,
    hiddenThemeIds: Array.isArray(body.hiddenThemeIds)
      ? body.hiddenThemeIds.filter((id): id is string => typeof id === 'string')
      : [],
    updatedAt: Date.now(),
  };
  await env.CATALOG_KV.put(KV_SETTINGS_KEY, JSON.stringify(clean));
  return jsonResponse({ ok: true, settings: clean });
}

async function addTombstones(kv: CloudflareKvBinding, key: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const existing = await readKvArray<string>(kv, key);
  const merged = [...existing.filter((x) => !ids.includes(x)), ...ids];
  await kv.put(key, JSON.stringify(merged.slice(-MAX_TOMBSTONES)));
}

async function removeTombstone(kv: CloudflareKvBinding, key: string, id: string): Promise<void> {
  const existing = await readKvArray<string>(kv, key);
  if (!existing.includes(id)) return;
  await kv.put(key, JSON.stringify(existing.filter((x) => x !== id)));
}

interface CloudThemeMeta {
  id: string;
  zhTitle: string;
  enTitle: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  createdAt: number;
}

interface CloudItemMeta {
  id: string;
  theme: string;
  zhName: string;
  enName: string;
  zhPrompt: string;
  enPrompt: string;
  zhPraise: string;
  enPraise: string;
  imagePrompt: string;
  enImagePrompt?: string;
  bgTint: string;
  borderTint: string;
  createdAt: number;
}

async function readKvArray<T>(kv: CloudflareKvBinding, key: string): Promise<T[]> {
  try {
    const val = await kv.get(key, { type: 'json' });
    return Array.isArray(val) ? (val as T[]) : [];
  } catch {
    return [];
  }
}

export async function handleCatalogGet(env: SiliconFlowEnv): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({
      enabled: false,
      themes: [],
      items: [],
      deletedThemeIds: [],
      deletedItemIds: [],
    });
  }
  const [themes, items, deletedThemeIds, deletedItemIds] = await Promise.all([
    readKvArray<CloudThemeMeta>(env.CATALOG_KV, KV_THEMES_KEY),
    readKvArray<CloudItemMeta>(env.CATALOG_KV, KV_ITEMS_KEY),
    readKvArray<string>(env.CATALOG_KV, KV_DELETED_THEMES_KEY),
    readKvArray<string>(env.CATALOG_KV, KV_DELETED_ITEMS_KEY),
  ]);
  return jsonResponse({
    enabled: true,
    themes,
    items: items.map((item) => ({
      ...item,
      imageUrl: `./api/catalog/image?id=${encodeURIComponent(item.id)}`,
    })),
    deletedThemeIds,
    deletedItemIds,
  });
}

export async function handleCatalogImageGet(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({ error: '未开启云端同步存储' }, 404);
  }
  const id = new URL(request.url).searchParams.get('id')?.trim();
  if (!id) return jsonResponse({ error: '缺少 id' }, 400);

  const raw = await env.CATALOG_KV.get(`${KV_IMG_PREFIX}${id}`, { type: 'text' });
  if (typeof raw !== 'string' || !raw) {
    return jsonResponse({ error: '图片不存在' }, 404);
  }
  const bytes = decodeBase64ToUint8Array(raw);
  return new Response(bytes as unknown as BodyInit, {
    status: 200,
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

export async function handleCatalogThemePost(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({ ok: false, enabled: false });
  }
  let body: CloudThemeMeta;
  try {
    body = (await request.json()) as CloudThemeMeta;
  } catch {
    return jsonResponse({ error: '请求格式不正确' }, 400);
  }
  if (!body.id || !body.zhTitle) {
    return jsonResponse({ error: '缺少主题信息' }, 400);
  }
  const themes = await readKvArray<CloudThemeMeta>(env.CATALOG_KV, KV_THEMES_KEY);
  const idx = themes.findIndex((t) => t.id === body.id);
  const record: CloudThemeMeta = {
    id: body.id,
    zhTitle: body.zhTitle,
    enTitle: body.enTitle || body.zhTitle,
    cardBg: body.cardBg,
    cardBorder: body.cardBorder,
    accent: body.accent,
    createdAt: body.createdAt || Date.now(),
  };
  if (idx >= 0) themes[idx] = record;
  else themes.push(record);
  await Promise.all([
    env.CATALOG_KV.put(KV_THEMES_KEY, JSON.stringify(themes)),
    removeTombstone(env.CATALOG_KV, KV_DELETED_THEMES_KEY, body.id),
  ]);
  return jsonResponse({ ok: true });
}

export async function handleCatalogThemeDelete(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({ ok: false, enabled: false });
  }
  const id = new URL(request.url).searchParams.get('id')?.trim();
  if (!id) return jsonResponse({ error: '缺少 id' }, 400);

  const [themes, items] = await Promise.all([
    readKvArray<CloudThemeMeta>(env.CATALOG_KV, KV_THEMES_KEY),
    readKvArray<CloudItemMeta>(env.CATALOG_KV, KV_ITEMS_KEY),
  ]);
  const nextThemes = themes.filter((t) => t.id !== id);
  const removedItems = items.filter((i) => i.theme === id);
  const nextItems = items.filter((i) => i.theme !== id);

  await Promise.all([
    env.CATALOG_KV.put(KV_THEMES_KEY, JSON.stringify(nextThemes)),
    env.CATALOG_KV.put(KV_ITEMS_KEY, JSON.stringify(nextItems)),
    addTombstones(env.CATALOG_KV, KV_DELETED_THEMES_KEY, [id]),
    addTombstones(env.CATALOG_KV, KV_DELETED_ITEMS_KEY, removedItems.map((i) => i.id)),
    ...removedItems.map((i) => env.CATALOG_KV!.delete(`${KV_IMG_PREFIX}${i.id}`)),
  ]);
  return jsonResponse({ ok: true });
}

export async function handleCatalogItemPost(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({ ok: false, enabled: false });
  }
  let body: CloudItemMeta & { imageBase64?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: '请求格式不正确' }, 400);
  }
  if (!body.id || !body.zhName || !body.theme) {
    return jsonResponse({ error: '缺少卡片信息' }, 400);
  }

  const items = await readKvArray<CloudItemMeta>(env.CATALOG_KV, KV_ITEMS_KEY);
  const meta: CloudItemMeta = {
    id: body.id,
    theme: body.theme,
    zhName: body.zhName,
    enName: body.enName || body.zhName,
    zhPrompt: body.zhPrompt,
    enPrompt: body.enPrompt,
    zhPraise: body.zhPraise,
    enPraise: body.enPraise,
    imagePrompt: body.imagePrompt,
    enImagePrompt: body.enImagePrompt,
    bgTint: body.bgTint,
    borderTint: body.borderTint,
    createdAt: body.createdAt || Date.now(),
  };
  const idx = items.findIndex((i) => i.id === body.id);
  if (idx >= 0) items[idx] = meta;
  else items.push(meta);

  const ops: Promise<void>[] = [
    env.CATALOG_KV.put(KV_ITEMS_KEY, JSON.stringify(items)),
    removeTombstone(env.CATALOG_KV, KV_DELETED_ITEMS_KEY, body.id),
  ];
  if (body.imageBase64) {
    const cleanB64 = body.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    ops.push(env.CATALOG_KV.put(`${KV_IMG_PREFIX}${body.id}`, cleanB64));
  }
  await Promise.all(ops);
  return jsonResponse({ ok: true });
}

export async function handleCatalogItemDelete(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response> {
  if (!env.CATALOG_KV) {
    return jsonResponse({ ok: false, enabled: false });
  }
  const id = new URL(request.url).searchParams.get('id')?.trim();
  if (!id) return jsonResponse({ error: '缺少 id' }, 400);

  const items = await readKvArray<CloudItemMeta>(env.CATALOG_KV, KV_ITEMS_KEY);
  const nextItems = items.filter((i) => i.id !== id);
  await Promise.all([
    env.CATALOG_KV.put(KV_ITEMS_KEY, JSON.stringify(nextItems)),
    addTombstones(env.CATALOG_KV, KV_DELETED_ITEMS_KEY, [id]),
    env.CATALOG_KV.delete(`${KV_IMG_PREFIX}${id}`),
  ]);
  return jsonResponse({ ok: true });
}

export async function routeSiliconFlowApi(
  request: Request,
  env: SiliconFlowEnv,
): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');

  if (path.startsWith('/api/') && request.method === 'OPTIONS') {
    return applyCorsHeaders(new Response(null, { status: 204 }));
  }

  let res: Response | null = null;
  if (path === '/api/health' && request.method === 'GET') {
    res = handleHealth(env);
  } else if (path === '/api/test-connection' && request.method === 'POST') {
    res = await handleTestConnection(request, env);
  } else if (path === '/api/generate-items' && request.method === 'POST') {
    res = await handleGenerateItems(request, env);
  } else if (path === '/api/generate-image' && request.method === 'POST') {
    res = await handleGenerateImage(request, env);
  } else if (path === '/api/voice/clone' && request.method === 'POST') {
    res = await handleVoiceClone(request, env);
  } else if (path === '/api/voice/delete' && request.method === 'POST') {
    res = await handleVoiceDelete(request, env);
  } else if (path === '/api/voice/speak' && request.method === 'POST') {
    res = await handleVoiceSpeak(request, env);
  } else if (path === '/api/catalog' && request.method === 'GET') {
    res = await handleCatalogGet(env);
  } else if (path === '/api/catalog/image' && request.method === 'GET') {
    res = await handleCatalogImageGet(request, env);
  } else if (path === '/api/catalog/theme' && request.method === 'POST') {
    res = await handleCatalogThemePost(request, env);
  } else if (path === '/api/catalog/theme' && request.method === 'DELETE') {
    res = await handleCatalogThemeDelete(request, env);
  } else if (path === '/api/catalog/item' && request.method === 'POST') {
    res = await handleCatalogItemPost(request, env);
  } else if (path === '/api/catalog/item' && request.method === 'DELETE') {
    res = await handleCatalogItemDelete(request, env);
  } else if (path === '/api/settings' && request.method === 'GET') {
    res = await handleSettingsGet(env);
  } else if (path === '/api/settings' && request.method === 'POST') {
    res = await handleSettingsPost(request, env);
  }

  return res ? applyCorsHeaders(res) : null;
}

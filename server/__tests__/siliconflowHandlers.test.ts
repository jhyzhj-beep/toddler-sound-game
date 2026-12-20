import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_NEGATIVE_PROMPT,
  handleCatalogGet,
  handleCatalogImageGet,
  handleCatalogItemDelete,
  handleCatalogItemPost,
  handleCatalogThemeDelete,
  handleCatalogThemePost,
  handleGenerateImage,
  handleGenerateItems,
  handleHealth,
  handleSettingsPost,
  handleTestConnection,
  handleVoiceClone,
  handleVoiceSpeak,
  mapUpstreamError,
  routeSiliconFlowApi,
  VOICE_MODEL,
  ZH_STYLE_SUFFIX,
} from '../siliconflowHandlers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('siliconflowHandlers', () => {
  it('handleHealth reports whether server key and Cloudflare AI are configured', async () => {
    const resEmpty = await handleHealth({}).json();
    expect(resEmpty).toMatchObject({ ok: true, serverKeyConfigured: false, cfAiAvailable: false });

    const resSet = await handleHealth({
      SILICONFLOW_API_KEY: 'sk-test',
      AI: { run: vi.fn() },
      CATALOG_KV: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
    }).json();
    expect(resSet).toMatchObject({
      ok: true,
      serverKeyConfigured: true,
      cfAiAvailable: true,
      cloudSyncAvailable: true,
    });
  });

  it('catalog KV sync supports round-trip theme/item/image create, read, and delete', async () => {
    const store = new Map<string, string>();
    const kv = {
      get: vi.fn(async (key: string, opts?: { type?: 'text' | 'json' | 'arrayBuffer' }) => {
        const val = store.get(key);
        if (val === undefined) return null;
        return opts?.type === 'json' ? JSON.parse(val) : val;
      }),
      put: vi.fn(async (key: string, value: string | ArrayBuffer | ArrayBufferView) => {
        store.set(key, String(value));
      }),
      delete: vi.fn(async (key: string) => {
        store.delete(key);
      }),
    };
    const env = { CATALOG_KV: kv };

    // Disabled when unbound
    const disabled = (await (await handleCatalogGet({})).json()) as { enabled: boolean };
    expect(disabled.enabled).toBe(false);

    // Add theme
    const tRes = await handleCatalogThemePost(
      new Request('http://localhost/api/catalog/theme', {
        method: 'POST',
        body: JSON.stringify({
          id: 'custom-sea',
          zhTitle: '海洋动物',
          enTitle: 'Ocean Animals',
          cardBg: 'bg-[#E6FAF5]',
          cardBorder: 'border-[#7CD4BE]',
          accent: 'text-[#0D9488]',
          createdAt: 1,
        }),
      }),
      env,
    );
    expect(tRes.status).toBe(200);

    // Add item with base64 jpeg
    const imgBytes = new Uint8Array([255, 216, 255, 224]);
    const b64 = btoa(String.fromCharCode(...imgBytes));
    const iRes = await handleCatalogItemPost(
      new Request('http://localhost/api/catalog/item', {
        method: 'POST',
        body: JSON.stringify({
          id: 'ai-whale',
          theme: 'custom-sea',
          zhName: '鲸鱼',
          enName: 'Whale',
          zhPrompt: '哪一个是鲸鱼呀？',
          enPrompt: 'Where is the whale?',
          zhPraise: '太棒啦！',
          enPraise: 'Yay!',
          imagePrompt: '鲸鱼',
          bgTint: '#fff',
          borderTint: '#ccc',
          createdAt: 2,
          imageBase64: `data:image/jpeg;base64,${b64}`,
        }),
      }),
      env,
    );
    expect(iRes.status).toBe(200);

    // Read catalog
    const cat = (await (await handleCatalogGet(env)).json()) as {
      enabled: boolean;
      themes: Array<{ id: string }>;
      items: Array<{ id: string; imageUrl: string }>;
    };
    expect(cat.enabled).toBe(true);
    expect(cat.themes[0].id).toBe('custom-sea');
    expect(cat.items[0].imageUrl).toBe('./api/catalog/image?id=ai-whale');

    // Fetch image
    const imgRes = await handleCatalogImageGet(
      new Request('http://localhost/api/catalog/image?id=ai-whale'),
      env,
    );
    expect(imgRes.status).toBe(200);
    expect(new Uint8Array(await imgRes.arrayBuffer())).toEqual(imgBytes);

    // Delete item and theme
    await handleCatalogItemDelete(
      new Request('http://localhost/api/catalog/item?id=ai-whale', { method: 'DELETE' }),
      env,
    );
    expect(store.has('img:ai-whale')).toBe(false);
    await handleCatalogThemeDelete(
      new Request('http://localhost/api/catalog/theme?id=custom-sea', { method: 'DELETE' }),
      env,
    );
    const after = (await (await handleCatalogGet(env)).json()) as {
      themes: unknown[];
      items: unknown[];
      deletedThemeIds: string[];
      deletedItemIds: string[];
    };
    expect(after.themes).toHaveLength(0);
    expect(after.items).toHaveLength(0);
    expect(after.deletedThemeIds).toContain('custom-sea');
    expect(after.deletedItemIds).toContain('ai-whale');

    // Re-adding theme clears tombstone
    await handleCatalogThemePost(
      new Request('http://localhost/api/catalog/theme', {
        method: 'POST',
        body: JSON.stringify({
          id: 'custom-sea',
          zhTitle: '海洋动物',
          enTitle: 'Ocean Animals',
          cardBg: 'bg-[#E6FAF5]',
          cardBorder: 'border-[#7CD4BE]',
          accent: 'text-[#0D9488]',
          createdAt: 3,
        }),
      }),
      env,
    );
    const readded = (await (await handleCatalogGet(env)).json()) as {
      themes: Array<{ id: string }>;
      deletedThemeIds: string[];
    };
    expect(readded.themes[0].id).toBe('custom-sea');
    expect(readded.deletedThemeIds).not.toContain('custom-sea');
  });

  it('supports CORS preflight and KV settings sync without leaking private fields', async () => {
    const store = new Map<string, string>();
    const kv = {
      get: vi.fn(async (key: string, opts?: { type?: 'text' | 'json' | 'arrayBuffer' }) => {
        const val = store.get(key);
        if (val === undefined) return null;
        return opts?.type === 'json' ? JSON.parse(val) : val;
      }),
      put: vi.fn(async (key: string, value: string | ArrayBuffer | ArrayBufferView) => {
        store.set(key, String(value));
      }),
      delete: vi.fn(async (key: string) => {
        store.delete(key);
      }),
    };
    const env = { CATALOG_KV: kv };

    // OPTIONS preflight
    const optRes = await routeSiliconFlowApi(
      new Request('http://localhost/api/settings', { method: 'OPTIONS' }),
      env,
    );
    expect(optRes?.status).toBe(204);
    expect(optRes?.headers.get('Access-Control-Allow-Origin')).toBe('*');

    // Save settings (include private field to confirm it gets stripped)
    const postRes = await handleSettingsPost(
      new Request('http://localhost/api/settings', {
        method: 'POST',
        body: JSON.stringify({
          language: 'bilingual',
          cardCount: 3,
          eggInterval: 5,
          soundEnabled: true,
          voiceEnabled: true,
          hintAfterTwoMisses: false,
          hiddenThemeIds: ['fruits'],
          siliconFlowApiKey: 'pk-should-never-be-stored',
        }),
      }),
      env,
    );
    expect(postRes.status).toBe(200);

    const getRes = await routeSiliconFlowApi(
      new Request('http://localhost/api/settings', { method: 'GET' }),
      env,
    );
    expect(getRes?.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const data = (await getRes?.json()) as { enabled: boolean; settings: Record<string, unknown> };
    expect(data.enabled).toBe(true);
    expect(data.settings.language).toBe('bilingual');
    expect(data.settings.cardCount).toBe(3);
    expect(data.settings.eggInterval).toBe(5);
    expect(data.settings.hiddenThemeIds).toEqual(['fruits']);
    expect(data.settings.siliconFlowApiKey).toBeUndefined();
  });

  it('handleGenerateItems serves 12 accurate curated preset items instantly with zero network calls', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const req = new Request('http://localhost/api/generate-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeName: '海洋动物', count: 12, aiProvider: 'free' }),
    });

    const res = await handleGenerateItems(req, { SILICONFLOW_API_KEY: 'pk-zero-balance' });
    expect(res.status).toBe(200);
    expect(fetchSpy).not.toHaveBeenCalled();
    const data = (await res.json()) as {
      themeEnTitle: string;
      items: Array<{ zhName: string; enImagePrompt: string }>;
    };
    expect(data.themeEnTitle).toBe('Ocean Animals');
    expect(data.items).toHaveLength(12);
    expect(data.items[0].enImagePrompt).toContain('cute children picture book');
  });

  it('handleGenerateItems uses Cloudflare Workers AI for custom themes in free mode', async () => {
    const mockAiRun = vi.fn().mockResolvedValue({
      response: JSON.stringify({
        themeEnTitle: 'Space Ships',
        items: [
          {
            zhName: '太空舱',
            enName: 'Capsule',
            zhPrompt: '哪一个是太空舱呀？',
            enPrompt: 'Where is the capsule?',
            zhPraise: '太棒啦！这就是太空舱！',
            enPraise: 'Yay! That is the capsule!',
            zhImageDesc: '圆润白色太空舱和圆形舷窗',
            enImageDesc: 'a cute white round space capsule with a circular window',
          },
        ],
      }),
    });

    const req = new Request('http://localhost/api/generate-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeName: '太空飞船', count: 2, aiProvider: 'free' }),
    });

    const res = await handleGenerateItems(req, { AI: { run: mockAiRun } });
    expect(res.status).toBe(200);
    expect(mockAiRun).toHaveBeenCalledTimes(1);
    const data = (await res.json()) as {
      items: Array<{ zhName: string; imagePrompt: string; enImagePrompt: string }>;
    };
    expect(data.items[0].zhName).toBe('太空舱');
    expect(data.items[0].imagePrompt).toContain('太空舱');
    expect(data.items[0].enImagePrompt).toContain('capsule');
  });

  it('handleGenerateItems in free mode calls Pollinations openai-fast without response_format and never calls SiliconFlow', async () => {
    let capturedUrl = '';
    let capturedBody: Record<string, unknown> | undefined;
    const mockFetch = vi.fn().mockImplementation(async (url, init: RequestInit) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ error: 'rate limit' }), { status: 429 });
    });
    vi.stubGlobal('fetch', mockFetch);

    const req = new Request('http://localhost/api/generate-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeName: '神秘星球', count: 2, aiProvider: 'free' }),
    });

    const res = await handleGenerateItems(req, { SILICONFLOW_API_KEY: 'pk-zero-balance' });
    expect(res.status).toBe(502);
    expect(capturedUrl).toBe('https://text.pollinations.ai/openai');
    expect(capturedBody?.model).toBe('openai-fast');
    expect(capturedBody?.response_format).toBeUndefined();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const data = (await res.json()) as { error: string };
    expect(data.error).not.toContain('硅基流动');
  });

  it('handleGenerateImage returns clear 45s rate-limit error when Pollinations returns 402', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: { code: 'FREE_LIMIT' } }), { status: 402 }),
      ),
    );
    const req = new Request('http://localhost/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enPrompt: 'a cute whale', aiProvider: 'free' }),
    });
    const res = await handleGenerateImage(req, {});
    expect(res.status).toBe(429);
    const data = (await res.json()) as { error: string };
    expect(data.error).toContain('45 秒');
    expect(data.error).toContain('Cloudflare');
  });

  it('handleGenerateImage in free mode never falls back to SiliconFlow', async () => {
    const mockFetch = vi.fn().mockResolvedValue(new Response('busy', { status: 503 }));
    vi.stubGlobal('fetch', mockFetch);

    const req = new Request('http://localhost/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enPrompt: 'a cute whale', aiProvider: 'free' }),
    });
    const res = await handleGenerateImage(req, { SILICONFLOW_API_KEY: 'pk-zero-balance' });
    expect(res.status).toBe(502);
    for (const call of mockFetch.mock.calls) {
      expect(String(call[0])).not.toContain('siliconflow');
    }
    const data = (await res.json()) as { error: string };
    expect(data.error).not.toContain('硅基流动');
  });

  it('handleGenerateImage uses Cloudflare FLUX in free mode and falls back to Pollinations', async () => {
    const fakeJpg = new Uint8Array([255, 216, 255, 224]);
    const b64 = btoa(String.fromCharCode(...fakeJpg));
    const mockAiRun = vi.fn().mockResolvedValue({ image: b64 });

    const reqCf = new Request('http://localhost/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enPrompt: 'a cute baby triceratops', aiProvider: 'free' }),
    });
    const resCf = await handleGenerateImage(reqCf, { AI: { run: mockAiRun } });
    expect(resCf.status).toBe(200);
    expect(resCf.headers.get('X-Image-Provider')).toBe('cloudflare-flux');
    expect(new Uint8Array(await resCf.arrayBuffer())).toEqual(fakeJpg);

    // Fallback to Pollinations when env.AI throws
    const pollImg = new Uint8Array([10, 20, 30]);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(pollImg, { status: 200, headers: { 'Content-Type': 'image/jpeg' } }),
      ),
    );
    const reqPoll = new Request('http://localhost/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enPrompt: 'a cute baby stegosaurus', aiProvider: 'free' }),
    });
    const resPoll = await handleGenerateImage(reqPoll, {
      AI: { run: vi.fn().mockRejectedValue(new Error('quota exceeded')) },
    });
    expect(resPoll.status).toBe(200);
    expect(resPoll.headers.get('X-Image-Provider')).toBe('pollinations-flux');
    expect(new Uint8Array(await resPoll.arrayBuffer())).toEqual(pollImg);
  });

  it('handleTestConnection reports keySource and upstream result accurately', async () => {
    const noneReq = new Request('http://localhost/api/test-connection', { method: 'POST' });
    const noneRes = await handleTestConnection(noneReq, {});
    expect(noneRes.status).toBe(401);
    expect(await noneRes.json()).toMatchObject({ ok: false, keySource: 'none' });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    const serverReq = new Request('http://localhost/api/test-connection', { method: 'POST' });
    const serverRes = await handleTestConnection(serverReq, { SILICONFLOW_API_KEY: 'pk-server' });
    expect(serverRes.status).toBe(200);
    expect(await serverRes.json()).toEqual({ ok: true, keySource: 'server' });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'Token is invalid.' }), { status: 401 }),
      ),
    );
    const headerReq = new Request('http://localhost/api/test-connection', {
      method: 'POST',
      headers: { 'X-SiliconFlow-Key': 'sk-stale' },
    });
    const headerRes = await handleTestConnection(headerReq, { SILICONFLOW_API_KEY: 'pk-server' });
    expect(headerRes.status).toBe(401);
    const headerData = (await headerRes.json()) as { ok: boolean; keySource: string; error: string };
    expect(headerData.ok).toBe(false);
    expect(headerData.keySource).toBe('header');
    expect(headerData.error).toContain('Token is invalid.');
    expect(headerData.error).toContain('清空');
  });

  it('mapUpstreamError translates 401/403/402/429 to friendly Chinese messages', () => {
    expect(mapUpstreamError(401, 'Invalid token')).toContain('API Key');
    expect(mapUpstreamError(403, '需要实名认证')).toContain('实名认证');
    expect(mapUpstreamError(402, 'insufficient balance')).toContain('余额不足');
    expect(mapUpstreamError(429, 'rate limit')).toContain('请求太快');
  });

  it('handleGenerateItems filters duplicate/variant names, normalizes prompts, and uses Chinese-first imagePrompt', async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  themeEnTitle: 'Dinosaurs',
                  items: [
                    {
                      zhName: '霸王龙',
                      enName: 'T-Rex',
                      zhPrompt: '这是霸王龙吗？',
                      zhImageDesc: '大大的头和短短的前肢，绿色皮肤',
                    },
                    { zhName: '小马', enName: 'Horse', zhImageDesc: '棕色小马' },
                    {
                      zhName: '三角龙',
                      enName: 'Triceratops',
                      zhPrompt: '猜猜是谁呀？',
                      zhImageDesc: '三个圆角和宽大颈盾，浅蓝色身体',
                    },
                    {
                      zhName: '三角龙幼崽',
                      enName: 'Baby Triceratops',
                      zhImageDesc: '小三角龙',
                    },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);

    const req = new Request('http://localhost/api/generate-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeName: '恐龙', count: 4, existingNames: ['小马'], aiProvider: 'siliconflow' }),
    });

    const res = await handleGenerateItems(req, { SILICONFLOW_API_KEY: 'sk-demo' });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      themeEnTitle: string;
      items: Array<{ zhName: string; zhPrompt: string; imagePrompt: string }>;
    };
    expect(data.themeEnTitle).toBe('Dinosaurs');
    expect(data.items.map((i) => i.zhName)).toEqual(['霸王龙', '三角龙']);
    expect(data.items[0].zhPrompt).toBe('哪一个是霸王龙呀？');
    expect(data.items[1].zhPrompt).toBe('哪一个是三角龙呀？');
    expect(data.items[0].imagePrompt).toBe(`霸王龙，大大的头和短短的前肢，绿色皮肤，${ZH_STYLE_SUFFIX}`);
  });

  it('handleGenerateItems allows up to 12 items in one batch', async () => {
    const generated = Array.from({ length: 12 }, (_, idx) => ({
      zhName: `恐龙${idx + 1}`,
      enName: `Dino${idx + 1}`,
      imageSubject: `cute baby dinosaur ${idx + 1}`,
    }));
    let sentBody: Record<string, unknown> | undefined;
    const mockFetch = vi.fn().mockImplementation(async (_url, init: RequestInit) => {
      sentBody = JSON.parse(String(init.body)) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ themeEnTitle: 'Dinosaurs', items: generated }) } }],
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', mockFetch);

    const req = new Request('http://localhost/api/generate-items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ themeName: '恐龙世界', count: 12, aiProvider: 'siliconflow' }),
    });
    const res = await handleGenerateItems(req, { SILICONFLOW_API_KEY: 'pk-demo' });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { items: unknown[] };
    expect(data.items).toHaveLength(12);
    expect(sentBody?.max_tokens).toBe(3200);
  });

  it('handleGenerateImage relays image binary and passes negative_prompt and guidance_scale', async () => {
    const fakeImg = new Uint8Array([1, 2, 3, 4]);
    let capturedBody: Record<string, unknown> | undefined;
    const mockFetch = vi
      .fn()
      .mockImplementationOnce(async (_url, init: RequestInit) => {
        capturedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return new Response(JSON.stringify({ images: [{ url: 'https://temp.example/a.jpg' }] }), {
          status: 200,
        });
      })
      .mockResolvedValueOnce(
        new Response(fakeImg, { status: 200, headers: { 'Content-Type': 'image/jpeg' } }),
      );
    vi.stubGlobal('fetch', mockFetch);

    const req = new Request('http://localhost/api/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-SiliconFlow-Key': 'sk-header' },
      body: JSON.stringify({ prompt: '三角龙，三个圆角，儿童绘本', aiProvider: 'siliconflow' }),
    });

    const res = await handleGenerateImage(req, {});
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/jpeg');
    expect(capturedBody?.negative_prompt).toBe(DEFAULT_NEGATIVE_PROMPT);
    expect(capturedBody?.guidance_scale).toBe(7.5);
    expect(capturedBody?.num_inference_steps).toBe(25);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(fakeImg);
  });

  it('handleVoiceClone sends CosyVoice2 model, audio data URI, and required text', async () => {
    let capturedBody: Record<string, unknown> | undefined;
    const mockFetch = vi.fn().mockImplementation(async (_url, init: RequestInit) => {
      capturedBody = JSON.parse(String(init.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({ uri: 'speech:parent:abc:xyz' }), { status: 200 });
    });
    vi.stubGlobal('fetch', mockFetch);

    const req = new Request('http://localhost/api/voice/clone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioDataUri: 'data:audio/wav;base64,AAAA',
        text: '宝贝你好呀',
        customName: '妈妈的声音!',
      }),
    });

    const res = await handleVoiceClone(req, { SILICONFLOW_API_KEY: 'sk-demo' });
    expect(res.status).toBe(200);
    const data = (await res.json()) as { uri: string };
    expect(data.uri).toBe('speech:parent:abc:xyz');
    expect(capturedBody?.model).toBe(VOICE_MODEL);
    expect(capturedBody?.text).toBe('宝贝你好呀');
    expect(capturedBody?.audio).toBe('data:audio/wav;base64,AAAA');
  });

  it('handleVoiceSpeak returns audio/mpeg bytes', async () => {
    const fakeMp3 = new Uint8Array([73, 68, 51]);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(fakeMp3, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }),
      ),
    );

    const req = new Request('http://localhost/api/voice/speak', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '哪一个是小马呀？', voiceUri: 'speech:parent:abc:xyz' }),
    });

    const res = await handleVoiceSpeak(req, { SILICONFLOW_API_KEY: 'sk-demo' });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('audio/mpeg');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(fakeMp3);
  });
});

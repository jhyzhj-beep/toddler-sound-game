import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_NEGATIVE_PROMPT,
  handleGenerateImage,
  handleGenerateItems,
  handleHealth,
  handleTestConnection,
  handleVoiceClone,
  handleVoiceSpeak,
  mapUpstreamError,
  VOICE_MODEL,
  ZH_STYLE_SUFFIX,
} from '../siliconflowHandlers';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('siliconflowHandlers', () => {
  it('handleHealth reports whether server key is configured', async () => {
    const resEmpty = await handleHealth({}).json();
    expect(resEmpty).toMatchObject({ ok: true, serverKeyConfigured: false });

    const resSet = await handleHealth({ SILICONFLOW_API_KEY: 'sk-test' }).json();
    expect(resSet).toMatchObject({ ok: true, serverKeyConfigured: true });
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
      body: JSON.stringify({ themeName: '恐龙', count: 4, existingNames: ['小马'] }),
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
      body: JSON.stringify({ themeName: '恐龙世界', count: 12 }),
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
      body: JSON.stringify({ prompt: '三角龙，三个圆角，儿童绘本' }),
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

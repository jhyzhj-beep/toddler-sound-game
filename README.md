# 宝宝听音识图启蒙小游戏（v2 · AI 图库工坊 + 爸妈音色克隆）

专为 **2 岁宝宝**设计的手机触屏「听音选图」启蒙小游戏。支持通过 **Cloudflare Pages 免费 Serverless 代理 + 硅基流动 SiliconFlow** 实现**按主题无限随机生成卡通图库与问题**，以及**10 秒复刻爸妈音色自动播报所有新旧问题**，且所有生成的图片和语音自动永久缓存在本机浏览器 IndexedDB（二次播放零费用、离线秒开）。

## ✨ 核心亮点

1. **开箱即用 12 张 AI 统一画风绘本插画 + 1 张星星奖杯**：动物 / 水果 / 交通工具各 4 张（单张仅 12–26 KB，手机秒开）。
2. **AI 图库工坊（家长专区 → AI 图库）**：
   - 可随时给现有主题「扩充新卡片」，或自创任意新主题（内置恐龙世界、海洋动物、蔬菜宝宝、工程车、乐器家族、日常用品快捷标签）。
   - 自动避开已有词条，使用 `Qwen/Qwen2.5-7B-Instruct` 构思适龄问题、`Kwai-Kolors/Kolors` 绘制统一绘本插画，支持单独重绘或删除。
3. **专属音色克隆（家长专区 → 我的音色）**：
   - 录一段 8～12 秒清晰人声（或上传已有录音文件），前端自动转码为标准 16kHz 单声道 WAV 并通过 `FunAudioLLM/CosyVoice2-0.5B` 复刻音色。
   - **三层智能发声优先级**：`手动单条录音` → `你的克隆音色（自动永久缓存 MP3）` → `浏览器内置双语 TTS`。
   - 支持**一键预生成全库提问语音**，也支持折叠式手动单条录制覆盖。
4. **双模式宝宝照片彩蛋**：手机本机相册上传（自动压缩存 IndexedDB，隐私不离机）+ `public/easter-eggs/` 预置打包部署。
5. **防误触家长专区**：右上角「家长」按钮需**长按 2 秒**（带圆形进度环）解锁。

---

## 🔑 开启 AI 图库与声音克隆（硅基流动 SiliconFlow）

1. 前往 [cloud.siliconflow.cn](https://cloud.siliconflow.cn/) 注册并创建一个 **API Key**。
2. **重要提示**：根据硅基流动官方要求，使用自定义音色克隆（CosyVoice2）前需在官网完成一次**实名认证**。
3. **配置 API Key（二选一）**：
   - **推荐（安全省心）**：在本地创建 `.env.local`（参考 `.env.example`）填入：
     ```env
     SILICONFLOW_API_KEY=sk-你的密钥
     ```
     线上部署到 **Cloudflare Pages** 时，在项目 **Settings → Environment variables** 添加同名变量 `SILICONFLOW_API_KEY`，手机端无需输入任何密钥。
   - **免配置临时使用**：也可以直接打开游戏 → 长按右上角「家长」2 秒 → 「AI 图库」顶部展开填入 Key（仅保存在当前手机浏览器）。

---

## 🚀 本地运行与手机扫码试玩

```bash
npm install
npm run dev
```

`vite.config.ts` 已自动挂载本地 `/api/*` 代理中间件，与线上 Cloudflare Pages Functions 行为完全一致。确保手机和电脑连同一 Wi-Fi，在「家长专区 → 设置与分享」填入局域网地址生成二维码即可扫码试玩。

---

## 🌐 免费部署到 Cloudflare Pages（推荐）

由于本项目内置 `functions/api/*.ts` 无服务器代理（自动解决 CORS、保护 API Key、服务端代取临时图片防过期），**强烈推荐部署到 Cloudflare Pages**：

1. 将项目推送到你的 GitHub / GitLab 仓库。
2. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
3. 构建配置填写：
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. 在 **Settings → Environment variables** 添加 `SILICONFLOW_API_KEY`（Value 填入你的硅基流动密钥，可勾选 Encrypt），保存后重新部署即可。
5. 手机打开生成的 `https://xxx.pages.dev` 网址，添加到主屏幕即可全屏使用（HTTPS 下麦克风录音与音色克隆 100% 可用）。

> 如果只需要纯静态基础版（无需云端 AI 生成与克隆），也可以继续使用内置的 `.github/workflows/deploy-pages.yml` 部署到 GitHub Pages。

---

## 📸 预置打包宝宝照片

将照片放入 `public/easter-eggs/` 后运行：
```bash
npm run sync-photos
```

---

## 🧪 运行测试与构建

```bash
npm test
npm run build
```

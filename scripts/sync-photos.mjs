import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const eggDir = path.resolve(__dirname, '../public/easter-eggs');
const manifestPath = path.join(eggDir, 'manifest.json');
const allowedExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
const defaultCaption = '哇！宝宝太棒啦！';

if (!fs.existsSync(eggDir)) {
  fs.mkdirSync(eggDir, { recursive: true });
}

let existingCaptions = new Map();
if (fs.existsSync(manifestPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (Array.isArray(raw.photos)) {
      for (const item of raw.photos) {
        if (item && typeof item.file === 'string' && typeof item.caption === 'string') {
          existingCaptions.set(item.file, item.caption);
        }
      }
    }
  } catch {
    console.warn('Warning: existing manifest.json could not be parsed; rebuilding it.');
  }
}

const files = fs
  .readdirSync(eggDir)
  .filter((name) => allowedExts.has(path.extname(name).toLowerCase()))
  .sort((a, b) => a.localeCompare(b));

const photos = files.map((file) => ({
  file,
  caption: existingCaptions.get(file) || defaultCaption,
}));

fs.writeFileSync(manifestPath, `${JSON.stringify({ photos }, null, 2)}\n`, 'utf8');
console.log(`Synced ${photos.length} photo(s) to public/easter-eggs/manifest.json`);

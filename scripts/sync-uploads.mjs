import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Adjust these two paths to match your repo layout
const repoRoot = path.resolve(__dirname, '..');
const srcDir = path.join(repoRoot, 'server', 'uploads');
const destDir = path.join(repoRoot, 'client', 'public', 'quest-uploads');

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

fs.mkdirSync(destDir, { recursive: true });

if (!fs.existsSync(srcDir)) {
  console.error(`Source folder not found: ${srcDir}`);
  process.exit(1);
}

const entries = fs.readdirSync(srcDir, { withFileTypes: true });
let copied = 0;
let skipped = 0;

for (const entry of entries) {
  if (!entry.isFile()) continue;

  const ext = path.extname(entry.name).toLowerCase();
  if (!IMAGE_EXTS.has(ext)) continue;

  const srcPath = path.join(srcDir, entry.name);
  const destPath = path.join(destDir, entry.name);

  const srcStat = fs.statSync(srcPath);
  const destExists = fs.existsSync(destPath);
  const destStat = destExists ? fs.statSync(destPath) : null;

  // Skip unchanged files based on size + mtime
  if (
    destStat &&
    destStat.size === srcStat.size &&
    Math.floor(destStat.mtimeMs) === Math.floor(srcStat.mtimeMs)
  ) {
    skipped++;
    continue;
  }

  fs.copyFileSync(srcPath, destPath);
  copied++;
}

console.log(`Synced uploads -> ${destDir} (copied: ${copied}, skipped: ${skipped})`);
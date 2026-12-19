// Lantern Sky Courier hand-in program (Node 22, standard library only).
// Copies the offline flight game and its four real screenshots beside
// this file into the output directory, then asks the vendored make.fun
// library to build the dossier the judge reads. No network access,
// and it refuses to hand in anything but 3-4 screenshots under the cap.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });

for (const part of ['game', 'screenshots']) {
  const from = join(here, part);
  if (!existsSync(from)) {
    throw new Error('missing ' + part + '/ beside main.ts - nothing to hand in');
  }
  cpSync(from, join(outputDir, part), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

const gameEntries = readdirSync(join(outputDir, 'game'), { recursive: true }).length;
const screenshotFiles = readdirSync(join(outputDir, 'screenshots')).length;
if (screenshotFiles < 3 || screenshotFiles > 4) {
  throw new Error('expected 3 or 4 screenshots, found ' + screenshotFiles);
}
if (dossier.length > 1572864) {
  throw new Error('dossier is ' + dossier.length + ' bytes, over the 1572864 cap');
}
console.log(
  'Lantern Sky Courier handed in: game/ (' + gameEntries + ' entries), screenshots/ (' +
  screenshotFiles + ' files) and dossier.json (' + dossier.length + ' bytes) written to ' + outputDir,
);

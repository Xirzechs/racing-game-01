// Apex Rush hand-in (Node 22, standard library only).
// Hands the game in: copies this repo's game/ and screenshots/ beside this
// file into the output directory and writes dossier.json there with the
// vendored make.fun library. The grader owns /output; outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for it:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The program only copies files and asks buildDossier to summarise them —
// it never deletes the output directory itself, and it writes the same
// bytes on every run.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty (see the kit's competition.yaml):
// at most 4 screenshots of 256 KiB, at most 993 game files totalling
// 48 MiB, and a dossier text of at most 160 KiB.
const dossierCaps: DossierCaps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function mirrorFolder(name: string): void {
  const from = join(repoDir, name);
  const to = join(targetDir, name);
  if (!existsSync(from)) throw new Error(`repo is missing ${name}/ beside main.ts`);
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function countHandedIn(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countHandedIn(join(dir, entry.name)) : 1;
  }
  return total;
}

mkdirSync(targetDir, { recursive: true });
mirrorFolder('game');
mirrorFolder('screenshots');

const dossierText = buildDossier(targetDir, dossierCaps);
writeFileSync(join(targetDir, 'dossier.json'), dossierText);

const handedIn = countHandedIn(join(targetDir, 'game'));
const dossierBytes = statSync(join(targetDir, 'dossier.json')).size;
console.log(`apex-rush: handed in ${handedIn} game files, dossier.json ${dossierBytes} bytes -> ${targetDir}`);

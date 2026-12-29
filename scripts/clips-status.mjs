#!/usr/bin/env node
// Champions qui PEUVENT devenir vedette de la Meta Movers (tout S+ du calcul du jour) et n'ont pas de clip signé.
// Pourquoi (29/12) : le Mac choisit les clips le lundi à midi sur la tier list du moment, le rendu publié part le soir
// sur une tier list plus récente. Rek'Sai et Orianna, devenus n° 1 entre les deux, sont sortis en illustration : leurs
// clips étaient téléchargés, jamais signés. Signer tous les S+ d'avance rend l'ordre des passages sans effet.
//
//   node scripts/clips-status.mjs [--nexus=../nexus-core]    # exit 1 s'il manque une signature ; lecture seule, 0 IA
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const NEXUS = path.resolve(ROOT, process.argv.find((a) => a.startsWith('--nexus='))?.slice(8) || '../nexus-core');
const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
const read = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data', f), 'utf8'));
const show = (f) => JSON.parse(execFileSync('git', ['-C', NEXUS, 'show', `origin/main:assets/data/${f}`], { maxBuffer: 1e9 }).toString());

const computed = show('tierlist-computed.json');
const clips = read('clips-creators.json'), proofs = read('clips-verified.json').clips, channels = read('creators.json').channels;
// Mêmes conditions que src/fx/Video.tsx (isVerified + créateur qui n'a pas refusé).
const problem = (k) => {
  const c = clips[k], p = proofs[k];
  if (!c) return 'aucun clip';
  if (channels[c.channel]?.status === 'refused') return `${c.creator} a refusé`;
  if (!p) return `clip non signé (${c.creator}, ${c.url} à ${c.start} s)`;
  return p.url === c.url && p.start === c.start && p.by && p.at && p.evidence ? null : 'signature d’un autre extrait';
};

const missing = new Map(); let total = 0;
for (const [role, rows] of Object.entries(computed.roles)) {
  rows.filter((r) => r.computedTier === 'S_PLUS').sort((a, b) => (b.breakdown?.winRate ?? 0) - (a.breakdown?.winRate ?? 0)).forEach((r, i) => {
    total++; const k = norm(r.name), why = problem(k);
    if (why) missing.set(`${role}:${k}`, `${i === 0 ? '⛔ VEDETTE' : '⚠'} ${role} · ${r.name} : ${why}`);
  });
}
if (!total) { console.error('⛔ aucun S+ lu dans tierlist-computed.json : format changé ?'); process.exit(2); }
if (!missing.size) { console.log(`✓ les ${total} S+ ont un clip signé (calcul du ${computed.computedAt})`); process.exit(0); }
console.log([...missing.values()].join('\n'));
console.log(`${missing.size}/${total} S+ sans clip signé → fetch-clips.mjs --champ=<k>, lire le signal à l'écran, signer dans clips-verified.json`);
process.exit(1);

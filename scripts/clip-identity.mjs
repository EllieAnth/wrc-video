#!/usr/bin/env node
// Contrôle automatique du champion JOUÉ dans un clip de créateur (spec : nexus-core, handoff social-buffer § « 03/12 soir »).
// Les contrôles de fetch-clips.mjs lisent titre, tags et mouvement, jamais l'écran : « Smolder » a montré Akali, « Mordekaiser »
// a montré Yone. Ce contrôle lit la BARRE D'INCANTATION, seul texte du jeu lié au joueur qui tient la manette : nom du sort
// centré au-dessus d'une barre à deux bords horizontaux (puis le minuteur). Sans IA : tesseract (eng + chi_sim) et pixels.
//
// Trois verdicts, jamais deux :
//   reject : une barre montre un sort d'un AUTRE champion (le joueur est quelqu'un d'autre : Fizz « Playful / Trickster »
//            sur un clip « Shen », Yone « 封尘绝念斩 » sur un clip « Mordekaiser »). Le rejet l'emporte sur tout.
//   accept : au moins une barre montre un sort du champion, aucune un sort d'un autre.
//   doubt  : rien de lisible (spectateur, replay, joueur mort, client sans barre, erreur d'outil). Le doute = illustration.
// ⛔ Ce contrôle ne signe RIEN : clips-verified.json reste écrit par une session, qui peut citer le signal trouvé ici
// comme preuve. Il sert de veto à la sélection (fetch-clips.mjs écarte un `reject`) et il échoue FERMÉ : toute erreur = doubt.
//
//   node scripts/clip-identity.mjs --champ=<key> <clip.mp4> [--json]
//   node scripts/clip-identity.mjs --bench [--dir=/Volumes/T7/wrc-video-cache/clips-labeled]   # exit 1 si un faux est accepté
// Noms des sorts : nexus-core origin/main (assets/data/champion-abilities.json EN, cn-library/heroes/*.json CN).
// Modèle chinois : ~/Library/Application Support/wrc-video/tessdata (eng + chi_sim de tessdata_fast) ; absent → CN ignoré.
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = (n, d) => { const h = process.argv.find((a) => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const NEXUS = path.resolve(ROOT, arg('nexus', '../nexus-core'));
const TESSDATA = arg('tessdata', path.join(os.homedir(), 'Library/Application Support/wrc-video/tessdata'));
const FPS = Number(arg('fps', 2));

const show = (f) => { try { return execFileSync('git', ['-C', NEXUS, 'show', `origin/main:${f}`], { maxBuffer: 1e9, stdio: ['pipe', 'pipe', 'ignore'] }).toString(); } catch { return null; } };
const letters = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const cjk = (s) => String(s).replace(/[^㐀-鿿]/g, '');

// ── Dictionnaire des sorts : { lang, norm, name, champ }. Un nom porté par plusieurs champions est écarté (ambigu).
let DICT = null;
function dictionary() {
  if (DICT) return DICT;
  const out = [];
  const ab = JSON.parse(show('assets/data/champion-abilities.json') || '{"abilities":{}}').abilities;
  for (const [champ, list] of Object.entries(ab)) for (const a of list) {
    // Nom ANGLAIS seul (`ne`, sinon `n`) : les noms français (« Charme » d'Ahri) collaient au statut « Charmed » (05/12).
    const name = a.ne || a.n; if (!name) continue; const norm = letters(name); if (norm.length >= 6) out.push({ lang: 'eng', norm, name, champ });
  }
  const heroes = (() => { try { return execFileSync('git', ['-C', NEXUS, 'ls-tree', '--name-only', 'origin/main', 'assets/data/cn-library/heroes/'], { encoding: 'utf8' }).trim().split('\n'); } catch { return []; } })();
  for (const f of heroes) {
    const j = (() => { try { return JSON.parse(show(f)); } catch { return null; } })(); if (!j) continue;
    const champ = letters(path.basename(f, '.json'));
    for (const s of j.spells || []) { const norm = cjk(s.name); if (norm.length >= 3) out.push({ lang: 'chi_sim', norm, name: s.name, champ }); }
  }
  const owners = new Map();
  for (const e of out) { const k = `${e.lang}:${e.norm}`; owners.set(k, new Set([...(owners.get(k) || []), e.champ])); }
  DICT = out.filter((e) => owners.get(`${e.lang}:${e.norm}`).size === 1);
  return DICT;
}
// Clé wrc-video (« ksant ») → clé du dictionnaire (« ksante »).
function champKey(key) {
  const k = letters(key); const champs = new Set(dictionary().map((e) => e.champ));
  if (champs.has(k)) return k;
  const hits = [...champs].filter((c) => c.startsWith(k) || k.startsWith(c));
  return hits.length === 1 ? hits[0] : k;
}

// Distance d'édition minimale entre `pat` et une sous-chaîne de `txt` (Sellers).
function substrDistance(pat, txt) {
  let prev = new Array(txt.length + 1).fill(0);
  for (let i = 1; i <= pat.length; i++) {
    const cur = [i];
    for (let j = 1; j <= txt.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (pat[i - 1] === txt[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.min(...prev);
}
// Textes du jeu posés AU-DESSUS D'UNE BARRE qui ne sont pas une incantation : statuts sur une barre de vie (« Charmed »
// a fait rejeter le vrai Smolder), annonces de série (« Rampage! » a fait rejeter le vrai Ezreal, banc du 05/12).
const STOP = {
  eng: ['charmed', 'airborne', 'silenced', 'stunned', 'rooted', 'nearsighted', 'slowed', 'taunted', 'feared', 'suppressed', 'knockedup',
    'grounded', 'polymorphed', 'blinded', 'disarmed', 'asleep', 'untargetable', 'unstoppable', 'invulnerable', 'immune', 'executed',
    'rampage', 'killingspree', 'dominating', 'godlike', 'legendary', 'doublekill', 'triplekill', 'quadrakill', 'pentakill', 'shutdown',
    'firstblood', 'aced', 'allyslain', 'enemyslain', 'youhaveslainanenemy', 'youhavebeenslain', 'recall', 'recalling', 'teleport'],
  chi_sim: ['晕眩', '击飞', '沉默', '不可阻挡', '禁锢', '嘲讽', '恐惧', '魅惑', '压制', '减速', '致盲', '缴械', '回城', '传送', '超神', '暴走', '主宰比赛', '大杀特杀'],
};
function matches(lang, text) {
  const t = lang === 'eng' ? letters(text) : cjk(text);
  if (t.length < 3) return [];
  if (STOP[lang].some((w) => substrDistance(w, t) <= (w.length >= 6 ? 1 : 0) && t.length <= w.length + 3)) return [];
  // La ligne de la barre ne porte que le nom du sort : pas de phrase qui le contient.
  return dictionary().filter((e) => e.lang === lang && t.length >= e.norm.length - 2 && t.length <= e.norm.length + (lang === 'eng' ? 4 : 2)
    && substrDistance(e.norm, t) <= (lang === 'eng' ? Math.floor(e.norm.length / 6) : e.norm.length >= 4 ? 1 : 0));
}

// ── Images : 2 i/s, en gris à la taille d'encodage (barre) et en PNG agrandi ×2 inversé (texte clair sur fond sombre).
function dims(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const [w, h] = (r.stdout || '').trim().split(',').map(Number); if (!(w > 0 && h > 0)) throw new Error(`dimensions illisibles (${file})`);
  return { W: w, H: h };
}
function frames(file, dir) {
  const { W, H } = dims(file);
  const raw = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `fps=${FPS},format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 2e9 });
  if (raw.status !== 0) throw new Error(`ffmpeg (gris) : ${String(raw.stderr).slice(0, 200)}`);
  const n = Math.floor(raw.stdout.length / (W * H));
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `fps=${FPS},format=gray,scale=iw*2:-1,negate`, path.join(dir, 'f%03d.png')]);
  if (r.status !== 0) throw new Error(`ffmpeg (png) : ${String(r.stderr).slice(0, 200)}`);
  return Array.from({ length: n }, (_, i) => ({ t: i / FPS, png: path.join(dir, `f${String(i + 1).padStart(3, '0')}.png`), gray: raw.stdout.subarray(i * W * H, (i + 1) * W * H), W, H }));
}

// Lignes de texte de tesseract (TSV), boîtes ramenées à la taille d'encodage.
function ocrLines(png, lang) {
  const extra = fs.existsSync(path.join(TESSDATA, `${lang}.traineddata`)) ? ['--tessdata-dir', TESSDATA] : [];
  if (lang !== 'eng' && !extra.length) return [];
  const r = spawnSync('tesseract', [png, 'stdout', ...extra, '-l', lang, '--psm', '11', '-c', 'tessedit_create_tsv=1'], { encoding: 'utf8', maxBuffer: 1e8 });
  if (r.status !== 0) throw new Error(`tesseract ${lang} : ${(r.stderr || r.error?.message || '').slice(0, 200)}`);
  const lines = new Map();
  for (const row of r.stdout.split('\n').slice(1)) {
    const c = row.split('\t'); if (c.length < 12 || c[0] !== '5' || !c[11].trim()) continue;
    const k = `${c[2]}.${c[3]}.${c[4]}`; const [x, y, w, h] = c.slice(6, 10).map((v) => Number(v) / 2);
    const l = lines.get(k) || { words: [], x0: x, y0: y, x1: x + w, y1: y + h };
    l.words.push(c[11]); l.x0 = Math.min(l.x0, x); l.y0 = Math.min(l.y0, y); l.x1 = Math.max(l.x1, x + w); l.y1 = Math.max(l.y1, y + h);
    lines.set(k, l);
  }
  return [...lines.values()].map((l) => ({ ...l, text: l.words.join(lang === 'eng' ? ' ' : '') }));
}

// Forme de la barre d'incantation : sous le texte (≤ 3 hauteurs de ligne), deux bords horizontaux qui couvrent ≥ 75 % d'une
// largeur de 1,6 fois le texte (au moins 18 % du petit côté de l'image), centrée sur lui, distants de 5 à 30 px. Une incrustation de créateur ou un récapitulatif
// de mort qui imprime un nom de sort n'a pas cette forme.
function hasBar(f, line) {
  const { W, H, gray } = f; const tw = line.x1 - line.x0, th = Math.max(8, line.y1 - line.y0), cx = (line.x0 + line.x1) / 2;
  // Demi-largeur ≥ 9 % du petit côté : une barre de vie (≈ 120 px en 1080p) sous un nom ou un statut ne passe pas ;
  // la barre d'incantation (≈ 545 px en 1080p) si.
  const half = Math.max(0.8 * tw, 0.09 * Math.min(W, H));
  const xa = Math.max(0, Math.round(cx - half)), xb = Math.min(W - 1, Math.round(cx + half));
  if (xb - xa < 60) return false;
  const rows = [];
  for (let y = Math.round(line.y1); y <= Math.min(H - 3, Math.round(line.y1 + 3 * th)); y++) {
    let k = 0; for (let x = xa; x <= xb; x++) if (Math.abs(gray[(y + 2) * W + x] - gray[(y - 2) * W + x]) >= 18) k++;
    if (k / (xb - xa + 1) >= 0.75) rows.push(y);
  }
  const edges = rows.filter((y, i) => i === 0 || y - rows[i - 1] > 2); // un bord = une grappe de lignes contiguës
  return edges.some((a, i) => edges.slice(i + 1).some((b) => b - a >= 5 && b - a <= 30));
}

export function identify(key, file) {
  const target = champKey(key);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-id-'));
  try {
    const signals = [];
    for (const f of frames(file, dir)) for (const lang of ['eng', 'chi_sim']) for (const line of ocrLines(f.png, lang)) {
      const m = matches(lang, line.text); if (!m.length) continue;
      const bar = hasBar(f, line);
      if (process.env.CLIP_ID_DEBUG) console.error(`  ${f.t.toFixed(1)}s ${lang} « ${line.text} » → ${m.map((e) => e.champ).join(',')} barre=${bar}`);
      if (!bar) continue;
      for (const e of m) signals.push({ t: f.t, champ: e.champ, spell: e.name, read: line.text, lang });
    }
    const own = signals.filter((s) => s.champ === target), other = signals.filter((s) => s.champ !== target);
    const verdict = other.length ? 'reject' : own.length ? 'accept' : 'doubt';
    return { verdict, champ: target, signals };
  } catch (e) {
    return { verdict: 'doubt', champ: target, signals: [], error: String(e.message || e) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
// Phrase de preuve pour clips-verified.json (une session la recopie si elle la confirme à l'œil).
export const describe = (r) => r.signals.length
  ? r.signals.map((s) => `barre « ${s.read.trim()} » (${s.champ} ${s.spell}) à ${s.t.toFixed(1)} s`).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(' ; ')
  : (r.error ? `erreur : ${r.error}` : 'aucune barre d’incantation lisible');

// ── CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--bench')) {
    // Jeu étiqueté (manifeste versionné, fichiers sur le T7) : un faux accepté ou un vrai rejeté = échec, exit 1.
    const DIR = arg('dir', '/Volumes/T7/wrc-video-cache/clips-labeled');
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/clip-identity.bench.json'), 'utf8'));
    let fail = 0; const tally = {};
    for (const c of manifest.clips) {
      const file = path.join(DIR, c.file);
      if (!fs.existsSync(file)) { console.log(`?  ${c.file} absent`); fail++; continue; }
      const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      if (sha !== c.sha256) { console.log(`?  ${c.file} empreinte différente du manifeste`); fail++; continue; }
      const r = identify(c.champ, file);
      const bad = (c.label === 'faux' && r.verdict === 'accept') || (c.label === 'bon' && r.verdict === 'reject');
      if (bad) fail++;
      tally[`${c.set}/${c.label}/${r.verdict}`] = (tally[`${c.set}/${c.label}/${r.verdict}`] || 0) + 1;
      console.log(`${bad ? '✗' : '✓'} ${c.set.padEnd(8)} ${c.label.padEnd(4)} ${c.champ.padEnd(12)} → ${r.verdict.padEnd(6)} ${describe(r)}`);
    }
    console.log(JSON.stringify(tally));
    console.log(fail ? `⛔ ${fail} échec(s) (faux accepté, vrai rejeté ou fichier manquant)` : '✓ aucun faux accepté, aucun vrai rejeté');
    process.exit(fail ? 1 : 0);
  }
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  if (!arg('champ') || !file) { console.error('usage : --champ=<key> <clip.mp4> [--json] | --bench'); process.exit(2); }
  const r = identify(arg('champ'), file);
  console.log(process.argv.includes('--json') ? JSON.stringify(r, null, 2) : `${r.verdict} · ${describe(r)}`);
}

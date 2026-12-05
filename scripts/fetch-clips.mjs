#!/usr/bin/env node
// Clips de créateurs (YouTube Shorts / vidéos) pour illustrer les champions — avec le nom de la
// chaîne, affiché à l'écran par la composition. Décision d'Anthony (2026-10-27, remplace celle du 15/10) :
// un créateur est RÉPUTÉ D'ACCORD une fois PRÉVENU (docs/creator-notice.md) et retiré s'il refuse — registre
// src/data/creators.json, tenu ici : une nouvelle chaîne y entre en `pending`, une chaîne `refused` n'est plus
// jamais téléchargée et ses clips sont retirés.
//
// Source des candidats : l'index vidéo du site (assets/data/champion_videos.json, shorts[] puis
// youtube[], et champion-videos/<slug>.json, catégories highlights > ranked > meta), lu sur
// origin/main de ../nexus-core. Téléchargement par yt-dlp dans le cache du T7 (disque natif
// quasi plein), choix du passage le plus bruyant (ebur128, fenêtre de WINDOW s : c'est là que ça se
// bat), image 16:9 ENTIÈRE en 1920×1080, muette. Le cadrage se fait dans la composition (ClipPanel) :
// un recadrage 9:16 au centre perdait le champion dès que la caméra du créateur n'était pas verrouillée
// sur lui (retour d'Anthony, 2026-10-15).
//
//   node scripts/fetch-clips.mjs [--replace]                 # champions de tierlist.json + vedette du patch
//   node scripts/fetch-clips.mjs --reframe                   # ré-encode les clips existants depuis le cache, sans re-télécharger
//   node scripts/fetch-clips.mjs --champ=yasuo,samira --window=8
//   node scripts/fetch-clips.mjs --champ=yasuo --url=<vidéo> [--start=<s>]   # vidéo choisie à la main : ni filtre de titre ni de durée
//   node scripts/fetch-clips.mjs --prune-missing             # CI : retire les entrées sans fichier (repli splash)
// Sorties : public/clips/<key>-creator.mp4 (gitignoré) + src/data/clips-creators.json (versionné).
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, identify } from './clip-identity.mjs';

const arg = (n, d) => { const h = process.argv.find((a) => a.startsWith(`--${n}=`)); return h ? h.split('=')[1] : d; };
const NEXUS = path.resolve(arg('nexus', '../nexus-core'));
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = arg('cache', '/Volumes/T7/wrc-video-cache/yt');
const WINDOW = Number(arg('window', 7));
const norm = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');

const show = (f) => { try { return execFileSync('git', ['-C', NEXUS, 'show', `origin/main:${f}`], { maxBuffer: 1e9, stdio: ['pipe', 'pipe', 'ignore'] }).toString(); } catch { return null; } };
const json = (f) => { const t = show(f); return t ? JSON.parse(t) : null; };

const index = json('assets/data/champion_videos.json') || {};
const avatarByNorm = new Map((json('assets/data/champions-avatar-index.json') || []).map((a) => [norm(a.name), a]));
const byNorm = new Map(Object.entries(index).map(([k, v]) => [norm(k), { slug: k, ...v }]));
const tl = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/tierlist.json'), 'utf8'));
const wanted = arg('champ')
  ? arg('champ').split(',').map(norm)
  : [...new Set([tl.hero, ...tl.roles.flatMap((r) => r.splus.map((c) => c.key)), ...tl.moves.ups.map((m) => m.key), ...tl.moves.downs.map((m) => m.key), ...patchHeadline()])];
function patchHeadline() { // vedette du format patch : l'effet mesuré le plus net (même choix que src/formats/patch/index.tsx)
  const f = path.join(ROOT, 'src/data/patch.json'); if (!fs.existsSync(f)) return [];
  const p = JSON.parse(fs.readFileSync(f, 'utf8')); const top = [...(p.effects || [])].sort((a, b) => Math.abs(b.wrDelta) - Math.abs(a.wrDelta))[0];
  return top ? [top.key] : [];
}

// --url : la vidéo vient d'un humain (le filtre « build » et la limite de 15 min écartaient les bonnes, 03/12).
// Le clip reste non vérifié tant qu'il n'est pas dans clips-verified.json.
const MANUAL = process.argv.find((a) => a.startsWith('--url='))?.slice(6);
const START = arg('start') === undefined ? null : Number(arg('start'));
if (MANUAL && (!arg('champ') || wanted.length !== 1)) { console.error('--url exige un seul --champ'); process.exit(1); }

const OUT_DIR = path.join(ROOT, 'public/clips');
const DATA = path.join(ROOT, 'src/data/clips-creators.json');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(CACHE, { recursive: true });
const data = fs.existsSync(DATA) ? JSON.parse(fs.readFileSync(DATA, 'utf8')) : {};
const REGISTRY = path.join(ROOT, 'src/data/creators.json');
const registry = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
const refused = (channel) => registry.channels[channel]?.status === 'refused';
for (const k of Object.keys(data)) if (refused(data[k].channel)) { console.log(`- ${k} : ${data[k].creator} a refusé, clip retiré`); delete data[k]; }
// --replace : refuse le clip retenu (Anthony l'a jugé mauvais) et en choisit un autre ; les refus
// s'accumulent dans clips-rejected.json pour ne jamais revenir sur une vidéo écartée.
const REPLACE = process.argv.includes('--replace');
const REFRAME = process.argv.includes('--reframe');
// CI : YouTube refuse les IP GitHub (« Sign in to confirm you're not a bot », mesuré le 2026-10-18) ; une entrée
// versionnée dont le fichier manque ferait échouer le rendu (404) au lieu du repli splash. Jamais en local : on y perdrait le choix des clips.
const PRUNE = process.argv.includes('--prune-missing');
const REJECTED = path.join(ROOT, 'src/data/clips-rejected.json');
const rejected = fs.existsSync(REJECTED) ? JSON.parse(fs.readFileSync(REJECTED, 'utf8')) : {};

const ytId = (url) => (url.match(/(?:shorts\/|v=|youtu\.be\/)([\w-]{11})/) || [])[1];

// ── Contrôles de validité (retour d'Anthony, 2026-11-06 : Smolder et Hwei montraient du LoL PC, Braum une carte
// de build figée). Un clip n'est retenu que s'il passe les TROIS : (1) Wild Rift nommé dans le titre, les tags ou
// le nom de la chaîne — la description seule ne compte pas (liens et hashtags recopiés) ; (2) le champion nommé dans
// le titre ou les tags (Vi illustré par « Morgana | Wild Rift: PENTAKILL ») ; (3) de l'image qui bouge : médiane du
// YDIF (signalstats, écart moyen de luminance d'une image à la suivante) ≥ MIN_MOTION. Mesuré le 06/11 sur les 43
// clips : carte de build Braum 0,13, Sion 0,05 (plan fixe coupé de deux sauts), tout clip de jeu ≥ 1,0.
const MIN_MOTION = Number(arg('min-motion', 0.8));
const WR_RE = /wild\s*rift|wildrift|\blol\s*mobile\b|league of legends mobile|\blolm\b|lol手游|英雄联盟手游|英雄聯盟手遊|와일드\s*리프트|ワイルドリフト/i;
// Hors sujet même s'il nomme Wild Rift : guides, tier lists, bandes-annonces, autres jeux Riot. « build » n'en fait
// plus partie (03/12) : de vrais matchs le portent au titre, et une carte de build figée tombe sur le seuil de mouvement.
const OFF_RE = /\b(guide|tier\s*list|patch\s*notes?|skin\s*(spotlight|preview)|cinematic|trailer|teamfight tactics|tft|2xko|runeterra)\b/i;
const champName = (key) => avatarByNorm.get(key)?.name || key;
function namesChampion(key, text) {
  const n = norm(champName(key));
  if (n.length > 3) return norm(text).includes(n);
  return new RegExp(`(^|[^a-z])${n}([^a-z]|$)`, 'i').test(String(text).toLowerCase()); // « vi » : mot entier
}
// Renvoie null si le clip est valide, sinon la raison. `meta` = { title, tags, channelName, description }.
function metaProblem(key, meta) {
  const tags = (meta.tags || []).join(' ');
  if (OFF_RE.test(meta.title || '')) return `hors sujet (« ${meta.title} »)`;
  if (!WR_RE.test(`${meta.title} ${tags} ${meta.channelName || ''}`)) return `Wild Rift absent du titre, des tags et de la chaîne (« ${meta.title} »)`;
  if (!namesChampion(key, `${meta.title} ${tags}`)) return `${champName(key)} absent du titre et des tags (« ${meta.title} »)`;
  return null;
}
const wrSource = (meta) => (WR_RE.test(meta.title || '') ? 'title' : WR_RE.test((meta.tags || []).join(' ')) ? 'tags' : 'channel');
function motion(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', 'scale=320:-2,signalstats,metadata=print:key=lavfi.signalstats.YDIF', '-an', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1e8 });
  const v = [...(r.stderr || '').matchAll(/YDIF=([\d.]+)/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  return v.length ? Math.round(v[Math.floor(v.length / 2)] * 100) / 100 : 0;
}
// Planche de contrôle (1 image/s) pour l'œil : out/clips-review/<key>.jpg — Anthony ou une session la regarde avant publication.
const REVIEW = path.join(ROOT, 'out/clips-review');
function reviewSheet(key, file) {
  fs.mkdirSync(REVIEW, { recursive: true });
  spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-vf', 'fps=1,scale=320:-2,tile=7x1', '-frames:v', '1', path.join(REVIEW, `${key}.jpg`)]);
}

// Refus automatique : mémorisé dans clips-rejected.json (la vidéo ne sera plus sondée pour ce champion).
function reject(key, url, why) {
  rejected[key] = [...new Set([...(rejected[key] || []), ytId(url)].filter(Boolean))];
  fs.writeFileSync(REJECTED, JSON.stringify(rejected, null, 2) + '\n');
  console.log(`  ✗ ${key} : ${why}`);
}
// Métadonnées d'une vidéo déjà retenue : info.json du cache, sinon yt-dlp -j (sans télécharger), sinon ce qu'on a stocké.
function metaFor(url, stored) {
  const f = path.join(CACHE, `${ytId(url)}.info.json`);
  let info = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
  if (!info) { const r = run(['--no-warnings', '--skip-download', '-j', url], 60000); try { info = JSON.parse(r.stdout); } catch { /* vidéo retirée */ } }
  return info ? { title: info.title, tags: info.tags || [], channelName: `${info.channel || ''} ${info.uploader || ''}` } : { title: stored.title, tags: [], channelName: stored.creator };
}

// Candidats, dans l'ordre : index du site, puis recherches YouTube (paresseuses : lancées seulement si l'index n'a rien donné).
function* candidates(key) {
  const e = byNorm.get(key);
  const seen = new Set();
  const ok = (c) => { const id = ytId(c.url); if (!id || seen.has(id)) return false; seen.add(id); return !/wild rift official|riot games|league of legends: wild rift/i.test(c.channel || '') && !OFF_RE.test(c.title || ''); };
  if (e) {
    const list = [];
    for (const v of e.shorts || []) list.push({ url: v.url, title: v.title, kind: 'short' });
    const cat = json(`assets/data/champion-videos/${e.slug}.json`)?.categories || {};
    for (const c of ['highlights', 'ranked', 'meta']) for (const v of cat[c]?.videos || []) if (v.watchUrl || v.videoId) list.push({ url: v.watchUrl || `https://www.youtube.com/watch?v=${v.videoId}`, title: v.title, kind: c, channel: v.channel, duration: v.durationSeconds });
    for (const v of e.youtube || []) list.push({ url: v.url, title: v.title, kind: 'video' });
    for (const c of list) if (ok(c)) yield c;
  }
  // Recherche YouTube : l'index du site date, plusieurs de ses vidéos ont été retirées.
  const name = champName(key);
  for (const q of [`${name} wild rift`, `${name} wild rift pentakill`, `${name} wild rift highlights`, `${name} wild rift gameplay`, `${name} wildrift shorts`, `${name} wild rift montage`]) {
    const r = spawnSync('yt-dlp', ['--no-warnings', '--flat-playlist', '-j', `ytsearch12:${q}`], { encoding: 'utf8', timeout: 60000 });
    const hits = (r.stdout || '').trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    // Shorts et vidéos courtes d'abord (le passage fort est facile à isoler), puis par audience.
    hits.sort((a, b) => ((a.duration || 999) <= 120 ? 0 : 1) - ((b.duration || 999) <= 120 ? 0 : 1) || (b.view_count || 0) - (a.view_count || 0));
    for (const h of hits) {
      if (!h.duration || h.duration > 1500) continue; // même plafond que la sonde (25 min)
      // Pré-filtre gratuit sur le titre seul : le champion doit y être (la recherche YouTube ramène ses voisins).
      if (!namesChampion(key, h.title || '')) continue;
      // …et Wild Rift dans le titre ou la chaîne : sans ça, la recherche ramène surtout du LoL PC (LPL, ARAM Mayhem),
      // et chaque sonde coûte une piste audio. Les vidéos qui ne nomment WR que dans leurs tags viennent de l'index.
      if (!WR_RE.test(`${h.title} ${h.channel || ''} ${h.uploader || ''}`)) continue;
      const c = { url: h.url || `https://www.youtube.com/watch?v=${h.id}`, title: h.title, kind: 'search', channel: h.channel || h.uploader, duration: h.duration };
      if (ok(c)) yield c;
    }
  }
}

const YT = ['--no-warnings', '--no-playlist', '-o', path.join(CACHE, '%(id)s.%(ext)s')];
const run = (args, timeout) => spawnSync('yt-dlp', args, { encoding: 'utf8', timeout });
const findFile = (prefix) => fs.readdirSync(CACHE).map((f) => path.join(CACHE, f)).find((f) => path.basename(f).startsWith(prefix) && !f.endsWith('.part') && !f.endsWith('.json'));

// 1. Métadonnées + piste audio seule (légère) : c'est elle qui sert à repérer le passage fort.
function probe(url) {
  const id = ytId(url);
  const meta = path.join(CACHE, `${id}.info.json`);
  if (!fs.existsSync(meta) || !findFile(`${id}.audio.`)) {
    const r = run([...YT, '-f', 'ba/b', '--write-info-json', '-o', path.join(CACHE, '%(id)s.audio.%(ext)s'), url], 120000);
    if (r.status !== 0) { console.warn(`  · ${id} : ${(r.stderr || '').trim().split('\n').pop()}`); return null; }
    // yt-dlp nomme l'info.json d'après le gabarit de sortie
    const m2 = path.join(CACHE, `${id}.audio.info.json`);
    if (fs.existsSync(m2)) fs.renameSync(m2, meta);
  }
  const audio = findFile(`${id}.audio.`);
  if (!fs.existsSync(meta) || !audio) return null;
  const info = JSON.parse(fs.readFileSync(meta, 'utf8'));
  return { id, audio, creator: info.uploader || info.channel, channel: info.channel_url || info.uploader_url, title: info.title, tags: info.tags || [], channelName: `${info.channel || ''} ${info.uploader || ''}`, duration: info.duration, width: info.width, height: info.height, url: info.webpage_url || url };
}

// 2. Seulement le passage choisi, en pleine résolution (sections découpées par yt-dlp/ffmpeg).
function downloadSegment(id, url, start, len) {
  const out = path.join(CACHE, `${id}.seg.mp4`);
  if (fs.existsSync(out)) fs.unlinkSync(out);
  const r = run([...YT, '-f', 'bv*+ba/b', '-S', 'res:1920,vcodec:h264,ext:mp4', '--merge-output-format', 'mp4', '--download-sections', `*${Math.max(0, start - 1).toFixed(1)}-${(start + len + 1).toFixed(1)}`, '--force-keyframes-at-cuts', '-o', path.join(CACHE, '%(id)s.seg.%(ext)s'), url], 300000);
  if (r.status !== 0 || !fs.existsSync(out)) { console.warn(`  · segment ${id} : ${(r.stderr || '').trim().split('\n').pop()}`); return null; }
  return out;
}

// Fenêtre la plus forte (loudness momentanée ebur128 toutes les 100 ms), bords exclus.
function loudestWindow(file, duration) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=none', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1e8 });
  const pts = [];
  for (const m of r.stderr.matchAll(/t:\s*([\d.]+)\s+(?:TARGET:[^M]*)?M:\s*(-?[\d.]+)/g)) pts.push([Number(m[1]), Number(m[2])]);
  if (pts.length < 20) return Math.max(0, Math.min(duration - WINDOW, duration / 2 - WINDOW / 2));
  const step = pts[1][0] - pts[0][0] || 0.1;
  const n = Math.round(WINDOW / step);
  let best = 0, bestT = 0;
  const lo = Math.round(1.5 / step), hi = pts.length - n - Math.round(1.5 / step);
  for (let i = lo; i <= hi; i++) {
    let s = 0; for (let k = 0; k < n; k++) s += Math.max(-70, pts[i + k][1]);
    if (s > best || bestT === 0) { best = s; bestT = pts[i][0]; }
  }
  return bestT;
}

// Le segment commence ~1 s avant `start` ; image ENTIÈRE au ratio de la source (16:9 → 1920×1080, Short 9:16 → 1080×1920), sans audio.
function encode(seg, start, len, out) {
  const vf = "scale='if(gt(iw,ih),1920,-2)':'if(gt(iw,ih),-2,1920)':flags=lanczos,fps=30,format=yuv420p";
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(start > 0 ? 1 : 0), '-i', seg, '-t', String(len), '-vf', vf, '-an', '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', out], { encoding: 'utf8' });
  return r.status === 0 ? null : r.stderr.slice(0, 200);
}

// Contrôle du champion JOUÉ (scripts/clip-identity.mjs, barre d'incantation lue à l'écran) sur les champions qui occupent
// l'écran (vedette, n° 1 de chaque rôle, vedette du patch) : ≈ 30 s par clip. `reject` (un autre champion est joué) écarte
// le clip ; `accept` et `doubt` le gardent NON VÉRIFIÉ — seul clips-verified.json, écrit par une session, l'ouvre ; le
// signal trouvé est stocké (`identity`) pour qu'elle puisse le citer. Toute erreur du contrôle = doubt (échec fermé).
const onScreen = [...new Set([tl.hero, ...tl.roles.map((r) => r.spotlight).filter(Boolean), ...patchHeadline()])];
function identityCheck(key, file) {
  if (!onScreen.includes(key)) return null;
  let r; try { r = identify(key, file); } catch (e) { r = { verdict: 'doubt', signals: [], error: String(e.message || e) }; }
  return { verdict: r.verdict, evidence: describe(r), ...(r.error ? { error: true } : {}) }; // une erreur n'est pas stockée : refait au passage suivant
}

const dims = (file) => { const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' }); return (r.stdout || '').trim().replace(',', 'x') || '?'; };

for (const key of (REFRAME && !arg('champ') ? Object.keys(data) : wanted)) {
  const out = path.join(OUT_DIR, `${key}-creator.mp4`);
  if (REFRAME) {
    const seg = path.join(CACHE, `${ytId(data[key].url)}.seg.mp4`);
    if (!data[key] || !fs.existsSync(seg)) { console.warn(`! ${key} : pas de clip ou segment absent du cache, relancer sans --reframe`); continue; }
    const err = encode(seg, data[key].start, data[key].duration, out);
    if (!err) data[key].source = dims(out);
    console.log(err ? `! ${key} : ${err}` : `↻ ${key} (${data[key].creator}) ${data[key].source}`);
    continue;
  }
  if (MANUAL) { delete data[key]; if (fs.existsSync(out)) fs.unlinkSync(out); }
  if (REPLACE && data[key]) {
    rejected[key] = [...new Set([...(rejected[key] || []), ytId(data[key].url)].filter(Boolean))];
    fs.writeFileSync(REJECTED, JSON.stringify(rejected, null, 2) + '\n');
    console.log(`× ${key} : ${data[key].creator} écarté`); delete data[key]; if (fs.existsSync(out)) fs.unlinkSync(out);
  }
  // Clip déjà retenu : il repasse les contrôles s'il ne les a jamais passés (clips d'avant le 06/11) ; en CI
  // (--prune-missing) on ne touche à rien, YouTube y est bloqué.
  if (fs.existsSync(out) && data[key] && !PRUNE && !data[key].checks) {
    const meta = metaFor(data[key].url, data[key]); const mv = motion(out);
    const why = metaProblem(key, meta) || (mv < MIN_MOTION ? `image figée (mouvement ${mv} < ${MIN_MOTION})` : null);
    if (why) { reject(key, data[key].url, why); delete data[key]; fs.unlinkSync(out); }
    else { data[key].checks = { wildRift: wrSource(meta), motion: mv }; reviewSheet(key, out); }
  }
  if (fs.existsSync(out) && data[key] && !PRUNE && !data[key].identity) {
    const id = identityCheck(key, out);
    if (id?.verdict === 'reject') { reject(key, data[key].url, `autre champion joué : ${id.evidence}`); delete data[key]; fs.unlinkSync(out); }
    else if (id) { if (!id.error) data[key].identity = id; console.log(`  ${key} : contrôle du champion → ${id.verdict} (${id.evidence})`); }
  }
  if (fs.existsSync(out) && data[key]) { console.log(`= ${key} (${data[key].creator})`); continue; }
  const banned = new Set(rejected[key] || []);
  let done = false;
  for (const c of MANUAL ? [{ url: MANUAL, kind: 'manual' }] : candidates(key)) {
    if (!MANUAL && banned.has(ytId(c.url))) continue;
    if (c.duration && c.duration > 1500) continue; // > 25 min : trop long à sonder
    const d = probe(c.url);
    if (!d || !d.duration || (!MANUAL && d.duration > 1500)) continue;
    if (refused(d.channel)) continue; // créateur qui a refusé (src/data/creators.json)
    const why = MANUAL ? null : metaProblem(key, d);
    if (why) { reject(key, d.url, why); continue; }
    const start = MANUAL && START !== null ? START : d.duration <= WINDOW + 1 ? 0 : loudestWindow(d.audio, d.duration);
    const len = Math.min(WINDOW, d.duration - start);
    const seg = downloadSegment(d.id, c.url, start, len);
    if (!seg) continue;
    const err = encode(seg, start, len, out);
    if (err) { console.warn(`! ffmpeg ${key}: ${err}`); continue; }
    const mv = motion(out);
    if (mv < MIN_MOTION) { reject(key, d.url, `image figée (mouvement ${mv} < ${MIN_MOTION})`); fs.unlinkSync(out); continue; }
    const id = identityCheck(key, out);
    if (id?.verdict === 'reject') { reject(key, d.url, `autre champion joué : ${id.evidence}`); fs.unlinkSync(out); continue; }
    data[key] = { src: `clips/${key}-creator.mp4`, creator: d.creator, channel: d.channel, url: d.url, title: d.title, kind: c.kind, start: Math.round(start * 10) / 10, duration: Math.round(len * 10) / 10, source: dims(out), checks: { wildRift: wrSource(d), motion: mv }, ...(id && !id.error ? { identity: id } : {}) };
    reviewSheet(key, out);
    console.log(`+ ${key} ← ${d.creator} · ${c.kind} · ${start.toFixed(1)}s · Wild Rift (${wrSource(d)}) · mouvement ${mv}${id ? ` · champion ${id.verdict} (${id.evidence})` : ''}`);
    done = true; break;
  }
  if (!done) console.warn(`! ${key} : aucun clip utilisable`);
}
// Champions qui OCCUPENT l'écran (vedette, n° 1 de chaque rôle, vedette du patch) : sans clip, ils passent en splash.
// Le dire en tête de log plutôt que le découvrir à la publication.
const bare = onScreen.filter((k) => !data[k]);
if (bare.length && !PRUNE) console.warn(`⛔ sans clip validé (repli splash) : ${bare.join(', ')} — relancer --champ=${bare.join(',')} ou chercher à la main`);
else if (!PRUNE) console.log(`clip téléchargé pour chaque champion à l'écran : ${onScreen.join(', ')} — téléchargé n'est PAS vérifié`);
if (PRUNE) for (const k of Object.keys(data)) if (!fs.existsSync(path.join(OUT_DIR, `${k}-creator.mp4`))) { delete data[k]; console.log(`- ${k} : fichier absent, repli splash`); }
// CI : un clip non vérifié n'est pas montré (src/fx/Video.tsx) ; le manifeste publié avec la release ne doit pas
// le créditer non plus (nexus-core construit « Clips by » depuis ce fichier).
const proofs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/clips-verified.json'), 'utf8')).clips;
const isVerified = (k) => !!(proofs[k] && data[k] && proofs[k].url === data[k].url && proofs[k].start === data[k].start && proofs[k].by && proofs[k].at && proofs[k].evidence);
if (PRUNE) for (const k of Object.keys(data)) if (!isVerified(k)) { delete data[k]; console.log(`- ${k} : non vérifié, repli splash et aucun crédit`); }
const unverified = onScreen.filter((k) => data[k] && !isVerified(k));
if (unverified.length) console.warn(`⛔ NON VÉRIFIÉS, repli splash au rendu : ${unverified.join(', ')} — planches dans out/clips-review/, vérification dans src/data/clips-verified.json`);
fs.writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n');
// Registre : toute chaîne utilisée y figure ; une nouvelle entre en `pending` (à prévenir avant les réseaux).
for (const [k, v] of Object.entries(data)) {
  const e = (registry.channels[v.channel] ||= { creator: v.creator, status: 'pending', notifiedAt: null, answeredAt: null, contact: null, note: null, champions: [] });
  if (!e.champions.includes(k)) e.champions.push(k);
}
fs.writeFileSync(REGISTRY, JSON.stringify(registry, null, 2) + '\n');
const pending = Object.values(registry.channels).filter((c) => c.status === 'pending').length;
if (pending) console.log(`⚠ ${pending} créateur(s) à prévenir (status pending, docs/creator-notice.md) : leurs vidéos ne partent pas sur les réseaux`);
console.log(`${Object.keys(data).length} clips dans src/data/clips-creators.json`);

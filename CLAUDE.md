# wrc-video — règles

- **Anglais uniquement** (décision d'Anthony, 2026-10-15) : aucune vidéo n'est publiée en français.
  Ne produire, ne traduire et ne rendre que la version EN — pas de composition FR, pas de dictionnaire
  de chaînes multilingue. Le français reste la langue des échanges avec Anthony, pas des vidéos.
- **La semaine de méta apparaît à l'écran** (intro + bandeau) : elle se calcule depuis
  `computedAt` de `tierlist-computed.json` (semaine lundi → dimanche), jamais depuis la date du rendu.
- Données : lues sur `origin/main` de `../nexus-core` par `scripts/sync-data.mjs`, jamais modifiées.
  L'arbre de travail de nexus-core peut être en retard ou sale : **toujours `git show origin/main:`**.
- Réseaux visés : TikTok, YouTube Shorts, Instagram Reels (9:16, 1080×1920, 30 i/s, 17 à 40 s).

## Les deux formats (`src/formats/<id>/`, liste dans `registry.ts`)

| id | sujet | données | durée |
|---|---|---|---|
| `meta-movers` | tier list de la semaine, tableau qui bouge, ▲/▼ | `tierlist.json` | 38 s |
| `patch` | buffs/nerfs/objets du patch, puis « did it work? » (avant → après) | `patch.json` | 24,5 s |

Trois autres formats (duel, hidden-pick, draft-report) ont été construits puis **retirés le 2026-10-15** :
Anthony ne les a pas jugés utiles. Ils restent dans l'historique git (commit `bb353f7`) ; ne pas les
reproposer sans demande explicite.

Chaque dossier contient `timeline.ts` (durées des scènes + repères sonores — **seule source des
timings**, lue par la composition, `cues.mts` et `export-voice.mts`), `voice.ts` (texte à dire,
par scène) et `index.tsx`. La bibliothèque d'effets vit dans `src/fx/` (cartes façon tier list du
site, tableau FLIP, sparkline, panneaux vidéo, chrome). Un nouveau format = un dossier + une ligne
dans `registry.ts` + une `Composition` dans `src/Root.tsx`.

## Chaîne de production (`npm run render` = 0 token, 0 appel IA)

`sync` (données + icônes/splashs CommunityDragon + aperçus Riot des sorts) → `clips` (clips de
créateurs, ci-dessous) → `cues` → `audio` (`scripts/synth-audio.mjs` : **bruitages seulement**,
synthétisés, aucun fichier sous droits) → `voice` (`out/<id>-voice.md`) → `render:all`.
Vérification visuelle sans rendu complet : `npx tsx scripts/stills.mts --format=<id>` →
planche-contact `out/stills/<id>-sheet.jpg`. Les fichiers lourds (cache yt-dlp, logs) vont sur
`/Volumes/T7/wrc-video-cache/`, jamais sur le disque natif.

## Version site : la release porte aussi de quoi publier sur wildriftcore.com (2026-10-21)

`render.yml` ajoute à chaque release, pour chaque format, `<id>.web.mp4` (720×1280, crf 24, ≤ 1,6 Mbit/s :
≈ 6 Mo pour 38 s contre ≈ 31 Mo pour le master), `<id>.jpg` (affiche, image à 1,5 s) et `<id>-chapters.json`
(`scripts/export-chapters.mts`, meta-movers et patch : instant de chaque scène et passages de chaque champion,
tirés de `timeline.ts`). Encodage : `scripts/site-encode.sh` (même commande en CI et sur le Mac). nexus-core
les publie (`scripts/publish-meta-movers-video.mjs --format=<id>`, workflow « Meta Movers Video » du lundi) sur
R2 : Meta Movers en tête de l'article hebdo, sur la tier list et sur les fiches des champions cités ; patch sur
/meta/, l'article du patch et la tier list. Le schéma `wrc.video-chapters/1` est un contrat : renommer une
scène ou retirer `champions[].moments` casse cette lecture côté site.

## Meta Movers : la nouveauté d'abord (30/12)

Ordre des scènes : intro → **list** (« On the move ») → les 5 rôles → board → outro. Les hausses et baisses sont la seule
nouveauté de la semaine et arrivaient à 31 s, alors que le visionnage moyen s'arrête entre 3 et 11 s. Trois règles qui vont avec :
- **image 0 = du jeu réel et le titre** : `CreatorPanel` de l'intro avec `delay={-30}` (Meta Movers et patch) ;
- **aucun texte utile sous y = 1440** (quart bas couvert par la légende TikTok/Reels/Shorts) : la raison du n° 1 était à 1700,
  elle est à 1310 ; seule la courbe reste en dessous. Phrase de repli « holds S+ on the current patch » masquée ;
- **aucune scène d'ouverture vide** : première ligne de la liste 4 images après la coupe (`ROW_DELAY`).

L'effet se lit par l'échéance nexus-core `meta-movers-ordre-lecture` ; sans gain, revenir à l'ordre d'avant.

## Son : bruitages seulement dans le master, musique dans les versions site et YouTube/Instagram (15/10, 21/10, 31/10)

Le master (`out/<id>.mp4`, TikTok) n'a aucune musique : `synth-audio.mjs` ne pose que les bruitages (impact
d'ouverture, whoosh, pops, ticks, montée, impact de fin) calés sur les repères de `timeline.ts`, et la musique
est ajoutée dans TikTok au moment de publier (bibliothèque de la plateforme, droits couverts). `--music` remet
l'ancienne bande-son synthétisée pour un essai, jamais pour une publication.

La **version site** (`<id>.web.mp4`) reçoit une musique sous les bruitages (demande d'Anthony, 21/10) : pistes
déposées dans la **pré-release `site-music`** (`<id>.mp3|wav|m4a` pour un format, `site.*` pour tous ;
jamais dans le dépôt, qui est public). `site-encode.sh` ramène la piste à `MUSIC_LUFS` (-21 par défaut), la
coupe à la durée (`MUSIC_START` pour sauter une intro), fondu de sortie 1,5 s, limiteur à -1 dB. Mesuré :
bruitages inchangés (-16,8 → -17,0 LUFS sur la chaîne seule), pic -0,6 dBFS. Le LUFS intégré du mixage BAISSE
(-18,3) alors qu'il y a plus de son : la porte de mesure ne comptait que les bruitages, les blancs remplis par la
musique entrent dans la moyenne — ce n'est pas une perte de niveau. Changer de piste = la redéposer dans
`site-music` puis relancer `render.yml` (et le workflow nexus-core « Meta Movers Video » hors lundi).
Piste en place depuis le 28/10 : `site.wav` = « Two Toned » (Suno), **déjà coupée à 21 s** (intro calme de
−32 à −20 LUFS sur 20 s, le corps du morceau tient de 21 à 63 s), donc sans `MUSIC_START` en CI. Original
complet (121 s) : `/Volumes/T7/wrc-video-cache/music/Two Toned.wav`.

**Version réseaux YouTube/Instagram** (`<id>.social.mp4`, décision d'Anthony du 31/10 : « Two Toned » libre de
droits) : produite par `site-encode.sh` dès qu'une piste existe, même mixage que la version site (fonction
`mix_filter`, une seule chaîne), **image du master copiée au bit près** (`-c:v copy`, 1080×1920), AAC 192k 48 kHz,
`moov` en tête. Le master `<id>.mp4` reste sans musique pour TikTok. Sans piste dans `site-music`, pas de
`.social.mp4` : nexus-core bloque alors YouTube et Instagram plutôt que d'envoyer le master muet.

**Couleur** : rendu Remotion en `--color-space=bt709` depuis le 31/10 (avant : `color_space` absent, transfert
`iec61966-2-1`). À vérifier sur chaque release par `ffprobe -show_entries stream=color_space,color_transfer`.

## Voix : synthèse TikTok, pas de TTS payant (décision du 2026-10-15)

La voix off est faite par **le text-to-speech gratuit de TikTok** au moment de publier. Pour chaque
vidéo, `out/<id>-voice.md` donne **scène par scène** l'instant (s), la durée et le texte à coller.
`voice.ts` porte des phrases courtes (≤ 4 s de parole par scène de 4 s) ; une phrase trop longue
pour sa scène se raccourcit dans `voice.ts`, on n'allonge pas la scène pour elle.

## Clips de créateurs (décision d'Anthony, 2026-10-15, précisée le 2026-10-27 puis le 2026-10-29)

**⛔ Fermé par défaut (2026-12-03)** : un clip n'est montré et crédité que s'il a une entrée dans
`src/data/clips-verified.json` (url + instant exacts, qui, quand, preuve) ; sinon splash. Les contrôles automatiques
ci-dessous lisent titre, tags et mouvement, **jamais le champion à l'écran** : « Smolder » a montré Akali, « Mordekaiser »
a montré Yone pris dans son ultime. **Qui valide (Anthony, 04/12 : « je te fais confiance pour les clips, si ce n'est pas bon je te le signale »)** :
une session Claude signe à sa place, sans rien lui demander. Un coup d'œil ne suffit pas (il a laissé passer les deux) :
`evidence` nomme un **signal lu à l'écran** qui désigne le champion joué (nom du sort dans la barre d'incantation, portrait
du HUD, nom du joueur égal à la chaîne). Pas de signal = illustration ou `--replace`. Le champion doit être **joué** dans
l'extrait, pas seulement visible ou nommé dans le titre. Un clip qu'Anthony signale faux est remplacé.

**Accord tacite** (29/10, remplace « réputé d'accord une fois prévenu » du 27/10) : on publie, on prévient le
créateur ensuite, on le **retire s'il refuse** (« de la pub gratuite, accepté à 99 % »). On reprend des
extraits de ses vidéos pour illustrer un champion, **à condition d'afficher le nom de la chaîne en
évidence** (`CreatorBadge`, « CLIP BY <chaîne> », jamais retiré ni réduit). Registre :
`src/data/creators.json` (`pending` → `notified` → `agreed` | `refused`), tenu par `fetch-clips.mjs` ;
message et processus : `docs/creator-notice.md`. Une chaîne `refused` n'est plus téléchargée et la
composition refuse ses clips (repli splash). Site et réseaux publient dès le rendu ; nexus-core ne bloque
que les chaînes `refused` (ou hors registre) et signale les `pending` « à prévenir après publication ». `scripts/fetch-clips.mjs` : index
`champion_videos.json` du site → repli recherche YouTube ; sonde audio pour trouver le passage le
plus fort (ebur128), télécharge 4 à 8 s en 1080p, **garde l'image entière au ratio de la source**
(16:9 → 1920×1080, Short → 1080×1920), sans son. Sorties : `public/clips/<key>-creator.mp4` +
`src/data/clips-creators.json` (chaîne, URL, instant, `source` = dimensions réelles).
**Le cadrage se fait dans `ClipPanel` (`src/fx/Video.tsx`)**, jamais à l'encodage : recadrage ≤ 25 % en
largeur (paysage) ou ≤ 40 % en hauteur (portrait), reste du panneau rempli par le clip flouté. Un
recadrage 9:16 au centre perdait le champion dès que la caméra du créateur n'était pas verrouillée
sur lui (retour d'Anthony, 2026-10-15). Changer le cadrage = re-rendre ; changer l'encodage =
`fetch-clips.mjs --reframe` (ré-encode depuis le cache du T7, sans re-télécharger).
**Contrôles obligatoires (06/11, retour d'Anthony : Smolder et Hwei en LoL PC, Braum en carte de build figée)** —
un clip n'est retenu que s'il passe les trois : (1) « Wild Rift » (ou wildrift, LoL mobile, 英雄联盟手游…) dans le
**titre, les tags ou le nom de la chaîne** — la description seule ne compte pas ; (2) le champion nommé dans le titre
ou les tags ; (3) du mouvement : médiane YDIF ≥ 0,8 (`--min-motion`, carte figée ≈ 0,1, jeu ≥ 1). Titres guide /
tier list / trailer / skin spotlight écartés (« build » ne l'est plus depuis le 03/12 ; recherche jusqu'à 25 min ;
`--champ=<k> --url=<vidéo> [--start=<s>]` pour un lien donné à la main). Un refus automatique entre dans `clips-rejected.json` ; le
résultat (`checks`) est stocké dans `clips-creators.json`, un clip sans `checks` repasse les contrôles. Planche
1 i/s de chaque clip retenu : `out/clips-review/<key>.jpg`. Le log finit par `✓ clip validé pour chaque champion à
l'écran` ou `⛔ sans clip validé` (vedette, n° 1 de chaque rôle, vedette du patch). **Plus d'aperçu de sort Riot
dans meta-movers** : le CDN `champion-abilities` est celui de LoL PC ; sans clip, c'est le splash. Les 403 de
yt-dlp viennent d'une version périmée : `brew upgrade yt-dlp` (2026.03 → 2026.10 le 06/11).
Chaînes exclues : Riot / Wild Rift officiel. Anthony juge les clips et demande des remplacements :
`--champ=<key> --replace` refait le choix. Repli automatique si aucun clip : splash en Ken Burns.

**Contrôle du champion joué (05/12, `scripts/clip-identity.mjs`, 0 IA)** : lit la **barre d'incantation** (nom du sort
centré au-dessus d'une barre à deux bords, seul texte lié au joueur qui tient la manette) par tesseract `eng` + `chi_sim`
(modèle dans `~/Library/Application Support/wrc-video/tessdata`, tessdata_fast ; absent → chinois ignoré) et la compare
aux noms de sorts de nexus-core (`champion-abilities.json` EN, `cn-library/heroes` CN). Verdicts : `reject` (sort d'un
AUTRE champion : le joueur est quelqu'un d'autre ; prime sur tout), `accept` (sort du champion seulement), `doubt` (rien
de lisible : spectateur, replay, joueur mort, erreur). `fetch-clips.mjs` l'applique aux champions à l'écran (≈ 30 s par
clip) : `reject` écarte le clip, le reste garde le clip **non vérifié** avec `identity` dans `clips-creators.json` (une
erreur n'est pas stockée, refaite au passage suivant). **Il ne signe jamais** : une session peut citer son signal dans
`evidence` après l'avoir vu. Banc : `node scripts/clip-identity.mjs --bench` (manifeste `scripts/clip-identity.bench.json`,
fichiers sur le T7 `clips-labeled/`, exit 1 si un faux est accepté ou un vrai rejeté). Mesuré le 05/12 : 0 faux accepté
sur 5 (Akali, Yone, Fizz, mème, joué contre), mais le rappel est bas (≈ 1 vrai sur 2 en `doubt` : Mordekaiser, Hwei,
Rammus spectateur) ; faux rejets corrigés : statut « Charmed » sur une barre de vie (noms FR retirés, largeur minimale de
barre), annonce « Rampage! » (liste `STOP`, trouvée sur le témoin Ezreal : le témoin n'est donc plus tout à fait neuf). Après
correction : 0 faux accepté, 0 vrai rejeté, 7 vrais sur 18 en `accept`. Un rejet faux = ajouter le texte à `STOP`, rejouer le banc.

**Ordre des champions = win rate de la voie (29/12)**, comme le podium du site depuis le 10/12 : cartes de chaque rôle,
vedette, n° 1 de l'intro et tableau (`byWr`, `sync-data.mjs`). Le score ne décide que du palier.

**Tout S+ doit avoir un clip signé AVANT le lundi (29/12)** : `node scripts/clips-status.mjs` (lecture seule, exit 1 s'il en
manque). Le Mac choisit à midi sur la tier list du moment, le rendu publié part le soir sur une plus récente : la vedette
change entre les deux. Rek'Sai et Orianna sont sorties en illustration le 28/12 alors que leurs clips étaient téléchargés,
jamais signés. Joué par `clips-weekly.sh` et par le `/travail-du-jour` de nexus-core. Signaux qui ont suffi le 29/12, quand
`clip-identity` rendait `doubt` : icônes du HUD comparées à celles de Tencent (`abilityIconPath` dans
`cn-library/heroes/<slug>.json` ; `public/spells/` porte les icônes PC, parfois différentes, ex. Q d'Orianna) ; nom chinois
du champion au-dessus du joueur ; barre d'incantation. `--url` prend souvent l'intro (menu) : donner `--start`.

## Droits

- Riot (« Legal Jibber Jabber ») : organique seulement, jamais de pub payante ; la mention fan-content
  de l'outro est un texte imposé, ne pas la reformuler. Aperçus de sorts = CDN officiel des pages
  champion, icônes/splashs = CommunityDragon.
- Le dépôt est **public** (rendu par GitHub Actions) : il ne versionne ni les clips, ni les images
  téléchargées, ni les sons générés (`.gitignore`) — seulement le code et les JSON de données.

## Format `champion-35s` — une vidéo par champion (chantier du 16/10, arbitrage de deux agents)

Décisions : `docs/second-brain/avis-video-guides-champion-2026-10-16.md` et
`debat-video-champion-2026-10-16-reponse.md` (nexus-core). **Pas de voix** : le texte à l'écran est le
script. Six scènes, 35 s (`src/formats/champion-35s/timeline.ts`) : hook 3 s · décision clé 5 s ·
build + sorts 7 s · exécution 10 s · plan + matchup 7 s · outro 3 s. Aperçus Riot des sorts seuls
(pas de clips de créateurs sur ce format). Mention Riot : ligne courte dans l'outro, notice complète
dans la description de chaque publication (politique § 6 : « conspicuously, e.g. on your website »).

Chaîne (0 appel IA ; les lignes s'écrivent en session) :
1. `npm run champions:sync [-- --slugs=a,b]` → `public/data/champions/<slug>.json` (faits, lus sur
   origin/main de nexus-core : build moteur, tier list, sorts, combos, plan, ledger des matchups ;
   **un champ français vaut absent**) + `src/data/champions-index.json` (versionné : lacunes par champion).
   Aperçus (≈ 1,7 Go) dans `public/clips-champ` → lien vers `/Volumes/T7/wrc-video-cache/clips-champ`.
2. `npm run champions:draft -- --slugs=…` → `src/data/champion-lines/<slug>.json` en `status: draft`
   (brouillon déterministe). Un agent le réécrit champ par champ (`docs/lines-brief.md`), `validated`.
   **Jamais `--force` sur un fichier validé** : c'est un travail éditorial versionné.
3. `npm run champions:validate` (budgets, langue, noms coupés, patch/hash périmés, décision clé
   dupliquée) puis `npm run champions:measure` (Chromium : lignes réellement rendues, Playwright de
   ../nexus-core — local seulement). Les deux doivent être verts avant tout rendu.
4. `npm run champions:audio` (une seule bande de bruitages pour tous), `npm run champions:stills --
   --slugs=…` (planche-contact sur le T7 = juge final de la lisibilité).
5. `npm run champions:render -- --slugs=…` → master 1080×1920 crf 18 + `.web.mp4` 720×1280 ≈ 1,5 Mbit/s
   + affiche, manifeste `renders/manifest.json` (hash, taille, durée). Sorties sur le T7. Mesuré : ≈ 80 s
   par champion sur ce Mac ; GitHub (4 vCPU) ≈ 2-3 min → matrice de lots, jamais 142 en séquence.
   Props = `scripts/champion-props.mjs` (données + lignes résolues en Node) : pas de fetch au rendu.

Le contrat des lignes vit dans `scripts/lines-contract.mjs` (budgets dérivés des largeurs mesurées :
`champions:measure --calibrate`). Changer une taille de police dans `index.tsx` = recalibrer et
mettre `STYLE` de `measure-lines.mjs` en phase.

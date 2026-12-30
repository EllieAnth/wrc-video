import React from 'react';
import { AbsoluteFill, Audio, Img, Sequence, staticFile, useCurrentFrame } from 'remotion';
import data from '../../data/tierlist.json';
import { BODY, C, ROLE_SUB, TITLE, pct, weekLabel } from '../../theme';
import { Background, Flash } from '../../fx/Background';
import { CountUp, GoldText, Kicker, RevealWords, useShine } from '../../fx/Text';
import { Outro, ProgressBar, SceneHead, TopBar, Watermark, DropBadge } from '../../fx/Chrome';
import { CardRow, MoveRow, TierBoard } from '../../fx/Card';
import { CreatorPanel } from '../../fx/Video';
import { Sparkline } from '../../fx/Sparkline';
import { ease, ramp, useSceneInOut, useSpring } from '../../fx/util';
import * as T from './timeline';

export const DURATION = T.TOTAL;
const week = weekLabel(data.week);
type Role = (typeof data.roles)[number];
// Par rôle aussi : un champion S+ dans deux rôles (Hwei mid et support) y a deux win rates.
const heroChamp = () => data.roles.find((r) => r.role === data.heroRole)?.splus.find((c) => c.key === data.hero);

// ── Tampon de semaine : la date doit dire « ce n'est pas la vidéo de la semaine dernière » (Anthony, 05/11) ──
// Lisible dès l'image 0 (pas d'opacité d'entrée) : claquement 1,15 → 1, balayage lumineux, halo qui pulse.
// Semaine à cheval sur deux mois (« DEC 28 – JAN 3 », 14 signes) : à 112 px elle sortait du cadre.
const STAMP_SIZE = Math.min(112, Math.floor(1230 / week.length));
const DateStamp: React.FC = () => {
  const f = useCurrentFrame();
  const slam = useSpring(0, { damping: 9, stiffness: 180 });
  const sweep = ramp(f, 8, 30);
  const pulse = 0.5 + 0.5 * Math.sin(f / 5);
  return (
    <div style={{ marginTop: 44, display: 'inline-block', position: 'relative', overflow: 'hidden', transform: `scale(${1.15 - slam * 0.15}) rotate(${(1 - slam) * -2}deg)`, padding: '16px 46px 20px', borderRadius: 26, background: `${C.bg0}e6`, border: `5px solid ${C.cyan}`, boxShadow: `0 0 ${30 + pulse * 40}px ${C.cyan}${pulse > 0.5 ? 'aa' : '66'}` }}>
      <div style={{ fontFamily: BODY, fontWeight: 800, fontSize: 34, color: C.cyan2, letterSpacing: 10, textTransform: 'uppercase' }}>This week</div>
      <div style={{ fontFamily: TITLE, fontWeight: 900, fontSize: STAMP_SIZE, lineHeight: 1.05, color: C.text, letterSpacing: 2, whiteSpace: 'nowrap' }}>{week.toUpperCase()}</div>
      <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent ${sweep * 140 - 30}%, #ffffff55 ${sweep * 140 - 15}%, transparent ${sweep * 140}%)`, pointerEvents: 'none' }} />
    </div>
  );
};

// ── Intro : clip du n° 1 plein cadre, titre doré, semaine ─────────────────────
const Intro: React.FC = () => {
  const f = useCurrentFrame();
  const hero = heroChamp();
  const titleIn = useSpring(0, { damping: 13 });
  const shine = useShine(16, 50);
  const sub = ramp(f, 24, 40);
  return (
    // Jeu ET titre lisibles dès l'image 0 (delay négatif = panneau déjà ouvert, 30/12 ; titre : accroche sans son, 01/11) : scène sans fondu d'entrée, titre sans opacité, flash léger.
    <AbsoluteFill style={useSceneInOut(T.INTRO, 0, 8)}>
      <CreatorPanel champ={data.hero} top={0} height={1920} delay={-30} durationFrames={T.INTRO} dim={0.45} badgeBottom={530} />
      <Flash at={2} strength={0.15} />
      <div style={{ position: 'absolute', top: 330, left: 0, right: 0, textAlign: 'center' }}>
        <Kicker delay={10}>Wild Rift · {data.rank}</Kicker>
        <div style={{ marginTop: 18, fontFamily: TITLE, fontWeight: 900, fontSize: 168, lineHeight: 1, transform: `scale(${0.9 + titleIn * 0.1})`, textShadow: '0 20px 60px #000' }}>
          <GoldText shine={shine}>TIER LIST</GoldText>
        </div>
        <DateStamp />
        <div style={{ marginTop: 22, fontFamily: BODY, fontWeight: 800, fontSize: 44, color: C.text, letterSpacing: 4, textShadow: '0 6px 30px #000' }}>Patch {data.patch}</div>
      </div>
      {hero && (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 300, textAlign: 'center', opacity: sub }}>
          <DropBadge delay={30} size={46}>#1</DropBadge>
          <div style={{ marginTop: 14, fontFamily: TITLE, fontWeight: 900, fontSize: 64, color: C.text, letterSpacing: 4, textShadow: '0 6px 30px #000' }}>{hero.name.toUpperCase()}</div>
          <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 32, color: C.up }}>{pct(hero.winRate)} <span style={{ color: C.muted }}>win rate · {hero.role}</span></div>
        </div>
      )}
    </AbsoluteFill>
  );
};

// ── Rôle : en-tête, clip du n° 1 (créateur Wild Rift, sinon splash), cartes S+, courbe de tendance ──
const RoleScene: React.FC<{ role: Role; index: number }> = ({ role, index }) => {
  const f = useCurrentFrame();
  const star = role.splus.find((c) => c.key === role.spotlight) || role.splus[0];
  const n = role.splus.length;
  const size = n <= 4 ? 185 : 160; // plus grand, la ligne de win rate passe sous la raison
  // Phrase de repli du site (« X holds S+ on the current patch… ») : n'apprend rien, on ne l'affiche pas.
  const reason = star.reason && !/holds S\+ on the current patch/i.test(star.reason) ? star.reason : null;
  // Raison avant la courbe, et au-dessus de y = 1440 : le quart bas est couvert par la légende TikTok/Reels/Shorts (30/12).
  const reasonIn = ramp(f, 40, 52);
  const sparkIn = ramp(f, 60, 72);
  return (
    <AbsoluteFill style={useSceneInOut(T.ROLE)}>
      <Watermark text={role.role} top={1500} />
      {/* Clip de créateur validé Wild Rift, sinon splash. Plus d'aperçu de sort Riot : ces vidéos viennent du CDN de
          LoL PC (Smolder, Meta Movers du 05/11, retour d'Anthony du 06/11). */}
      <CreatorPanel champ={role.spotlight || star.key} top={460} height={540} delay={0} durationFrames={T.ROLE} badgeBottom={50} />
      <SceneHead kicker={`${index + 1} / ${data.roles.length} · ${ROLE_SUB[role.role]}`} title={role.role} badge="S+" top={280} />
      <CardRow champs={role.splus} size={size} delay={T.CARD_DELAY} stagger={T.CARD_STAGGER} star={role.spotlight} top={1020} sweepAt={T.CARD_DELAY + 30} />
      <div style={{ position: 'absolute', left: 90, top: 1480, opacity: sparkIn, transform: `translateY(${(1 - sparkIn) * 30}px)` }}>
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 26, color: C.muted, letterSpacing: 4, textTransform: 'uppercase', marginBottom: 6 }}>{star.name} · win rate, last 30 days</div>
        <Sparkline spark={star.spark} champ={star.key} width={900} height={230} delay={64} drawFrames={36} palette={star.palette as [string, string] | null} showPortrait={false} />
      </div>
      {reason && (
        <div style={{ position: 'absolute', left: 90, right: 90, top: 1310, fontFamily: BODY, fontWeight: 600, fontSize: 28, lineHeight: 1.3, color: C.text, opacity: reasonIn, transform: `translateY(${(1 - reasonIn) * 20}px)`, background: '#05060dcc', border: `1px solid ${C.line}`, borderRadius: 16, padding: '12px 18px' }}>
          {reason.length > 150 ? reason.slice(0, 147).replace(/\s\S*$/, '') + '…' : reason}
        </div>
      )}
    </AbsoluteFill>
  );
};

// ── Tableau : la tier list du rôle qui a bougé, cartes qui se replacent ───────
const BoardScene: React.FC = () => {
  const f = useCurrentFrame();
  const b = data.board;
  const sub = ramp(f, 8, 20);
  const moved = b.moved.length;
  return (
    <AbsoluteFill style={useSceneInOut(T.BOARD)}>
      <div style={{ position: 'absolute', top: 290, left: 0, right: 0, textAlign: 'center' }}>
        <Kicker delay={0}>Week {week}</Kicker>
        <div style={{ marginTop: 10, fontFamily: TITLE, fontWeight: 900, fontSize: 96, lineHeight: 1 }}><RevealWords text={`${b.role} MOVED`} gold delay={2} stagger={5} /></div>
        <div style={{ marginTop: 14, fontFamily: BODY, fontWeight: 600, fontSize: 34, color: C.muted, opacity: sub }}>{moved} champion{moved > 1 ? 's' : ''} changed tier · S+ to B</div>
      </div>
      <div style={{ position: 'absolute', left: 90, top: 560 }}>
        <TierBoard rows={b.rows} fromRows={b.fromRows} delay={T.BOARD_GLIDE} travel={T.BOARD_TRAVEL} cell={88} gap={10} width={900} highlight={b.moved} />
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 300, textAlign: 'center', fontFamily: BODY, fontWeight: 700, fontSize: 30, color: C.gold2, letterSpacing: 4, textTransform: 'uppercase', opacity: ramp(f, T.BOARD_GLIDE + T.BOARD_TRAVEL, T.BOARD_GLIDE + T.BOARD_TRAVEL + 10) }}>
        ▲ rising · ▼ falling
      </div>
    </AbsoluteFill>
  );
};

// ── Liste : qui monte, qui descend (tous rôles) ───────────────────────────────
const ListScene: React.FC = () => {
  const f = useCurrentFrame();
  const sub = ramp(f, 6, 18);
  const label = (txt: string, col: string) => <div style={{ fontFamily: BODY, fontWeight: 800, fontSize: 32, color: col, letterSpacing: 6, textTransform: 'uppercase', margin: '8px 0 2px 8px', textShadow: `0 0 20px ${col}66` }}>{txt}</div>;
  return (
    <AbsoluteFill style={useSceneInOut(T.LIST)}>
      <div style={{ position: 'absolute', top: 245, left: 0, right: 0, textAlign: 'center' }}>
        <div style={{ fontFamily: TITLE, fontWeight: 900, fontSize: 108, lineHeight: 1 }}><RevealWords text="ON THE MOVE" gold delay={0} stagger={4} /></div>
        <div style={{ marginTop: 8, fontFamily: BODY, fontWeight: 600, fontSize: 34, color: C.muted, opacity: sub }}>Latest shifts · all roles</div>
      </div>
      <div style={{ position: 'absolute', top: 450, left: 90, right: 90, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {label('Rising', C.up)}
        {data.moves.ups.map((m, i) => <MoveRow key={m.key} c={m} delay={T.ROW_DELAY + i * T.ROW_STAGGER} up />)}
        <div style={{ height: 4 }} />
        {label('Falling', C.down)}
        {data.moves.downs.map((m, i) => <MoveRow key={m.key} c={m} delay={T.ROW_DELAY + T.DOWNS_OFFSET + i * T.ROW_STAGGER} up={false} />)}
      </div>
    </AbsoluteFill>
  );
};

export const MetaMovers: React.FC = () => {
  const f = useCurrentFrame();
  // L'accent du fond suit le champion à l'écran.
  const roleIdx = Math.floor((f - T.ROLES_START) / T.ROLE);
  const cur = f >= T.ROLES_START && roleIdx < data.roles.length ? data.roles[roleIdx] : null;
  const star = cur ? cur.splus.find((c) => c.key === cur.spotlight) : heroChamp();
  return (
    <AbsoluteFill style={{ backgroundColor: C.bg0 }}>
      <Audio src={staticFile('audio/meta-movers.wav')} />
      <Background accent={star?.palette?.[0]} accent2={star?.palette?.[1]} pulse={f >= T.BOARD_START || (f >= T.LIST_START && f < T.ROLES_START) ? 1 : 0} />
      <Sequence durationInFrames={T.INTRO}><Intro /></Sequence>
      <Sequence from={T.LIST_START} durationInFrames={T.LIST}><ListScene /></Sequence>
      {data.roles.map((role, i) => (
        <Sequence key={role.role} from={T.ROLES_START + i * T.ROLE} durationInFrames={T.ROLE}><RoleScene role={role} index={i} /></Sequence>
      ))}
      <Sequence from={T.BOARD_START} durationInFrames={T.BOARD}><BoardScene /></Sequence>
      <Sequence from={T.OUTRO_START} durationInFrames={T.OUTRO}><Outro cta="Full tier list with the reason for every tier" url="/en/tierlist" sub={`Updated every week · ${week}`} /></Sequence>
      <TopBar right={`Patch ${data.patch} · ${week.toUpperCase()}`} />
      <ProgressBar marks={T.timeline.scenes.map((s) => s.start)} />
    </AbsoluteFill>
  );
};

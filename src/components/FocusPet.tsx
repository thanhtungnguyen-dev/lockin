import { memo, useContext, useRef, useEffect, useId, useState, type RefObject } from 'react';
import { PetStyleContext } from '../lib/pet-context';
import { onVoiceSpeakingChange } from '../lib/voice';
import { PetAccessory } from './ProfileLayers';
import { Pause } from 'lucide-react';
import { useIsPresent } from 'motion/react';
import {
  getFocusPetLine, PET_DROP_MS, PET_IDLE_LINE_MS, resolveFocusPetMood,
  type FocusPetMood,
} from '../lib/focus-pet';
import type { AppLanguage } from '../lib/i18n';
import { useVfxFrame } from '../lib/vfx-react';
import { musicBus } from '../lib/music-bus';
import {
  computePetPose, createBlinkClock, createSpring, PET_SPRINGS, resolvePetExpression, stepBlink, stepSpring,
  type PetPose,
} from '../lib/pet-rig';
import { getMochiClayAssetUrl, resolveShopAssetBase } from '../lib/shop-assets';
import { playCollectSound } from '../lib/sound';

const PET_COOLDOWN_MS = 2500;
const PET_CHEER_LINES = {
  vi: ['Hehe~ ♥', 'Mochi thích lắm! ✨', 'Mềm xỉu luôn~', 'Cố lên nha! ★'],
  en: ['Hehe~ ♥', 'So squishy! ✨', 'Purr~ ♥', 'You got this! ★'],
} as const;

function resolveMochiClayAsset(mood: FocusPetMood, stage: string, skin: string): string {
  return getMochiClayAssetUrl(stage, skin, mood);
}

function resolveHaloTier(level: number): 0 | 1 | 2 | 3 {
  if (level >= 10) return 3;
  if (level >= 5) return 2;
  if (level >= 2) return 1;
  return 0;
}

/** Five-point star centred on (cx, cy) — used for celebration "star eyes". */
function starPath(cx: number, cy: number, r: number) {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    d += `${i === 0 ? 'M' : 'L'}${(cx + Math.cos(a) * rad).toFixed(2)} ${(cy + Math.sin(a) * rad).toFixed(2)}`;
  }
  return `${d}Z`;
}
const STAR_EYES = `${starPath(36, 47, 6.6)}${starPath(64, 47, 6.6)}`;

const RIG_MOODS = new Set<FocusPetMood>(['idle', 'watching', 'pause-hover', 'alert', 'celebrating', 'sleepy']);

/**
 * Drives Mochi's head / ears / tail / body springs and blinks from the shared VFX loop,
 * writing CSS custom properties on the pet root (no React re-render per frame).
 */
function usePetRig(
  root: RefObject<HTMLSpanElement | null>,
  enabled: boolean,
  beatSync: boolean,
  petPulseRef: RefObject<number>,
) {
  const state = useRef<{
    head: ReturnType<typeof createSpring>; rot: ReturnType<typeof createSpring>;
    earL: ReturnType<typeof createSpring>; earR: ReturnType<typeof createSpring>;
    tail: ReturnType<typeof createSpring>; body: ReturnType<typeof createSpring>;
    blink: ReturnType<typeof createBlinkClock> | null; pose: PetPose; last: Map<string, number>;
    lastPulse: number;
  } | null>(null);
  if (!state.current) {
    state.current = {
      head: createSpring(), rot: createSpring(), earL: createSpring(), earR: createSpring(),
      tail: createSpring(), body: createSpring(), blink: null,
      pose: { headY: 0, headRot: 0, earL: 0, earR: 0, tail: 0, bodySquash: 0, breath: 0 },
      last: new Map(),
      lastPulse: 0,
    };
  }
  useVfxFrame('pet', (f) => {
    const el = root.current;
    const st = state.current;
    if (!el || !st) return;
    if (petPulseRef.current && petPulseRef.current !== st.lastPulse) {
      st.lastPulse = petPulseRef.current;
      st.body.v -= 2.2;
      st.head.v += 26;
      st.earL.v -= 190;
      st.earR.v += 190;
      st.tail.v += 140;
    }
    const now = f.now;
    st.blink ??= createBlinkClock(now, Math.random);
    const m = musicBus.frame;
    const music = beatSync && musicBus.active && musicBus.intensity > 0 && m.awake > 0.3;
    computePetPose({
      t: now / 1000, pulse: m.pulse, beatPhase: m.beatPhase, bpm: m.bpm, bass: m.bass, mid: m.mid,
      trebleHit: m.trebleHit, loudness: m.loudness, music, intensity: music ? musicBus.intensity : 0,
    }, st.pose);
    const dt = f.dt;
    stepSpring(st.head, st.pose.headY, dt, PET_SPRINGS.head);
    stepSpring(st.rot, st.pose.headRot, dt, PET_SPRINGS.head);
    stepSpring(st.earL, st.pose.earL, dt, PET_SPRINGS.ear);
    stepSpring(st.earR, st.pose.earR, dt, PET_SPRINGS.ear);
    stepSpring(st.tail, st.pose.tail, dt, PET_SPRINGS.tail);
    stepSpring(st.body, st.pose.bodySquash, dt, PET_SPRINGS.body);
    const open = stepBlink(st.blink, now, Math.random);
    const write = (name: string, v: number, unit: string, prec: number) => {
      const q = Math.round(v * prec) / prec;
      if (st.last.get(name) === q) return;
      st.last.set(name, q);
      el.style.setProperty(name, unit ? q + unit : String(q));
    };
    write('--pet-head-y', st.head.x, 'px', 20);
    write('--pet-head-rot', st.rot.x, 'deg', 20);
    write('--pet-ear-l', st.earL.x, 'deg', 10);
    write('--pet-ear-r', st.earR.x, 'deg', 10);
    write('--pet-tail', st.tail.x, 'deg', 10);
    write('--pet-squash', st.body.x, '', 500);
    write('--pet-blink', Math.max(0.08, open), '', 50);
    write('--pet-bass', music ? m.bass : 0, '', 50);
  }, enabled);
}

interface FocusPetProps {
  mood: FocusPetMood;
  language: AppLanguage;
  still?: boolean;
  lineIndex?: number;
  showBubble?: boolean;
  /** Mochi sits on a running focus session (determined brows). */
  focusing?: boolean;
  /** Optional pre-start idle greeting line override (suppressed in exam mode). */
  greeting?: string;
  /** Optional callback fired when user pets Mochi. */
  onPet?: () => void;
}

export const FocusPet = memo(function FocusPet({
  mood, language, still = false, lineIndex = 0, showBubble = true, focusing = false, greeting, onPet,
}: FocusPetProps) {
  const style=useContext(PetStyleContext);
  const reducedMotion = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
  still=still || style.still || style.exam || reducedMotion;
  const rootRef=useRef<HTMLSpanElement>(null);
  const petPulseRef=useRef(0);
  const lastPetAtRef=useRef(0);
  const petTimerRef=useRef<number>(0);
  const rigLive=!still && RIG_MOODS.has(mood);
  usePetRig(rootRef, rigLive, style.beatSync, petPulseRef);
  const expression=resolvePetExpression({ mood, stage: style.stage, focusing });
  const gaze=useRef<SVGGElement>(null);
  const [speaking,setSpeaking]=useState(false);
  const [clayLoaded,setClayLoaded]=useState(false);
  const [petted,setPetted]=useState(false);
  const [petLine,setPetLine]=useState<string | null>(null);
  const claySrc=resolveMochiClayAsset(mood, style.stage, style.skin);
  const haloTier=resolveHaloTier(style.level);
  const interactive=!still && !style.exam && !reducedMotion;

  useEffect(()=>onVoiceSpeakingChange(setSpeaking),[]);
  useEffect(()=>{
    if(typeof Image==='undefined') return;
    const base=`${resolveShopAssetBase()}mochi-3d/`;
    for(const f of ['mochi-base-warm.webp','mochi-base-angry.webp','mochi-base-curious.webp','mochi-base-mint.webp','mochi-headphones.webp','mochi-patrol-bino.webp']){
      const img=new Image();
      img.decoding='async';
      img.src=`${base}${f}`;
    }
  },[]);
  useEffect(()=>()=>{
    if(petTimerRef.current) window.clearTimeout(petTimerRef.current);
  },[]);
  useEffect(()=>{
    const g=gaze.current;
    const root=rootRef.current;
    if(!root || still) return;
    let frame=0, x=0, y=0;
    const move=(e:PointerEvent)=>{
      x=e.clientX;y=e.clientY;
      if(frame) return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const box=root.getBoundingClientRect();
        if(!box.width || !box.height) return;
        const dx=Math.max(-3,Math.min(3,(x-box.left-box.width/2)/30));
        const dy=Math.max(-2,Math.min(2,(y-box.top-box.height/2)/32));
        if(g) g.style.translate=dx+'px '+dy+'px';
        const nx=Math.max(-1,Math.min(1,(x-box.left-box.width/2)/180));
        const ny=Math.max(-1,Math.min(1,(y-box.top-box.height/2)/180));
        root.style.setProperty('--pet-tilt-x',`${(-ny*7.5).toFixed(2)}deg`);
        root.style.setProperty('--pet-tilt-y',`${(nx*9.5).toFixed(2)}deg`);
        root.style.setProperty('--pet-sheen-x',`${(50+nx*30).toFixed(1)}%`);
        root.style.setProperty('--pet-sheen-y',`${(30+ny*24).toFixed(1)}%`);
        root.style.setProperty('--pet-rim-x',`${(50-nx*34).toFixed(1)}%`);
        root.style.setProperty('--pet-rim-y',`${(72-ny*20).toFixed(1)}%`);
      });
    };
    window.addEventListener('pointermove',move,{passive:true});
    return ()=>{
      window.removeEventListener('pointermove',move);
      cancelAnimationFrame(frame);
      if(g) g.style.translate='';
      root.style.removeProperty('--pet-tilt-x');
      root.style.removeProperty('--pet-tilt-y');
      root.style.removeProperty('--pet-sheen-x');
      root.style.removeProperty('--pet-sheen-y');
      root.style.removeProperty('--pet-rim-x');
      root.style.removeProperty('--pet-rim-y');
    };
  },[still,mood]);

  function handlePet() {
    if (!interactive) return;
    const now = Date.now();
    if (now - lastPetAtRef.current < PET_COOLDOWN_MS) return;
    lastPetAtRef.current = now;
    petPulseRef.current += 1;
    setPetted(true);
    const pool = PET_CHEER_LINES[language === 'en' ? 'en' : 'vi'];
    setPetLine(pool[petPulseRef.current % pool.length]);
    playCollectSound('pop');
    onPet?.();
    if (petTimerRef.current) window.clearTimeout(petTimerRef.current);
    petTimerRef.current = window.setTimeout(() => {
      setPetted(false);
      setPetLine(null);
    }, 1700);
  }

  const id = useId();
  const fur = `${id}-fur`;
  const tail = `${id}-tail`;
  const wide = mood === 'dropping' || (mood === 'pause-hover' && lineIndex % 3 === 0);
  const squint = mood === 'pause-hover' && !wide;
  const sleepy = mood === 'sleepy';
  const joy = mood === 'celebrating' || petted;
  const alert = mood === 'alert';
  const baseLine = showBubble && !style.exam
    ? (greeting && mood === 'idle' ? greeting : getFocusPetLine(mood, language, lineIndex))
    : undefined;
  const line = petLine ?? baseLine;
  // When 3D Clay headphones WebP is loaded, avoid rendering duplicate 2D SVG headphones on top.
  const overlaySkin = clayLoaded && style.skin === 'phones' ? '' : style.skin;

  return (
    <span
      ref={rootRef}
      className="focus-pet"
      data-testid="focus-pet"
      data-mood={mood}
      data-rig={rigLive ? 'live' : 'off'}
      data-expression={expression}
      data-ending={style.ending}
      data-stage={style.stage}
      data-level={style.level}
      data-still={still}
      data-clay-loaded={clayLoaded ? 'true' : 'false'}
      data-interactive={interactive ? 'true' : 'false'}
      data-petted={petted ? 'true' : 'false'}
      data-halo-tier={haloTier}
      onClick={interactive ? handlePet : undefined}
      aria-hidden="true"
    >
      {line && <span key={line} className={petLine ? 'focus-pet-bubble is-petted' : 'focus-pet-bubble'}>{line}</span>}
      {haloTier > 0 && <span className="focus-pet-halo" data-tier={haloTier} aria-hidden="true" />}
      <span className="focus-pet-ao-shadow" aria-hidden="true" />
      <span className="focus-pet-stage">
        <span className="focus-pet-clay-wrap" aria-hidden="true">
          <img
            className="focus-pet-clay-img"
            src={claySrc}
            alt=""
            decoding="async"
            draggable={false}
            onLoad={() => setClayLoaded(true)}
            onError={() => setClayLoaded(false)}
          />
          <span className="focus-pet-rim-sheen" />
        </span>
        <svg className="focus-pet-art" viewBox="0 0 104 92" fill="none" focusable="false">
        <defs>
          <linearGradient id={fur} x1="31" y1="20" x2="73" y2="90" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff6ce" />
            <stop offset="0.58" stopColor="#ffc183" />
            <stop offset="1" stopColor="#ec8766" />
          </linearGradient>
          <linearGradient id={tail} x1="95" y1="48" x2="68" y2="82" gradientUnits="userSpaceOnUse">
            <stop stopColor="#fff5d8" />
            <stop offset="0.4" stopColor="#ffc187" />
            <stop offset="1" stopColor="#e58365" />
          </linearGradient>
        </defs>
        <ellipse className="focus-pet-svg-shadow" cx="49" cy="86" rx="32" ry="4" fill="#442342" opacity=".18" />
        <PetAccessory skin={overlaySkin} layer="back" />
        <path className="focus-pet-tail focus-pet-svg-base" d="M63 80c11 5 32 0 37-13 4-9-3-18-10-22 1 13-9 15-15 18-8 4-11 9-12 17Z"
          fill={`url(#${tail})`} stroke="#8d5048" strokeWidth="1.7" strokeLinejoin="round" />
        <path className="focus-pet-body focus-pet-svg-base" d="M29 71c1-9 9-13 19-13 11 0 18 6 19 13l2 9c0 5-6 6-10 6H36c-6 0-10-3-9-7Z"
          fill={`url(#${fur})`} stroke="#8d5048" strokeWidth="1.7" />
        <ellipse className="focus-pet-svg-base" cx="48" cy="75" rx="13" ry="9" fill="#fff1d6" />
        <g className="focus-pet-head">
          <path className="focus-pet-svg-base" d="M22 43 17 13q0-5 5-4c10 2 20 9 24 15l9 1C62 16 69 10 79 8q5-1 5 5l-3 30c9 14 0 28-13 32-10 4-29 4-39-1C16 69 12 56 22 43Z"
            fill={`url(#${fur})`} stroke="#8d5048" strokeWidth="2" strokeLinejoin="round" />
          <g className="mochi-ears focus-pet-svg-base" fill="#f48995">
            <path className="mochi-ear-l" d="m24 17 3 17c3-4 8-6 11-7-4-5-9-8-14-10Z" />
            <path className="mochi-ear-r" d="M77 16l-4 18-11-7c5-6 10-10 15-11Z" />
          </g>
          <path className="focus-pet-svg-base" d="M20 58c4-5 11-7 17-3 4 3 7 6 13 6s9-3 13-6c6-4 13-2 18 3-3 13-14 17-31 17s-27-5-30-17Z" fill="#fff1da" />
          <path className="focus-pet-svg-base" d="M43 29q7-5 14-1M47 33q4-2 8-1" stroke="#fff0c8" strokeWidth="2.2" strokeLinecap="round" />
          {/* 2D fallback face: hidden via CSS when data-clay-loaded="true" so the 3D Clay face never double-renders */}
          <g className="focus-pet-svg-face">
            <ellipse cx="29" cy="58" rx="6.5" ry="3.5" fill="#ef8d9e" opacity=".77" />
            <ellipse cx="71" cy="58" rx="6.5" ry="3.5" fill="#ef8d9e" opacity=".77" />
            {joy ? (
              <path className="focus-pet-stars" d={STAR_EYES} fill="#fcd361" stroke="#b7791f" strokeWidth="1.1" strokeLinejoin="round" />
            ) : sleepy || squint ? (
              <path d={sleepy
                ? 'M30 50q6 6 12 0m16 0q6 6 12 0' : 'm30 48 12 2m16 0 12-2'}
                stroke="#4b2c3a" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <g className="focus-pet-eyes">
                <g className="focus-pet-gaze" ref={gaze}>
                  <ellipse cx="36" cy="47" rx={wide ? 6.4 : 5.1} ry={wide ? 7.5 : 6.5} fill="#4b2c3a" />
                  <ellipse cx="64" cy="47" rx={wide ? 6.4 : 5.1} ry={wide ? 7.5 : 6.5} fill="#4b2c3a" />
                  <circle cx="34.5" cy="44.5" r="2.1" fill="#fff9ec" />
                  <circle cx="62.5" cy="44.5" r="2.1" fill="#fff9ec" />
                  <circle cx="38" cy="50" r="1" fill="#ffc2aa" />
                  <circle cx="66" cy="50" r="1" fill="#ffc2aa" />
                </g>
              </g>
            )}
            {alert && <path d="m30 39 10 3m20 0 10-3" stroke="#8d5048" strokeWidth="2.5" strokeLinecap="round" />}
            {expression === 'determined' && !alert && (
              <path className="focus-pet-brows" d="m30 38 10 2.4m20 0 10-2.4" stroke="#8d5048" strokeWidth="2.2" strokeLinecap="round" opacity=".85" />
            )}
            <path d="M47 55q3-3 6 0-2 4-3 4t-3-4Z" fill="#713a45" />
            {wide || joy || speaking ? (
              <ellipse className={speaking?"mochi-speaking":undefined} cx="50" cy="64" rx={joy ? 4.8 : 3.5} ry="3.9" fill="#9b4256" />
            ) : (
              <path d={alert || squint ? 'M46 64h8' : 'M43 61q4 6 7 0 3 6 7 0'}
                stroke="#713a45" strokeWidth="1.7" strokeLinecap="round" />
            )}
            {style.stage==='worried' && <path d="m28 39 13-4m17 0 12 4" stroke="#904b39" strokeWidth="3"/>}
          </g>
          {/* Clean expression FX + anchored accessories kept visible over 3D Clay Mochi */}
          {mood === 'pause-hover' && <path className="focus-pet-sweat" d="M87 37c0 0-7 9-7 14a7 7 0 0 0 14 0c0-5-7-14-7-14Z"
            fill="#a1f2ff" stroke="#417c98" strokeWidth="1.4" />}
          <PetAccessory skin={overlaySkin} layer="head" />
          {style.stage==='red' && <path d="M25 54q-8 12 0 11 7 0 0-11Zm47 0q-8 12 0 11 7 0 0-11Z" fill="#89deff"/>}
          {style.stage==='watch' && <text x="81" y="33" fontSize="17">◷</text>}
        </g>
        {mood === 'dropping' ? (
          <path className="focus-pet-svg-base" d="M29 77q-8-5-13-15c-3-7 4-10 8-4l11 11m31 7q8-5 13-15c3-7-4-10-8-4L60 68"
            fill="#ffd59c" stroke="#8d5048" strokeWidth="1.7" strokeLinecap="round" />
        ) : (
          <path className="focus-pet-svg-base" d="M34 76c-7 0-10 8-5 9h10c5-1 2-9-5-9Zm27 0c-7 0-10 8-5 9h10c5-1 2-9-5-9Z"
            fill="#fff1d6" stroke="#8d5048" strokeWidth="1.5" />
        )}
        <PetAccessory skin={overlaySkin} layer="torso" />
        {joy && <path className="focus-pet-joy-stars" d="m12 28 2 4 4 2-4 2-2 4-2-4-4-2 4-2Zm80-5 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fcd361" />}
        {(mood === 'idle' || mood === 'watching') && (
          <g className="focus-pet-notes" aria-hidden="true">
            <path d="M87 22v-9l6-2v7m-6 4a2.2 2.2 0 1 1-2.2-2.2 2.2 2.2 0 0 1 2.2 2.2Zm6-4a2.2 2.2 0 1 1-2.2-2.2 2.2 2.2 0 0 1 2.2 2.2Z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
        </svg>
      </span>
      {petted && (
        <span className="focus-pet-pet-sparkles" aria-hidden="true">
          <i /><i /><i /><i />
        </span>
      )}
      {sleepy && <span className="focus-pet-zzz">Zzz</span>}
      {mood === 'poof' && <span className="focus-pet-puff" />}
    </span>
  );
});

interface PerchedFocusPetProps {
  language: AppLanguage;
  still: boolean;
  onBreak: boolean;
  alert: boolean;
  pauseHovered?: boolean;
  pauseFocused?: boolean;
  pauseLine?: number;
}

export const PerchedFocusPet = memo(function PerchedFocusPet({
  language, still, onBreak, alert, pauseHovered, pauseFocused, pauseLine = 0,
}: PerchedFocusPetProps) {
  const present = useIsPresent();
  const [landed, setLanded] = useState(still || onBreak);
  const [idleLine, setIdleLine] = useState(0);
  const pausedReaction = pauseHovered || pauseFocused;
  const settled = still || landed;

  useEffect(() => {
    if (settled || onBreak || !present) return;
    const timer = window.setTimeout(() => setLanded(true), PET_DROP_MS);
    return () => window.clearTimeout(timer);
  }, [settled, onBreak, present]);

  useEffect(() => {
    if (!present || !settled || pausedReaction || onBreak || alert) return;
    const timer = window.setInterval(() => setIdleLine((line) => (line + 1) % 3), PET_IDLE_LINE_MS);
    return () => window.clearInterval(timer);
  }, [present, settled, pausedReaction, onBreak, alert]);

  const mood = resolveFocusPetMood({
    active: true, onBreak, alert, leaving: !present, landed: settled,
    pauseHovered, pauseFocused, idleLine,
  });
  if (!mood || (!present && still)) return null;
  return <FocusPet mood={mood} language={language} still={still} focusing={!onBreak}
    lineIndex={mood === 'pause-hover' ? pauseLine : idleLine} />;
});

interface FocusPauseControlProps extends Pick<PerchedFocusPetProps, 'language' | 'still' | 'onBreak' | 'alert'> {
  petEnabled: boolean;
  label: string;
  onPause: () => void;
}

export function FocusPauseControl({ petEnabled, label, onPause, ...pet }: FocusPauseControlProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [reaction, setReaction] = useState(-1);

  function beginReaction() {
    if (!hovered && !focused) setReaction((previous) => previous + 1);
  }

  return (
    <span className="focus-pet-perch">
      {petEnabled && (
        <PerchedFocusPet {...pet} pauseHovered={hovered} pauseFocused={focused}
          pauseLine={Math.max(0, reaction)} />
      )}
      <button type="button" className="btn focus-main-btn" data-testid="focus-pause-btn"
        onClick={onPause}
        onMouseEnter={() => { beginReaction(); setHovered(true); }}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => { beginReaction(); setFocused(true); }}
        onBlur={() => setFocused(false)}
      >
        <Pause size={16} strokeWidth={2.1} aria-hidden="true" />
        <span>{label}</span>
      </button>
    </span>
  );
}

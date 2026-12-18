import { useId, type ReactNode } from "react";
import { getShop3dAssetUrl } from "../lib/shop-assets";
import "../styles/collection.css";
import "../styles/shop-premium.css";

/*
 * Collection artwork: avatar frames, profile effects, Mochi accessories and supplies.
 *
 * Material language ("display case", v1.3): metal and glass instead of flat fills with heavy dark
 * outlines. Each piece uses multi-stop metallic gradients, a specular highlight, a soft bloom and
 * thin light rims. Moving parts carry class names (af-*, pe-*) that CSS animates only where motion
 * is allowed (collection.css / focus-pet.css).
 */

const useUid = () => useId().replace(/:/g, "");

/** Brushed-metal gradient stops, light -> shadow -> light, for rings and trims. */
function MetalStops({ tone }: { tone: "gold" | "rose" | "titanium" | "silver" }) {
  const s = {
    gold: ["#fff6d1", "#ffd56e", "#c98a24", "#ffe7a1", "#9a5a10"],
    rose: ["#fff0f4", "#f6b3c4", "#c46d86", "#ffd8e2", "#9c4d65"],
    titanium: ["#f0fbff", "#9fb8d0", "#46586e", "#c6dcef", "#2f3d50"],
    silver: ["#ffffff", "#d7dde6", "#8a93a3", "#eef1f6", "#6b7484"],
  }[tone];
  return (
    <>
      <stop offset="0%" stopColor={s[0]} />
      <stop offset="28%" stopColor={s[1]} />
      <stop offset="52%" stopColor={s[2]} />
      <stop offset="74%" stopColor={s[3]} />
      <stop offset="100%" stopColor={s[4]} />
    </>
  );
}

/** Top-left specular glint on a 100x100 ring. */
const RingGlint = ({ r = 45.5, width = 1.3, opacity = 0.85 }: { r?: number; width?: number; opacity?: number }) => {
  const a0 = (-160 * Math.PI) / 180;
  const a1 = (-112 * Math.PI) / 180;
  const p = (a: number) => `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  return (
    <path
      d={`M${p(a0)} A${r} ${r} 0 0 1 ${p(a1)}`}
      stroke="#ffffff"
      strokeOpacity={opacity}
      strokeWidth={width}
      strokeLinecap="round"
      fill="none"
    />
  );
};

/* ============================================================================================== */
/* Avatar frames (100 x 100, avatar disc r~36 centred at 50,50)                                    */
/* ============================================================================================== */

export function AvatarFrameOverlay({
  frame,
  className = "",
  size = "full",
  quiet = false,
}: {
  frame?: string;
  className?: string;
  size?: "mini" | "full";
  quiet?: boolean;
}) {
  const src = getShop3dAssetUrl("frame", frame);
  if (!src || !frame) return null;
  const isMini = size === "mini";
  return (
    <span
      className={`avatar-frame-overlay af-overlay-${frame}${isMini ? " is-mini" : ""}${className ? ` ${className}` : ""}`}
      data-frame={frame}
      data-size={size}
      data-quiet={quiet ? "true" : "false"}
      aria-hidden="true"
    >
      <span className="af-nitro-ring" />
      {frame === "cyber" && <span className="af-nitro-arc" />}
      {!isMini && frame === "solar" && (
        <>
          <span className="af-nitro-spark af-s1" />
          <span className="af-nitro-spark af-s2" />
          <span className="af-nitro-spark af-s3" />
          <span className="af-nitro-spark af-s4" />
        </>
      )}
      {!isMini && frame === "sakura" && (
        <>
          <span className="af-nitro-petal af-p1" />
          <span className="af-nitro-petal af-p2" />
          <span className="af-nitro-petal af-p3" />
          <span className="af-nitro-petal af-p4" />
        </>
      )}
      {!isMini && (frame === "ears" || frame === "grad" || frame === "cyber") && (
        <>
          <span className="af-nitro-glint af-g1" />
          <span className="af-nitro-glint af-g2" />
          <span className="af-nitro-glint af-g3" />
        </>
      )}
      <img
        src={src}
        alt=""
        aria-hidden="true"
        width={64}
        height={64}
        decoding="async"
        className="avatar-frame-3d"
      />
    </span>
  );
}

export function AvatarFrame({ frame }: { frame?: string }) {
  const uid = useUid();
  if (!frame) return null;
  const webpSrc = getShop3dAssetUrl("frame", frame);
  if (webpSrc) {
    return (
      <g pointerEvents="none" className={`avatar-frame af-${frame}`}>
        {frame === "solar" && (
          <g className="af-corona" opacity="0.72">
            <circle cx="50" cy="50" r="47.5" stroke="#ffd56e" strokeWidth="1.2" strokeDasharray="6 10" fill="none" />
            <circle cx="50" cy="4" r="1.8" fill="#fff3b0" />
            <circle cx="96" cy="50" r="1.5" fill="#ff9f43" />
            <circle cx="50" cy="96" r="1.8" fill="#fff3b0" />
            <circle cx="4" cy="50" r="1.5" fill="#ff9f43" />
          </g>
        )}
        {frame === "cyber" && (
          <g className="af-spin" opacity="0.78">
            <path d="M26 9 A48 48 0 0 1 74 9" stroke="#3fe0ff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
            <path d="M74 91 A48 48 0 0 1 26 91" stroke="#a78bfa" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          </g>
        )}
        {frame === "sakura" && (
          <g className="af-corona" opacity="0.78">
            <ellipse cx="14" cy="24" rx="2.6" ry="1.4" fill="#ffc6e0" transform="rotate(-25 14 24)" />
            <ellipse cx="86" cy="26" rx="2.4" ry="1.3" fill="#ff9fd2" transform="rotate(35 86 26)" />
            <ellipse cx="82" cy="80" rx="2.5" ry="1.3" fill="#ffd8e8" transform="rotate(-40 82 80)" />
          </g>
        )}
        {(frame === "ears" || frame === "grad") && (
          <g className="pe-twinkle" opacity="0.82">
            <path d="M16 14 L17.2 17 L20 18 L17.2 19 L16 22 L14.8 19 L12 18 L14.8 17 Z" fill={frame === "grad" ? "#ffe39a" : "#8ffcef"} />
            <path d="M84 80 L85 82.5 L87.5 83.5 L85 84.5 L84 87 L83 84.5 L80.5 83.5 L83 82.5 Z" fill={frame === "grad" ? "#ffd56e" : "#f472b6"} />
          </g>
        )}
        <image
          href={webpSrc}
          x="-11"
          y="-11"
          width="122"
          height="122"
          preserveAspectRatio="xMidYMid meet"
        />
      </g>
    );
  }
  const id = (k: string) => `${uid}-${k}`;
  const url = (k: string) => `url(#${id(k)})`;

  const bloom = (color: string, strength = 0.32) => (
    <>
      <defs>
        <radialGradient id={id("bloom")} cx="50%" cy="50%" r="50%">
          <stop offset="70%" stopColor={color} stopOpacity="0" />
          <stop offset="88%" stopColor={color} stopOpacity={strength} />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={url("bloom")} />
    </>
  );

  let body: ReactNode = null;

  if (frame === "solar") {
    const flames = Array.from({ length: 16 }, (_, i) => i);
    body = (
      <>
        {bloom("#ff8a3d", 0.42)}
        <defs>
          <linearGradient id={id("metal")} x1="8" y1="8" x2="92" y2="92" gradientUnits="userSpaceOnUse">
            <MetalStops tone="gold" />
          </linearGradient>
          <linearGradient id={id("flame")} x1="0" y1="7" x2="0" y2="-4" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffe08a" />
            <stop offset="45%" stopColor="#ff8c32" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#ff3d5a" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={id("sun")} cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="45%" stopColor="#ffe39a" />
            <stop offset="100%" stopColor="#e07a10" />
          </radialGradient>
        </defs>
        <g className="af-corona">
          {flames.map((i) => (
            <g key={i} transform={`rotate(${i * 22.5} 50 50) translate(50 0)`}>
              <path
                d={i % 2 === 0 ? "M-3.4 7 Q-2.6 1 0 -4 Q2.6 1 3.4 7 Z" : "M-2.4 7 Q-1.8 3 0 -0.5 Q1.8 3 2.4 7 Z"}
                fill={url("flame")}
              />
            </g>
          ))}
        </g>
        <circle cx="50" cy="50" r="45.4" stroke="#7a3b05" strokeOpacity="0.45" strokeWidth="5.4" />
        <circle cx="50" cy="50" r="45.4" stroke={url("metal")} strokeWidth="4.2" />
        <circle cx="50" cy="50" r="43" stroke="#fff3c4" strokeOpacity="0.55" strokeWidth="0.6" />
        <circle cx="50" cy="50" r="47.6" stroke="#ffd56e" strokeOpacity="0.5" strokeWidth="0.5" />
        <RingGlint r={45.4} width={1.4} />
        <g transform="translate(50 4.6)">
          <path d="M0 -4.6 4.6 0 0 4.6 -4.6 0Z" fill={url("sun")} stroke="#fff7d6" strokeWidth="0.6" />
          <path d="M-1.4 -1.6 0 -3.2 1.4 -1.6" stroke="#ffffff" strokeWidth="0.7" strokeLinecap="round" fill="none" />
        </g>
      </>
    );
  } else if (frame === "cyber") {
    body = (
      <>
        {bloom("#3fe0ff", 0.3)}
        <defs>
          <linearGradient id={id("metal")} x1="10" y1="6" x2="90" y2="94" gradientUnits="userSpaceOnUse">
            <MetalStops tone="titanium" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45.5" stroke="#0b1424" strokeOpacity="0.6" strokeWidth="4.4" />
        <circle cx="50" cy="50" r="45.5" stroke={url("metal")} strokeWidth="3.1" />
        <circle cx="50" cy="50" r="42.4" stroke="#7fe9ff" strokeOpacity="0.35" strokeWidth="0.7" strokeDasharray="1.2 2.6" />
        <g className="af-spin">
          {[0, 90, 180, 270].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 50 50)`}>
              <path d="M28.9 8.4 A48.6 48.6 0 0 1 71.1 8.4" stroke="#3fe0ff" strokeOpacity="0.28" strokeWidth="3.6" strokeLinecap="round" />
              <path d="M28.9 8.4 A48.6 48.6 0 0 1 71.1 8.4" stroke="#b6f6ff" strokeWidth="1.2" strokeLinecap="round" />
            </g>
          ))}
        </g>
        {[45, 135, 225, 315].map((deg) => (
          <g key={deg} transform={`rotate(${deg} 50 50) translate(50 4.5)`}>
            <path d="M0 -3 2.6 -1.5 2.6 1.5 0 3 -2.6 1.5 -2.6 -1.5Z" fill="#132235" stroke="#9fe8ff" strokeWidth="0.7" />
            <circle r="1.1" fill="#d8fbff" />
          </g>
        ))}
        <RingGlint r={45.5} width={1.1} />
      </>
    );
  } else if (frame === "ears") {
    body = (
      <>
        {bloom("#a78bfa", 0.3)}
        <defs>
          <linearGradient id={id("iri")} x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#8ffcef" />
            <stop offset="35%" stopColor="#a78bfa" />
            <stop offset="68%" stopColor="#f472b6" />
            <stop offset="100%" stopColor="#8ffcef" />
          </linearGradient>
          <linearGradient id={id("velvet")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3a2b6e" />
            <stop offset="100%" stopColor="#151030" />
          </linearGradient>
          <linearGradient id={id("inner")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff9fd2" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#8a5cff" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45.5" stroke={url("iri")} strokeWidth="2.6" />
        <circle cx="50" cy="50" r="42.4" stroke="#c4b5fd" strokeOpacity="0.28" strokeWidth="0.6" />
        <path d="M12 37 9.4 6.6 34 20.6Q22 26 12 37Z" fill={url("velvet")} stroke={url("iri")} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M14.6 30.4 13 13.4 27.4 21.8Q20 24.6 14.6 30.4Z" fill={url("inner")} />
        <path d="M88 37 90.6 6.6 66 20.6Q78 26 88 37Z" fill={url("velvet")} stroke={url("iri")} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M85.4 30.4 87 13.4 72.6 21.8Q80 24.6 85.4 30.4Z" fill={url("inner")} />
        <path d="M11.4 10.6 12.4 22M88.6 10.6 87.6 22" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="0.8" strokeLinecap="round" />
        <RingGlint r={45.5} width={1.1} opacity={0.7} />
      </>
    );
  } else if (frame === "grad") {
    body = (
      <>
        {bloom("#f5c04a", 0.22)}
        <defs>
          <linearGradient id={id("metal")} x1="8" y1="8" x2="92" y2="92" gradientUnits="userSpaceOnUse">
            <MetalStops tone="gold" />
          </linearGradient>
          <linearGradient id={id("satin")} x1="30" y1="2" x2="70" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4a4a63" />
            <stop offset="45%" stopColor="#1d1d2b" />
            <stop offset="100%" stopColor="#0d0d16" />
          </linearGradient>
          <linearGradient id={id("band")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2a2a3c" />
            <stop offset="100%" stopColor="#111119" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45.5" stroke={url("metal")} strokeWidth="2.2" />
        <RingGlint r={45.5} width={1} />
        {/* laurel */}
        {[-1, 1].map((side) => (
          <g key={side} transform={side < 0 ? undefined : "translate(100 0) scale(-1 1)"}>
            {[0, 1, 2, 3, 4].map((k) => {
              const a = ((118 + k * 11) * Math.PI) / 180;
              const x = 50 + 44 * Math.cos(a);
              const y = 50 + 44 * Math.sin(a);
              return (
                <ellipse
                  key={k}
                  cx={x.toFixed(2)}
                  cy={y.toFixed(2)}
                  rx="2.1"
                  ry="4.2"
                  fill={url("metal")}
                  transform={`rotate(${118 + k * 11 - 90 + 35} ${x.toFixed(2)} ${y.toFixed(2)})`}
                />
              );
            })}
          </g>
        ))}
        {/* mortarboard */}
        <path d="M30.5 19.5v7.6q19.5 8.6 39 0v-7.6" fill={url("band")} />
        <path d="M30.5 26.2q19.5 8.6 39 0" stroke="#5b5b78" strokeOpacity="0.7" strokeWidth="0.7" fill="none" />
        <path d="m15.5 14.4 34.5-11.2 34.5 11.2-34.5 11Z" fill={url("satin")} />
        <path d="m15.5 14.4 34.5-11.2 34.5 11.2" stroke="#8c8cab" strokeOpacity="0.8" strokeWidth="0.7" fill="none" strokeLinejoin="round" />
        <circle cx="50" cy="14.3" r="1.7" fill={url("metal")} />
        <path d="M50 14.3 80.5 15.2v13" stroke={url("metal")} strokeWidth="1.3" strokeLinecap="round" fill="none" />
        <path d="M78.4 28.2h4.2l.8 6.2h-5.8Z" fill={url("metal")} />
        <path d="M79.3 29.6v4.6M80.5 29.6v4.6M81.7 29.6v4.6" stroke="#7a4a0c" strokeOpacity="0.55" strokeWidth="0.4" />
      </>
    );
  } else {
    // sakura
    const blossoms = [
      { a: -120, s: 1.1 }, { a: -78, s: 0.82 }, { a: -40, s: 1 }, { a: 4, s: 0.78 },
      { a: 52, s: 1.05 }, { a: 98, s: 0.8 }, { a: 146, s: 1 }, { a: 190, s: 0.84 },
    ];
    body = (
      <>
        {bloom("#ff8fc2", 0.3)}
        <defs>
          <linearGradient id={id("metal")} x1="8" y1="8" x2="92" y2="92" gradientUnits="userSpaceOnUse">
            <MetalStops tone="rose" />
          </linearGradient>
          <radialGradient id={id("petal")} cx="50%" cy="85%" r="90%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#ffd3e6" />
            <stop offset="100%" stopColor="#ff8fbf" />
          </radialGradient>
          <linearGradient id={id("leaf")} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#b7f5d0" />
            <stop offset="100%" stopColor="#2f9e74" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="50" r="45.5" stroke={url("metal")} strokeWidth="2.4" />
        <RingGlint r={45.5} width={1} />
        {blossoms.map(({ a, s }, idx) => {
          const rad = (a * Math.PI) / 180;
          const x = 50 + 45.5 * Math.cos(rad);
          const y = 50 + 45.5 * Math.sin(rad);
          return (
            <g key={idx} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a + idx * 17}) scale(${s})`}>
              {idx % 2 === 1 && <path d="M2 2q6 1 8 6-6 0-8-6Z" fill={url("leaf")} opacity="0.9" />}
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 0C-2.6-1.4-3.2-4.6-1.4-6.4L0-5.4 1.4-6.4C3.2-4.6 2.6-1.4 0 0Z" fill={url("petal")} transform={`rotate(${deg})`} />
              ))}
              <circle r="1.3" fill="#ffcf5a" />
              <circle cx="-0.4" cy="-0.4" r="0.5" fill="#fff8d6" />
            </g>
          );
        })}
      </>
    );
  }

  return (
    <g fill="none" strokeLinejoin="round" pointerEvents="none" className={`avatar-frame af-${frame}`}>
      {body}
    </g>
  );
}

/* ============================================================================================== */
/* Profile effects (drawn in a 360 x 250 field)                                                    */
/* ============================================================================================== */

export function ProfileEffect({ effect }: { effect?: string }) {
  const uid = useUid();
  if (!effect) return null;
  const id = (k: string) => `${uid}-${k}`;
  const url = (k: string) => `url(#${id(k)})`;

  if (effect === "meteor") {
    const farMeteors = [
      { x: 96, y: 54, len: 68, d: 0.4 },
      { x: 262, y: 88, len: 74, d: 1.5 },
      { x: 184, y: 204, len: 62, d: 2.1 },
    ];
    const meteors = [
      { x: 70, y: 70, len: 108, d: 0 },
      { x: 156, y: 118, len: 132, d: 1.0 },
      { x: 236, y: 60, len: 112, d: 0.45 },
      { x: 304, y: 154, len: 118, d: 1.65 },
      { x: 112, y: 196, len: 94, d: 2.25 },
      { x: 254, y: 214, len: 100, d: 0.85 },
    ];
    const stars = [
      [34, 30], [96, 40], [182, 22], [270, 34], [330, 70], [58, 150],
      [204, 176], [318, 214], [140, 230], [20, 210], [126, 88], [292, 112],
      [62, 92], [228, 36], [340, 140], [164, 152],
    ];
    const embers = [
      { x: 48, y: 224, r: 2.2, d: 0 },
      { x: 118, y: 238, r: 1.8, d: 0.8 },
      { x: 198, y: 230, r: 2.4, d: 1.5 },
      { x: 278, y: 240, r: 1.9, d: 0.4 },
      { x: 332, y: 218, r: 2.1, d: 1.9 },
    ];
    return (
      <g className="passport-effect pe-meteor" pointerEvents="none">
        <defs>
          <radialGradient id={id("aura")} cx="50%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#ffb36b" stopOpacity="0.28" />
            <stop offset="55%" stopColor="#9c59d1" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#ff7b54" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id("aurora1")} x1="0" y1="0" x2="1" y2="0.4">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0" />
            <stop offset="42%" stopColor="#f472b6" stopOpacity="0.24" />
            <stop offset="72%" stopColor="#fbbf24" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id("tail")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="14%" stopColor="#ffe7a6" />
            <stop offset="52%" stopColor="#ff9a4a" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#ff5e7e" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={id("tailFar")} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffe8c2" stopOpacity="0.72" />
            <stop offset="55%" stopColor="#c084fc" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={id("head")} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#fff1c4" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="360" height="250" fill={url("aura")} />
        <path
          className="pe-aurora-ribbon"
          d="M-40 42 Q80 8 180 46 T400 32 L400 94 Q280 112 180 82 T-40 96 Z"
          fill={url("aurora1")}
        />
        {stars.map(([sx, sy], i) => (
          <path
            key={i}
            className="pe-twinkle"
            style={{ animationDelay: `${(i % 6) * 0.42}s` }}
            d={`M${sx} ${sy - 2.8}L${sx + 0.75} ${sy - 0.75}L${sx + 2.8} ${sy}L${sx + 0.75} ${sy + 0.75}L${sx} ${sy + 2.8}L${sx - 0.75} ${sy + 0.75}L${sx - 2.8} ${sy}L${sx - 0.75} ${sy - 0.75}Z`}
            fill={i % 3 === 0 ? "#ffe7a6" : "#fff4d6"}
            opacity={i % 2 === 0 ? "0.92" : "0.56"}
          />
        ))}
        {embers.map((e, i) => (
          <circle
            key={`em-${i}`}
            className="pe-ember"
            style={{ animationDelay: `${e.d}s` }}
            cx={e.x}
            cy={e.y}
            r={e.r}
            fill="#ffd56e"
          />
        ))}
        {farMeteors.map((m, i) => (
          <g key={`far-${i}`} transform={`translate(${m.x} ${m.y}) rotate(-45)`} opacity="0.58">
            <g className="pe-streak" style={{ animationDelay: `${m.d}s` }}>
              <path d={`M0 -1.4 L${m.len} -0.2 L${m.len} 0.2 L0 1.4 Z`} fill={url("tailFar")} />
              <circle r="3.5" fill={url("head")} />
            </g>
          </g>
        ))}
        {meteors.map((m, i) => (
          <g key={i} transform={`translate(${m.x} ${m.y}) rotate(-45)`}>
            <g className="pe-streak" style={{ animationDelay: `${m.d}s` }}>
              <path d={`M0 -2.8 L${m.len} -0.3 L${m.len} 0.3 L0 2.8 Z`} fill={url("tail")} />
              <path d={`M0 -1.0 L${m.len * 0.62} -0.1 L${m.len * 0.62} 0.1 L0 1.0 Z`} fill="#ffffff" opacity="0.94" />
              <circle r="7.5" fill={url("head")} />
              <circle r="2" fill="#ffffff" />
            </g>
          </g>
        ))}
      </g>
    );
  }

  if (effect === "storm") {
    const bolts = [
      { x: 42, y: 10, s: 1.05, d: 0, main: "M16 0 7 15h8L4 38l19-21h-8L22 0Z", branch: "M11 22 2 28M17 12l8-5" },
      { x: 142, y: 28, s: 0.88, d: 1.25, main: "M14 0 5 18h7L2 42l18-22h-8L20 0Z", branch: "M9 26 1 33" },
      { x: 244, y: 14, s: 1.12, d: 0.6, main: "M16 0 6 19h8L3 46l22-25h-9L24 0Z", branch: "M12 29 3 36M20 14l8-6" },
      { x: 308, y: 58, s: 0.9, d: 1.85, main: "M15 0 6 16h7L4 39l17-20h-8L21 0Z", branch: "M10 24 2 30" },
      { x: 84, y: 138, s: 0.92, d: 2.35, main: "M15 0 5 17h8L3 41l19-21h-8L21 0Z", branch: "M11 25 3 32" },
    ];
    const rainDrops = [28, 64, 102, 146, 186, 224, 266, 304, 340];
    return (
      <g className="passport-effect pe-storm" pointerEvents="none" strokeLinejoin="round" strokeLinecap="round">
        <defs>
          <radialGradient id={id("haze")} cx="50%" cy="26%" r="68%">
            <stop offset="0%" stopColor="#6d7bff" stopOpacity="0.3" />
            <stop offset="55%" stopColor="#3b2a8c" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#1b1446" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id("auroraStorm")} x1="0" y1="0" x2="1" y2="0.2">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="50%" stopColor="#818cf8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={id("cloud")} cx="50%" cy="40%" r="50%">
            <stop offset="0%" stopColor="#a5b4fc" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#8fa0ff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={id("core")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#93e2ff" />
          </linearGradient>
        </defs>
        <rect width="360" height="250" fill={url("haze")} />
        <path
          className="pe-aurora-ribbon"
          d="M-30 28 Q90 6 190 36 T390 20 L390 74 Q260 90 170 64 T-30 82 Z"
          fill={url("auroraStorm")}
        />
        <ellipse cx="86" cy="8" rx="126" ry="38" fill={url("cloud")} />
        <ellipse cx="268" cy="4" rx="136" ry="40" fill={url("cloud")} />
        {rainDrops.map((rx, ri) => (
          <line
            key={`sr-${ri}`}
            className="pe-storm-rain"
            style={{ animationDelay: `${(ri % 5) * 0.28}s` }}
            x1={rx}
            y1={(ri % 3) * 28}
            x2={rx - 10}
            y2={(ri % 3) * 28 + 26}
            stroke="#93e2ff"
            strokeOpacity="0.32"
            strokeWidth="1.2"
          />
        ))}
        {bolts.map((b, i) => (
          <g key={i} transform={`translate(${b.x} ${b.y}) scale(${b.s})`}>
            <g className="pe-bolt" style={{ animationDelay: `${b.d}s` }}>
              <path d={b.main} fill="none" stroke="#5ab8ff" strokeOpacity="0.26" strokeWidth="7" />
              <path d={b.main} fill="none" stroke="#9fdcff" strokeOpacity="0.86" strokeWidth="2.4" />
              <path d={b.main} fill={url("core")} />
              <path d={b.branch} stroke="#cfeeff" strokeOpacity="0.76" strokeWidth="1.1" fill="none" />
            </g>
          </g>
        ))}
      </g>
    );
  }

  if (effect === "sakura") {
    const petals = [
      { x: 42, y: 20, d: 0 }, { x: 108, y: 46, d: 0.9 }, { x: 174, y: 12, d: 1.7 },
      { x: 242, y: 38, d: 0.4 }, { x: 312, y: 18, d: 1.3 }, { x: 76, y: 112, d: 2.1 },
      { x: 208, y: 94, d: 0.7 }, { x: 294, y: 126, d: 1.6 },
    ];
    return (
      <g className="passport-effect pe-sakura" pointerEvents="none">
        <defs>
          <radialGradient id={id("sakuraGlow")} cx="50%" cy="24%" r="72%">
            <stop offset="0%" stopColor="#ff9fd2" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#ff8fc2" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="360" height="250" fill={url("sakuraGlow")} />
        {petals.map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y})`}>
            <path
              className="pe-petal-fall"
              style={{ animationDelay: `${p.d}s` }}
              d="M0 0 C5 -4 10 -2 11 3 C6 7 1 5 0 0 Z"
              fill={i % 2 === 0 ? "#ffd3e6" : "#ff9fd2"}
              opacity="0.88"
            />
          </g>
        ))}
      </g>
    );
  }

  if (effect === "frost") {
    const flakes = [[44, 34], [120, 68], [210, 28], [296, 56], [78, 148], [168, 176], [262, 142], [326, 198]];
    return (
      <g className="passport-effect pe-frost" pointerEvents="none">
        <rect width="360" height="250" fill="#67e8f9" fillOpacity="0.08" />
        {flakes.map(([fx, fy], i) => (
          <path
            key={i}
            className="pe-twinkle"
            style={{ animationDelay: `${(i % 4) * 0.45}s` }}
            d={`M${fx} ${fy - 4} L${fx + 1} ${fy - 1} L${fx + 4} ${fy} L${fx + 1} ${fy + 1} L${fx} ${fy + 4} L${fx - 1} ${fy + 1} L${fx - 4} ${fy} L${fx - 1} ${fy - 1} Z`}
            fill="#e0f2fe"
            opacity="0.85"
          />
        ))}
      </g>
    );
  }

  // matrix (multi-depth emerald/cyan neon rain columns + cyber scan pulse)
  const cols = [16, 42, 72, 104, 138, 174, 210, 246, 282, 316, 344];
  const glints = [[58, 210], [148, 226], [234, 216], [310, 232]];
  return (
    <g className="passport-effect pe-matrix" pointerEvents="none">
      <defs>
        <linearGradient id={id("fade")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#081c14" stopOpacity="0" />
          <stop offset="100%" stopColor="#081c14" stopOpacity="0.42" />
        </linearGradient>
        <linearGradient id={id("scan")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3ee6a0" stopOpacity="0" />
          <stop offset="50%" stopColor="#3fe0ff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#3ee6a0" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect className="pe-cyber-pulse" x="0" y="0" width="360" height="44" fill={url("scan")} />
      {cols.map((x, ci) => {
        const isFar = ci % 2 === 1;
        const top = 4 + ((ci * 31) % 64);
        const n = isFar ? 5 + (ci % 3) : 6 + (ci % 4);
        const w = isFar ? 3.8 : 5.4;
        const stepY = isFar ? 9.5 : 11;
        return (
          <g key={x} transform={`translate(${x} ${top})`} opacity={isFar ? 0.58 : 0.96}>
            <g className="pe-rain" style={{ animationDelay: `${(ci % 6) * 0.34}s` }}>
              {Array.from({ length: n }, (_, k) => {
                const lead = k === n - 1;
                const op = lead ? 1 : 0.14 + (k / n) * 0.62;
                return (
                  <rect
                    key={k}
                    x={-w / 2}
                    y={k * stepY}
                    width={w}
                    height={k % 3 === 0 ? 7.5 : 5.2}
                    rx={1.3}
                    fill={lead ? "#eafff4" : ci % 3 === 0 ? "#3fe0ff" : "#3ee6a0"}
                    opacity={op}
                  />
                );
              })}
              <circle cy={(n - 1) * stepY + 3} r={isFar ? "5" : "7.5"} fill="#3ee6a0" opacity="0.26" />
            </g>
          </g>
        );
      })}
      {glints.map(([gx, gy], i) => (
        <circle
          key={`mg-${i}`}
          className="pe-ember"
          style={{ animationDelay: `${i * 0.65}s` }}
          cx={gx}
          cy={gy}
          r="2"
          fill="#7efce0"
        />
      ))}
      <rect width="360" height="250" fill={url("fade")} />
    </g>
  );
}

/* ============================================================================================== */
/* Mochi accessories, anchored in FocusPet's 104 x 92 space (eyes at 36,47 and 64,47)              */
/* `back` renders behind the body, `torso` on the chest, `head` over head/eyes/ears.               */
/* ============================================================================================== */

export function PetAccessory({
  skin,
  layer = "all",
}: {
  skin?: string;
  layer?: "back" | "torso" | "head" | "front" | "all";
}) {
  const uid = useUid();
  if (!skin) return null;
  const id = (k: string) => `${uid}-${k}`;
  const url = (k: string) => `url(#${id(k)})`;

  const showBack = layer === "back" || layer === "all";
  const showTorso = layer === "torso" || layer === "front" || layer === "all";
  const showHead = layer === "head" || layer === "front" || layer === "all";

  if (skin === "cape") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("velvet")} x1="20" y1="64" x2="84" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9b6bff" />
            <stop offset="45%" stopColor="#5b21b6" />
            <stop offset="100%" stopColor="#2a0a5e" />
          </linearGradient>
          <linearGradient id={id("trim")} x1="0" y1="0" x2="1" y2="0">
            <MetalStops tone="gold" />
          </linearGradient>
        </defs>
        {showBack && (
          <g>
            <path d="M28 69c-10 4-17 12-20 19 14-2 27 2 41 2s29-4 41-2c-3-7-10-15-20-19Z" fill={url("velvet")} />
            <path d="M8 88c14-2 27 2 41 2s29-4 41-2" stroke={url("trim")} strokeWidth="1.6" fill="none" strokeLinecap="round" />
            <path d="M30 71c-7 3-12 8-15 13" stroke="#d8c8ff" strokeOpacity="0.45" strokeWidth="1" fill="none" strokeLinecap="round" />
            <path className="pet-sparkle" d="m23 80 1.2 2.2 2.3.4-1.7 1.6.4 2.3-2.2-1.1-2.1 1.1.4-2.3-1.7-1.6 2.3-.4Z" fill="#ffe7a1" />
            <path d="m77 80 1 1.9 2 .3-1.4 1.4.3 2-1.9-.9-1.8.9.3-2-1.4-1.4 2-.3Z" fill="#ffe7a1" opacity="0.85" />
          </g>
        )}
        {showTorso && (
          <g>
            <path d="M35 72q15 5 30 0" stroke={url("trim")} strokeWidth="2" strokeLinecap="round" fill="none" />
            <path d="m50 71.2 1.3 2.4 2.6.4-1.9 1.8.5 2.6-2.5-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4Z" fill={url("trim")} />
          </g>
        )}
      </g>
    );
  }

  if (skin === "scarf") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("knit")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff8a8a" />
            <stop offset="55%" stopColor="#e23b55" />
            <stop offset="100%" stopColor="#9f1239" />
          </linearGradient>
          <pattern id={id("rib")} width="2.6" height="4" patternUnits="userSpaceOnUse">
            <path d="M1.3 0v4" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="0.8" />
          </pattern>
        </defs>
        {showTorso && (
          <g>
            <path className="pet-sway" d="M58 69c1 6 0 12 3 17l6-1c-3-5-2-11-3-16Z" fill={url("knit")} />
            <path className="pet-sway" d="M58 69c1 6 0 12 3 17l6-1c-3-5-2-11-3-16Z" fill={url("rib")} />
            <path className="pet-sway" d="M61 85.6l6-1M61.6 87.2l.4 2.4M64 86.8l.5 2.4M66.4 86.3l.6 2.3" stroke="#ffd1d9" strokeOpacity="0.8" strokeWidth="0.8" strokeLinecap="round" />
            <path d="M29 65q21 10 42 0l1 6q-22 10-44 0Z" fill={url("knit")} />
            <path d="M29 65q21 10 42 0l1 6q-22 10-44 0Z" fill={url("rib")} />
            <path d="M30 66q20 9 41 0" stroke="#ffd1d9" strokeOpacity="0.55" strokeWidth="0.8" fill="none" strokeLinecap="round" />
            <path d="M29 70.6q22 9.6 43 0" stroke="#5f0a24" strokeOpacity="0.35" strokeWidth="0.9" fill="none" />
          </g>
        )}
      </g>
    );
  }

  if (skin === "hoodie") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("fabric")} x1="20" y1="6" x2="80" y2="88" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#c7d0ff" />
            <stop offset="45%" stopColor="#7c86f5" />
            <stop offset="100%" stopColor="#4146c9" />
          </linearGradient>
          <linearGradient id={id("tip")} x1="0" y1="0" x2="0" y2="1">
            <MetalStops tone="silver" />
          </linearGradient>
        </defs>
        {showBack && (
          <g>
            <path d="M10 58C4 25 27 3 50 3s46 22 40 55c-6-16-21-27-40-27S16 42 10 58Z" fill={url("fabric")} />
            <path d="M14 46C14 22 32 7 50 7" stroke="#eef1ff" strokeOpacity="0.45" strokeWidth="1.2" fill="none" strokeLinecap="round" />
            <path d="M10 58c6-16 21-27 40-27s34 11 40 27" stroke="#2e2f8f" strokeOpacity="0.35" strokeWidth="1.2" fill="none" />
          </g>
        )}
        {showTorso && (
          <g>
            <path d="M28 71c1-8 9-12 22-12s20 5 21 12l2 9c0 5-6 6-10 6H36c-6 0-10-2-9-7Z" fill={url("fabric")} />
            <path d="M31 66c4-4 10-6 19-6" stroke="#eef1ff" strokeOpacity="0.4" strokeWidth="1" fill="none" strokeLinecap="round" />
            <path d="M38.5 75.5h23l-1 7h-21Z" fill="#5a62e0" opacity="0.8" />
            <path d="M38.5 75.5h23" stroke="#c7d0ff" strokeOpacity="0.5" strokeWidth="0.7" />
            <path className="pet-sway" d="M45 62v9m10-9v9" stroke="#f4f6ff" strokeWidth="1.2" strokeLinecap="round" />
            <rect className="pet-sway" x="44" y="70.6" width="2" height="3" rx="0.8" fill={url("tip")} />
            <rect className="pet-sway" x="54" y="70.6" width="2" height="3" rx="0.8" fill={url("tip")} />
          </g>
        )}
      </g>
    );
  }

  if (!showHead) return null;

  if (skin === "glasses") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("wire")} x1="24" y1="38" x2="76" y2="56" gradientUnits="userSpaceOnUse">
            <MetalStops tone="gold" />
          </linearGradient>
          <radialGradient id={id("lens")} cx="35%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="60%" stopColor="#cfe9ff" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#8ec5ff" stopOpacity="0.22" />
          </radialGradient>
        </defs>
        <circle cx="36" cy="47" r="8.4" fill={url("lens")} stroke={url("wire")} strokeWidth="1.5" />
        <circle cx="64" cy="47" r="8.4" fill={url("lens")} stroke={url("wire")} strokeWidth="1.5" />
        <path d="M44.4 46q5.6-2.8 11.2 0M27.6 45l-7-2M72.4 45l7-2" stroke={url("wire")} strokeWidth="1.3" strokeLinecap="round" fill="none" />
        <path d="M30.6 43.4q2.4-2.6 5.6-2.8M58.6 43.4q2.4-2.6 5.6-2.8" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" fill="none" />
      </g>
    );
  }

  if (skin === "flower") {
    return (
      <g pointerEvents="none" className="pet-flower">
        <defs>
          <radialGradient id={id("petal")} cx="50%" cy="90%" r="95%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="50%" stopColor="#ffc6e0" />
            <stop offset="100%" stopColor="#f472b6" />
          </radialGradient>
          <linearGradient id={id("leaf")} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#bbf7d0" />
            <stop offset="100%" stopColor="#16a34a" />
          </linearGradient>
          <radialGradient id={id("pollen")} cx="40%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#fff9db" />
            <stop offset="100%" stopColor="#f5b400" />
          </radialGradient>
        </defs>
        <path d="M30 24q-5 3-9.4 1.2 3.4-5.4 9.4-1.2Z" fill={url("leaf")} />
        <path d="M29.6 24.2q-4 1.4-8.6.8" stroke="#ecfdf5" strokeOpacity="0.6" strokeWidth="0.5" fill="none" />
        {[0, 72, 144, 216, 288].map((deg) => (
          <path
            key={deg}
            d="M29 20c-2.9-1.4-3.8-5-1.8-7.2L29 14l1.8-1.2c2 2.2 1.1 5.8-1.8 7.2Z"
            fill={url("petal")}
            transform={`rotate(${deg} 29 20)`}
          />
        ))}
        <circle cx="29" cy="20" r="2.4" fill={url("pollen")} />
        <circle cx="28.3" cy="19.3" r="0.7" fill="#ffffff" opacity="0.9" />
      </g>
    );
  }

  if (skin === "partyhat") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("satin")} x1="40" y1="2" x2="64" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff3a6" />
            <stop offset="40%" stopColor="#ff9f5a" />
            <stop offset="100%" stopColor="#e8457f" />
          </linearGradient>
          <linearGradient id={id("shade")} x1="40" y1="0" x2="64" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="100%" stopColor="#5b0f33" stopOpacity="0.35" />
          </linearGradient>
          <radialGradient id={id("pom")} cx="38%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor="#b5f3ff" />
            <stop offset="100%" stopColor="#38bdf8" />
          </radialGradient>
          <clipPath id={id("cone")}>
            <path d="M40 23 53 1l11 22q-12 4-24 0Z" />
          </clipPath>
        </defs>
        <path d="M40 23 53 1l11 22q-12 4-24 0Z" fill={url("satin")} />
        <g clipPath={url("cone")}>
          <path d="M36 16 66 6M36 24 68 13" stroke="#fffbea" strokeOpacity="0.75" strokeWidth="1.8" />
          <rect x="38" y="0" width="28" height="26" fill={url("shade")} />
        </g>
        <path d="M40.5 23q11.5 3.6 23 0" stroke="#ffe1ec" strokeOpacity="0.8" strokeWidth="1" fill="none" strokeLinecap="round" />
        <circle className="pet-sparkle" cx="53" cy="1.8" r="3.3" fill={url("pom")} />
      </g>
    );
  }

  if (skin === "shades") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("lens")} x1="24" y1="42" x2="44" y2="57" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3b3486" />
            <stop offset="55%" stopColor="#141238" />
            <stop offset="100%" stopColor="#0c3a4f" />
          </linearGradient>
          <linearGradient id={id("frame")} x1="22" y1="42" x2="78" y2="42" gradientUnits="userSpaceOnUse">
            <MetalStops tone="silver" />
          </linearGradient>
        </defs>
        <path d="M23 42.5h22.5l-2.5 11.5a4 4 0 0 1-4 3H28.5a4 4 0 0 1-4-3.3Z" fill={url("lens")} stroke={url("frame")} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M54.5 42.5H77l-1.5 11.2a4 4 0 0 1-4 3.3H61a4 4 0 0 1-4-3Z" fill={url("lens")} stroke={url("frame")} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M45.5 44.6q4.5-1.6 9 0" stroke={url("frame")} strokeWidth="1.6" strokeLinecap="round" fill="none" />
        <path d="M26.4 45.2h8.4l-5.6 8.2M57.8 45.2h8.4l-5.6 8.2" fill="#ffffff" opacity="0.16" />
        <path d="m36.8 46.6 4 5.6M68.2 46.6l4 5.6" stroke="#8ff3ff" strokeOpacity="0.55" strokeWidth="1" strokeLinecap="round" />
      </g>
    );
  }

  if (skin === "phones") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("band")} x1="14" y1="10" x2="86" y2="10" gradientUnits="userSpaceOnUse">
            <MetalStops tone="silver" />
          </linearGradient>
          <linearGradient id={id("glow")} x1="14" y1="0" x2="86" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5be7ff" />
            <stop offset="50%" stopColor="#9b7bff" />
            <stop offset="100%" stopColor="#ff6fb5" />
          </linearGradient>
          <linearGradient id={id("cup")} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3a3a52" />
            <stop offset="100%" stopColor="#101019" />
          </linearGradient>
        </defs>
        <path d="M15 44C14 10 86 10 85 44" fill="none" stroke="#1b1b28" strokeOpacity="0.5" strokeWidth="5.6" strokeLinecap="round" />
        <path d="M15 44C14 10 86 10 85 44" fill="none" stroke={url("band")} strokeWidth="4.2" strokeLinecap="round" />
        <path d="M18.4 38C19 17 81 17 81.6 38" fill="none" stroke={url("glow")} strokeWidth="1" strokeLinecap="round" opacity="0.9" />
        <path d="M34 15.2q16-5 32 0" fill="none" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
        <path className="pet-cord" d="M14 58c-1 8 3 13 1 20" fill="none" stroke="#2a2a3c" strokeWidth="1.2" strokeLinecap="round" />
        <rect className="pet-phones-cup" x="9.5" y="38.5" width="9.5" height="20" rx="4.7" fill={url("cup")} />
        <rect className="pet-phones-cup" x="81" y="38.5" width="9.5" height="20" rx="4.7" fill={url("cup")} />
        <rect x="11.6" y="42" width="2.2" height="13" rx="1.1" fill="#5be7ff" />
        <rect x="86.2" y="42" width="2.2" height="13" rx="1.1" fill="#ff6fb5" />
        <path d="M11 41.4q1.6-2.2 4.4-2.4M82.6 41.4q1.6-2.2 4.4-2.4" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="0.8" strokeLinecap="round" fill="none" />
      </g>
    );
  }

  if (skin === "crown") {
    return (
      <g pointerEvents="none">
        <defs>
          <linearGradient id={id("gold")} x1="32" y1="3" x2="68" y2="24" gradientUnits="userSpaceOnUse">
            <MetalStops tone="gold" />
          </linearGradient>
          <linearGradient id={id("band")} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffe08a" />
            <stop offset="100%" stopColor="#b9710f" />
          </linearGradient>
          <radialGradient id={id("ruby")} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffe0e6" />
            <stop offset="45%" stopColor="#ff3d6b" />
            <stop offset="100%" stopColor="#7a0a26" />
          </radialGradient>
          <radialGradient id={id("sapph")} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#e0f4ff" />
            <stop offset="45%" stopColor="#3aa0ff" />
            <stop offset="100%" stopColor="#0a3a7a" />
          </radialGradient>
          <radialGradient id={id("emer")} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#e0fff2" />
            <stop offset="45%" stopColor="#22c58b" />
            <stop offset="100%" stopColor="#065c3e" />
          </radialGradient>
        </defs>
        <path d="M35 22 32 9l11 6.5L50 3.5l7 12L68 9l-3 13Z" fill={url("gold")} />
        <path d="M33 10.4 43 16.4 50 4.6 57 16.4 67 10.4" stroke="#fff8dc" strokeOpacity="0.7" strokeWidth="0.7" fill="none" strokeLinejoin="round" />
        <rect x="35" y="20" width="30" height="3.8" rx="1.6" fill={url("band")} />
        <path d="M36 20.7h28" stroke="#fff3c4" strokeOpacity="0.8" strokeWidth="0.6" strokeLinecap="round" />
        <circle cx="32" cy="9" r="1.2" fill="#fff3c4" />
        <circle cx="50" cy="3.5" r="1.3" fill="#fff3c4" />
        <circle cx="68" cy="9" r="1.2" fill="#fff3c4" />
        <ellipse cx="50" cy="14.4" rx="2.2" ry="2.6" fill={url("ruby")} />
        <circle cx="40.6" cy="16.6" r="1.5" fill={url("sapph")} />
        <circle cx="59.4" cy="16.6" r="1.5" fill={url("emer")} />
        <path className="pet-sparkle" d="M26 9v5m-2.5-2.5h5M74 8v5m-2.5-2.5h5" stroke="#fff3c4" strokeWidth="1.1" strokeLinecap="round" />
      </g>
    );
  }

  return null;
}

/* ============================================================================================== */
/* Supplies                                                                                        */
/* ============================================================================================== */

export function SupplyIcon({ id: itemId }: { id: string }) {
  const uid = useUid();
  const webpSrc = getShop3dAssetUrl("supply", itemId);
  if (webpSrc) {
    return (
      <img
        src={webpSrc}
        alt=""
        aria-hidden="true"
        width={64}
        height={64}
        decoding="async"
        className="collect-3d-prop"
      />
    );
  }
  const id = (k: string) => `${uid}-${k}`;
  const url = (k: string) => `url(#${id(k)})`;
  if (itemId === "freeze") {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id={id("ice")} x1="12" y1="6" x2="52" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#effaff" />
            <stop offset="40%" stopColor="#8fd8ff" />
            <stop offset="100%" stopColor="#1677c7" />
          </linearGradient>
          <linearGradient id={id("facet")} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M32 6 52 14v17c0 13.5-8.6 22.8-20 27C20.6 53.8 12 44.5 12 31V14Z" fill={url("ice")} />
        <path d="M32 6 52 14v17c0 6-1.8 11.2-5 15.4L32 31Z" fill="#0b4f8a" opacity="0.22" />
        <path d="M32 6 12 14v17L32 31Z" fill={url("facet")} />
        <path d="M32 6 52 14v17c0 13.5-8.6 22.8-20 27C20.6 53.8 12 44.5 12 31V14Z" stroke="#e6f7ff" strokeOpacity="0.7" strokeWidth="1.1" fill="none" strokeLinejoin="round" />
        <path d="M32 18v24m-10.4-18 20.8 12m0-12-20.8 12" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        <circle cx="32" cy="30" r="2.6" fill="#ffffff" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={id("coin")} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <MetalStops tone="gold" />
        </linearGradient>
        <radialGradient id={id("face")} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fff4c8" />
          <stop offset="100%" stopColor="#e89a1c" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="24" fill={url("coin")} />
      <circle cx="32" cy="32" r="19.4" fill={url("face")} />
      <circle cx="32" cy="32" r="19.4" stroke="#9a5a10" strokeOpacity="0.35" strokeWidth="0.9" fill="none" />
      <path d="M14.6 24a19 19 0 0 1 10.4-10" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M34 16 21.5 34.2h9.6L28.4 48 42.6 29h-9.4Z" fill="#b8640b" opacity="0.3" transform="translate(0.9 1.1)" />
      <path d="M34 16 21.5 34.2h9.6L28.4 48 42.6 29h-9.4Z" fill="#ffffff" />
    </svg>
  );
}

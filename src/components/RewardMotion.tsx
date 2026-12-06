import { useEffect, useRef, useState } from "react";
import { comboRate, type Rewards } from "../lib/collection";
import type { AppLanguage } from "../types";
import { easeOutCubic, orbControlPoint, quadBezier } from "../lib/motion-path";

const ORB_COLORS = ["#ffd166", "#ff7b54", "#5efce8", "#c084fc", "#6ee7b7"];

export function RollingXP({ value }: { value: number }) {
  return (
    <span className="xp-counter" aria-label={value + " XP"}>
      {String(value)
        .split("")
        .map((digit, i) => (
          <span className="xp-digit" key={String(value).length - i}>
            <span key={digit}>{digit}</span>
          </span>
        ))}{" "}
      XP
    </span>
  );
}

export function FlyingXP({
  total,
  amount,
  quiet,
}: {
  total: number;
  amount: number;
  quiet: boolean;
}) {
  const prior = useRef(total);
  const label = useRef<HTMLSpanElement>(null);
  const orbs = useRef<(HTMLSpanElement | null)[]>([]);
  const ripple = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const earned = total > prior.current;
    prior.current = total;
    if (!earned || quiet || !label.current) return;
    const pill = document.querySelector('[data-testid="titlebar-rank-pill"]');
    const target = pill?.getBoundingClientRect();
    if (!target?.width) return;

    const x = window.innerWidth * 0.52;
    const y = window.innerHeight * 0.56;
    const dx = target.x + target.width / 2 - x;
    const dy = target.y + target.height / 2 - y;

    const anims: Animation[] = [];
    anims.push(
      label.current.animate(
        Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          return {
            transform: `translate(${x + dx * t + 110 * Math.sin(t * Math.PI)}px,${y + dy * t * t}px) scale(${1.22 - t * 0.45})`,
            opacity: i === 12 ? 0 : 1,
          };
        }),
        { duration: 860, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      ),
    );

    // XP orbs: quadratic Bezier paths fanning out, staggered, easing into the rank pill.
    const p0 = { x, y };
    const p1 = { x: x + dx, y: y + dy };
    orbs.current.forEach((orb, idx) => {
      if (!orb) return;
      const spread = (idx - (ORB_COLORS.length - 1) / 2) / 2;
      const c = orbControlPoint(p0, p1, spread, 90 + Math.abs(spread) * 40);
      const frames: Keyframe[] = [];
      for (let i = 0; i <= 16; i++) {
        const t = easeOutCubic(i / 16);
        const pt = quadBezier(p0, c, p1, t);
        frames.push({
          transform: `translate(${pt.x.toFixed(1)}px,${pt.y.toFixed(1)}px) scale(${(1.15 - t * 0.6).toFixed(3)})`,
          opacity: i === 0 ? 0.2 : i === 16 ? 0 : 0.96,
          offset: i / 16,
        });
      }
      anims.push(orb.animate(frames, { delay: idx * 55, duration: 820, easing: "linear", fill: "both" }));
    });

    // Landing ripple on the target, timed with the first orb arrival.
    if (ripple.current) {
      const cx = target.x + target.width / 2;
      const cy = target.y + target.height / 2;
      anims.push(
        ripple.current.animate(
          [
            { transform: `translate(${cx}px,${cy}px) scale(0.4)`, opacity: 0.9 },
            { transform: `translate(${cx}px,${cy}px) scale(1.8)`, opacity: 0 },
          ],
          { delay: 780, duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" },
        ),
      );
    }

    if (pill) {
      anims.push(
        pill.animate(
          [
            { transform: "scale(1)", filter: "brightness(1)" },
            { transform: "scale(1.13)", filter: "brightness(1.28)" },
            { transform: "scale(0.97)", filter: "brightness(1.06)" },
            { transform: "scale(1)", filter: "brightness(1)" },
          ],
          { delay: 760, duration: 360, easing: "ease-out" },
        ),
      );
    }

    return () => {
      for (const a of anims) a.cancel();
    };
  }, [total, quiet]);

  return (
    <>
      {ORB_COLORS.map((color, idx) => (
        <span
          key={color}
          ref={(el) => {
            orbs.current[idx] = el;
          }}
          aria-hidden="true"
          className="xp-fly-orb"
          style={{ color, backgroundColor: color }}
        />
      ))}
      <span ref={ripple} aria-hidden="true" className="xp-land-ripple" />
      <span ref={label} aria-hidden="true" className="xp-fly">
        ✦ +{amount} XP
      </span>
    </>
  );
}

export function SessionSlides({
  r,
  language,
  quality,
  quiet,
}: {
  r: Rewards;
  language: AppLanguage;
  quality?: number;
  quiet: boolean;
}) {
  const en = language === "en";
  const slides = [
    quality === undefined
      ? en
        ? "Focus complete"
        : "Hoàn tất Focus"
      : `Focus · ${quality}%`,
    (r.fever ? "🔥 Fever · " : "") + "Combo ×" + comboRate(r.chain),
    `✦ +${r.lastXP} XP · ♦ +${r.lastGems}`,
    en ? "🎁 Chest earned" : "🎁 Đã nhận rương",
  ];
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (quiet || index === 3) return;
    const timer = setTimeout(() => setIndex(index + 1), 1500);
    return () => clearTimeout(timer);
  }, [quiet, index]);
  if (quiet) return <small>{slides.join(" · ")}</small>;
  return (
    <div className="session-slides" data-slide={index}>
      <strong key={index} className="session-slide-pill">
        {slides[index]}
      </strong>
      <div>
        {slides.map((s, i) => (
          <button
            type="button"
            key={i}
            aria-label={s}
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
    </div>
  );
}

export function StreakMoment({
  saved,
  frozen,
  language,
  quiet,
}: {
  saved: boolean;
  frozen: number;
  language: AppLanguage;
  quiet: boolean;
}) {
  const prior = useRef({ saved, frozen });
  const [moment, setMoment] = useState("");
  useEffect(() => {
    const previous = prior.current;
    prior.current = { saved, frozen };
    if (quiet) {
      setMoment("");
      return;
    }
    if (frozen > previous.frozen) setMoment("freeze");
    else if (saved && !previous.saved) setMoment("fire");
  }, [saved, frozen, quiet]);
  useEffect(() => {
    if (!moment) return;
    const timer = setTimeout(() => setMoment(""), 2100);
    return () => clearTimeout(timer);
  }, [moment]);
  if (!moment || quiet) return null;
  return (
    <div className="streak-moment" role="status" data-moment={moment}>
      <span aria-hidden="true">{moment === "freeze" ? "❄" : "🔥"}</span>
      {moment === "freeze"
        ? language === "en"
          ? "Streak Freeze used"
          : "Khiên đã giữ chuỗi"
        : language === "en"
          ? "Streak secured"
          : "Đã giữ chuỗi hôm nay"}
    </div>
  );
}

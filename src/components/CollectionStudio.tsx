import { useContext, useEffect, useId, useRef, useState, type Dispatch, type PointerEvent } from "react";
import {
  AvatarFrame,
  AvatarFrameOverlay,
  PetAccessory,
  ProfileEffect,
  SupplyIcon,
} from "./ProfileLayers";
import {
  exportSvgWithEmbeddedImages,
  getMochiClayAssetUrl,
  getShop3dAssetUrl,
} from "../lib/shop-assets";
import { Mochi3DStage } from "./Mochi3DStage";
import type { Chest3DPhase, Mochi3DMood } from "../lib/mochi-3d-engine";
import { PetStyleContext } from "../lib/pet-context";
import { RollingXP } from "./RewardMotion";
import { ToggleSwitch } from "./ToggleSwitch";
import confetti from "canvas-confetti";
import {
  Check,
  Download,
  Flame,
  Gem,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  Zap,
} from "lucide-react";
import {
  comboRate,
  emptyDay,
  featured,
  findItem,
  freshRewards,
  items,
  priceOn,
  weekStart,
  weekXP,
  type Category,
  type Item,
} from "../lib/collection";
import { addDays } from "../lib/time";
import type { AppState } from "../types";
import type { AppAction } from "../store";
import { playCollectSound } from "../lib/sound";
import { speak } from "../lib/voice";

const colors = {
  Common: "#a9b8cc",
  Rare: "#5bb8ff",
  Epic: "#b48cff",
  Legendary: "#ffc95c",
};

/** Faceted gem marker in the rarity colour (replaces the old pill). */
function RarityGem({ color }: { color: string }) {
  return (
    <svg className="collect-rarity-gem" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M3 1h6l2.4 3L6 11 .6 4Z" fill={color} />
      <path d="M3 1h6l2.4 3H.6Z" fill="#ffffff" opacity="0.45" />
      <path d="M4.4 4 6 11 7.6 4Z" fill="#ffffff" opacity="0.22" />
    </svg>
  );
}

/** Mochi bust used as the "mannequin" behind avatar frames and accessories. */
function Mannequin({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`${id}-porcelain`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#56688c" />
          <stop offset="100%" stopColor="#262f45" />
        </linearGradient>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#c9d6f0" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#c9d6f0" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      <path
        d="M22 43 17 13q0-5 5-4c10 2 20 9 24 15l9 1C62 16 69 10 79 8q5-1 5 5l-3 30c9 14 0 28-13 32-10 4-29 4-39-1C16 69 12 56 22 43Z"
        fill={`url(#${id}-porcelain)`}
        stroke={`url(#${id}-rim)`}
        strokeWidth="1.2"
      />
      <circle cx="36" cy="47" r="3.2" fill="#10141f" opacity="0.7" />
      <circle cx="64" cy="47" r="3.2" fill="#10141f" opacity="0.7" />
      <circle cx="35" cy="46" r="1" fill="#ffffff" opacity="0.5" />
      <circle cx="63" cy="46" r="1" fill="#ffffff" opacity="0.5" />
      <path d="M47.6 55.4h4.8L50 58.4Z" fill="#10141f" opacity="0.55" />
    </>
  );
}

const groups: Category[] = ["frame", "effect", "pet", "supply"];

export function CollectionStudio({
  state,
  dispatch,
  today,
  rank,
  status,
  streak,
  still,
}: {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  today: string;
  rank: string;
  status: string;
  streak: number;
  still: boolean;
}) {
  const { stage } = useContext(PetStyleContext);
  const uid = useId().replace(/:/g, "");
  const r = state.rewards ?? freshRewards();
  const en = state.settings.language === "en";
  const t = (vi: string, eng: string) => (en ? eng : vi);

  const rarityName = (rarity: keyof typeof colors) =>
    en
      ? rarity
      : {
          Common: "Thường",
          Rare: "Hiếm",
          Epic: "Sử thi",
          Legendary: "Huyền thoại",
        }[rarity];

  const names = [
    t("Khung avatar", "Decorations"),
    t("Hiệu ứng", "Effects"),
    t("Mochi", "Mochi"),
    t("Hỗ trợ", "Supplies"),
  ];

  const [group, setGroup] = useState<Category>("frame");
  const [preview, setPreview] = useState("");
  const [hovered, setHovered] = useState("");
  const [phase, setPhase] = useState<Chest3DPhase>("idle");
  const [mochiMood, setMochiMood] = useState<Mochi3DMood>("idle");
  const [exportStatus, setExportStatus] = useState<"idle" | "ok" | "err">("idle");

  const activePreviewId = preview || hovered;
  const previewItem = findItem(activePreviewId);
  const equipped = {
    ...r.equipped,
    ...(previewItem && previewItem.group !== "supply"
      ? { [previewItem.group]: previewItem.id }
      : {}),
  };

  const day = r.days[today] ?? emptyDay();
  const week = weekStart(today);
  const special = featured(today);
  const passport = useRef<SVGSVGElement>(null);
  const holoStage = useRef<HTMLDivElement>(null);
  const holoRaf = useRef(0);
  const cardRaf = useRef(0);
  const receipt = findItem(r.lastDrop);
  const quiet = still || r.exam;

  useEffect(() => {
    if (phase !== "shaking" && phase !== "burst" && phase !== "levitate") return;
    const next =
      phase === "shaking" ? "burst" : phase === "burst" ? "levitate" : "reveal";
    const delay = quiet
      ? 0
      : phase === "shaking"
        ? 1100
        : phase === "burst"
          ? 480
          : 850;
    const id = setTimeout(() => setPhase(next), delay);
    return () => clearTimeout(id);
  }, [phase, quiet]);

  useEffect(() => {
    if (phase !== "burst" || !receipt || quiet) return;
    const rarity = receipt.rarity;
    const burstColors =
      rarity === "Legendary"
        ? ["#ffd56e", "#fff3b0", "#ff9f43", "#ffffff"]
        : rarity === "Epic"
          ? ["#b48cff", "#ff7eb6", "#e0c3fc", "#ffffff"]
          : rarity === "Rare"
            ? ["#5bb8ff", "#67e8f9", "#bae6fd", "#ffffff"]
            : ["#cbd5e1", "#e2e8f0", "#ffffff"];
    const baseCount =
      rarity === "Legendary" ? 68 : rarity === "Epic" ? 46 : rarity === "Rare" ? 30 : 16;
    void confetti({
      particleCount: baseCount,
      spread: rarity === "Legendary" ? 100 : 75,
      colors: burstColors,
      disableForReducedMotion: true,
      zIndex: 80,
    });
    if (rarity === "Epic" || rarity === "Legendary") {
      void confetti({
        particleCount: rarity === "Legendary" ? 32 : 20,
        angle: 60,
        spread: 58,
        origin: { x: 0.14, y: 0.62 },
        colors: burstColors,
        disableForReducedMotion: true,
        zIndex: 80,
      });
      void confetti({
        particleCount: rarity === "Legendary" ? 32 : 20,
        angle: 120,
        spread: 58,
        origin: { x: 0.86, y: 0.62 },
        colors: burstColors,
        disableForReducedMotion: true,
        zIndex: 80,
      });
    }
    playCollectSound(rarity === "Legendary" ? "legend" : "chime");
    speak("chest_reward");
  }, [phase, receipt, quiet]);

  useEffect(() => () => {
    cancelAnimationFrame(holoRaf.current);
    cancelAnimationFrame(cardRaf.current);
  }, []);

  function open() {
    if (!r.chests || phase === "shaking" || phase === "burst" || phase === "levitate") return;
    dispatch({
      type: "COLLECTION_OPEN",
      roll: Math.random(),
      pick: Math.random(),
      expected: r.opened,
    });
    setPhase("shaking");
    if (!quiet) playCollectSound("shake");
  }

  function handleCardTilt(e: PointerEvent<HTMLElement>) {
    if (quiet) return;
    const el = e.currentTarget;
    const clientX = e.clientX;
    const clientY = e.clientY;
    cancelAnimationFrame(cardRaf.current);
    cardRaf.current = requestAnimationFrame(() => {
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const px = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
      const py = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
      el.style.setProperty("--card-mx", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--card-my", `${(py * 100).toFixed(1)}%`);
      el.style.setProperty("--card-rx", `${((0.5 - py) * 10).toFixed(2)}deg`);
      el.style.setProperty("--card-ry", `${((px - 0.5) * 12).toFixed(2)}deg`);
    });
  }

  function resetCardTilt(e: PointerEvent<HTMLElement>) {
    const el = e.currentTarget;
    el.style.removeProperty("--card-mx");
    el.style.removeProperty("--card-my");
    el.style.removeProperty("--card-rx");
    el.style.removeProperty("--card-ry");
  }

  function handleHoloMove(e: PointerEvent<HTMLDivElement>) {
    if (quiet || !holoStage.current) return;
    const el = holoStage.current;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (holoRaf.current) return;
    holoRaf.current = requestAnimationFrame(() => {
      holoRaf.current = 0;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const px = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
      const py = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
      el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
      el.style.setProperty("--rx", `${((0.5 - py) * 10).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${((px - 0.5) * 12).toFixed(2)}deg`);
    });
  }

  function resetHolo() {
    const el = holoStage.current;
    if (!el) return;
    el.style.setProperty("--mx", "50%");
    el.style.setProperty("--my", "35%");
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }

  async function exportPassport() {
    if (!passport.current) return;
    try {
      const pngDataUrl = await exportSvgWithEmbeddedImages(passport.current, 720, 784);
      const link = document.createElement("a");
      link.download = "LockIn-Study-Passport.png";
      link.href = pngDataUrl;
      link.click();
      setExportStatus("ok");
    } catch {
      setExportStatus("err");
    }
  }

  const renderArtwork = (i: Item) => {
    if (i.group === "frame") {
      const frame3dUrl = getShop3dAssetUrl("frame", i.id);
      return (
        <span className="collect-discord-frame-stage" aria-hidden="true">
          <span className="collect-discord-avatar-disc">
            <svg viewBox="0 0 104 92" className="collect-discord-mannequin">
              <Mannequin id={`${uid}-${i.id}`} />
            </svg>
          </span>
          <AvatarFrameOverlay frame={i.id} quiet={quiet} />
          {frame3dUrl && (
            <img
              src={frame3dUrl}
              alt=""
              aria-hidden="true"
              width={44}
              height={44}
              decoding="async"
              className="collect-3d-prop collect-3d-prop--layer"
            />
          )}
        </span>
      );
    }
    if (i.group === "effect") {
      return (
        <svg viewBox="0 0 360 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-${i.id}-sky`} cx="50%" cy="20%" r="90%">
              <stop offset="0%" stopColor="#24204a" />
              <stop offset="100%" stopColor="#0c0f1a" />
            </radialGradient>
          </defs>
          <rect width="360" height="220" rx="14" fill={`url(#${uid}-${i.id}-sky)`} />
          <ProfileEffect effect={i.id} />
        </svg>
      );
    }
    if (i.group === "pet") {
      const pet3dUrl = getShop3dAssetUrl("pet", i.id);
      if (pet3dUrl) {
        return (
          <img
            src={pet3dUrl}
            alt=""
            aria-hidden="true"
            width={72}
            height={72}
            decoding="async"
            className="collect-3d-prop"
          />
        );
      }
      return (
        <svg viewBox="0 0 104 92" aria-hidden="true">
          <PetAccessory skin={i.id} layer="back" />
          <Mannequin id={`${uid}-${i.id}`} />
          <PetAccessory skin={i.id} layer="front" />
        </svg>
      );
    }
    const supply3dUrl = getShop3dAssetUrl("supply", i.id);
    if (supply3dUrl) {
      return (
        <img
          src={supply3dUrl}
          alt=""
          aria-hidden="true"
          width={72}
          height={72}
          decoding="async"
          className="collect-3d-prop"
        />
      );
    }
    return <SupplyIcon id={i.id} />;
  };

  const frame = equipped.frame;
  const effect = equipped.effect;
  const pet = findItem(equipped.pet);
  const passportClayUrl = getMochiClayAssetUrl(stage, pet?.id);
  const passportPropUrl =
    (previewItem && previewItem.group !== "effect"
      ? getShop3dAssetUrl(previewItem.group, previewItem.id)
      : null) ??
    (pet ? getShop3dAssetUrl("pet", pet.id) : null) ??
    (frame ? getShop3dAssetUrl("frame", frame) : null);

  const renderItem = (i: Item) => {
    const owned = r.owned.includes(i.id);
    const wearing = r.equipped[i.group] === i.id;
    const cost = priceOn(i, today);

    return (
      <article
        key={i.id}
        className="collect-item"
        data-rarity={i.rarity}
        data-wearing={wearing}
        data-hovered={hovered === i.id}
        style={{ "--rarity-color": colors[i.rarity] } as Record<string, string>}
        onPointerMove={handleCardTilt}
        onMouseEnter={() => setHovered(i.id)}
        onMouseLeave={() => setHovered((cur) => (cur === i.id ? "" : cur))}
        onFocus={() => setHovered(i.id)}
        onBlur={() => setHovered((cur) => (cur === i.id ? "" : cur))}
        onPointerLeave={(e) => {
          resetCardTilt(e);
          setHovered((cur) => (cur === i.id ? "" : cur));
        }}
      >
        <span className="collect-card-sheen" aria-hidden="true" />
        {i.rarity === "Legendary" && (
          <span className="collect-rim" aria-hidden="true">
            <span />
          </span>
        )}
        {wearing && (
          <span className="collect-wearing-badge">
            <Check size={11} strokeWidth={2.6} aria-hidden="true" /> {t("Đang dùng", "Equipped")}
          </span>
        )}
        <button
          className="collect-sample"
          onClick={() => setPreview(i.id)}
          aria-label={t("Xem thử ", "Preview ") + i[en ? "en" : "vi"]}
        >
          <span className="collect-art">
            {renderArtwork(i)}
            <span className="collect-floor" aria-hidden="true" />
          </span>
          <span className="collect-meta">
            <strong>{i[en ? "en" : "vi"]}</strong>
            <span className="collect-rarity">
              <RarityGem color={colors[i.rarity]} />
              {rarityName(i.rarity)}
            </span>
          </span>
        </button>
        <button
          className={`btn collect-action${wearing ? " is-wearing" : owned ? " is-owned" : ""}`}
          disabled={!owned && r.gems < cost}
          onClick={() => {
            dispatch({ type: "COLLECTION_BUY", id: i.id, today });
            setPreview("");
            playCollectSound("pop");
          }}
        >
          {owned ? (
            wearing ? (
              t("Tháo", "Remove")
            ) : (
              t("Trang bị", "Equip")
            )
          ) : (
            <>
              <Gem size={13} strokeWidth={2.2} aria-hidden="true" className="collect-price-gem" />
              {cost}
            </>
          )}
        </button>
      </article>
    );
  };

  const renderFeatured = (i: Item) => {
    const owned = r.owned.includes(i.id);
    const wearing = r.equipped[i.group] === i.id;
    const cost = priceOn(i, today);

    return (
      <article
        className="collect-featured-card"
        data-rarity={i.rarity}
        data-hovered={hovered === i.id}
        style={{ "--rarity-color": colors[i.rarity] } as Record<string, string>}
        onPointerMove={handleCardTilt}
        onMouseEnter={() => setHovered(i.id)}
        onMouseLeave={() => setHovered((cur) => (cur === i.id ? "" : cur))}
        onPointerLeave={(e) => {
          resetCardTilt(e);
          setHovered((cur) => (cur === i.id ? "" : cur));
        }}
      >
        <span className="collect-card-sheen" aria-hidden="true" />
        <span className="collect-rim" aria-hidden="true">
          <span />
        </span>
        <button
          className="collect-featured-stage"
          onClick={() => setPreview(i.id)}
          aria-label={t("Xem thử ", "Preview ") + i[en ? "en" : "vi"]}
        >
          {renderArtwork(i)}
          <span className="collect-floor" aria-hidden="true" />
        </button>
        <div className="collect-featured-info">
          <span className="collect-featured-badge">
            <Sparkles size={12} /> {t("Ưu đãi hôm nay · −25%", "Daily featured · −25%")}
          </span>
          <h4>{i[en ? "en" : "vi"]}</h4>
          <span className="collect-rarity">
            <RarityGem color={colors[i.rarity]} />
            {rarityName(i.rarity)}
          </span>
        </div>
        <div className="collect-featured-cta">
          <button
            className="btn btn-primary"
            disabled={!owned && r.gems < cost}
            onClick={() => {
              dispatch({ type: "COLLECTION_BUY", id: i.id, today });
              setPreview("");
              playCollectSound("pop");
            }}
          >
            {owned ? (
              wearing ? t("Tháo", "Remove") : t("Trang bị", "Equip")
            ) : (
              <>
                <span className="collect-old-price">{i.price}</span>
                <Gem size={14} strokeWidth={2.2} aria-hidden="true" className="collect-price-gem" />
                <span>{cost}</span>
              </>
            )}
          </button>
        </div>
      </article>
    );
  };

  const thisWeek = weekXP(r, week);
  const lastWeek = weekXP(r, addDays(week, -7));
  const rivalMax = Math.max(100, thisWeek, lastWeek);
  const rivalPct = Math.min(100, Math.round((thisWeek / rivalMax) * 100));

  return (
    <section className="collect" data-quiet={quiet} aria-label="LockIn Studio">
      <header>
        <div>
          <h2>{t("Bộ sưu tập", "Collection")}</h2>
        </div>
        <strong className="collect-wallet">
          <Gem size={17} /> {r.gems} Gems · <RollingXP value={r.xp} />
        </strong>
      </header>

      <div className="collect-layout">
        <div className="collect-main">
          <div className="collect-quests">
            <strong>{t("Nhiệm vụ hôm nay", "Daily quests")}</strong>
            {(
              [
                [Math.min(day.blocks, 2), 2, "Focus"],
                [Math.min(day.reviews, 10), 10, t("thẻ", "cards")],
                [Math.min(day.minutes, 30), 30, "min"],
              ] as const
            ).map(([val, max, unit]) => {
              const done = val >= max;
              const pct = Math.min(100, Math.round((val / max) * 100));
              return (
                <span
                  key={unit}
                  className="collect-quest-pill"
                  data-done={done}
                  style={{ "--q-pct": `${pct}%` } as Record<string, string>}
                >
                  {done && <Check size={12} />}
                  {val}/{max} {unit}
                </span>
              );
            })}
          </div>

          <div className="collect-chest" data-phase={phase} data-ready={r.chests > 0}>
            {r.chests > 0 && (
              <span className="collect-rim" aria-hidden="true">
                <span />
              </span>
            )}
            <span className="collect-chest-burst-ring" aria-hidden="true" />
            <span className="collect-chest-icon collect-chest-icon--3d">
              <Mochi3DStage
                mode="chest-3d"
                chestPhase={phase}
                chestReady={r.chests > 0}
                rarity={receipt?.rarity ?? "Legendary"}
                still={quiet}
                ariaLabel={t("Rương Mochi 3D", "Interactive 3D Mochi Chest")}
                onSquish={() => {
                  if (!quiet) playCollectSound("pop");
                }}
              />
            </span>
            <div>
              <strong>
                {t("Rương Mochi", "Mochi chest")} × {r.chests}
              </strong>
              <small>
                {r.chests === 0
                  ? t(
                      `Xong Focus hoặc 3 nhiệm vụ ngày để nhận Rương · Sử thi+ ≤ ${5 - r.pity} lần mở`,
                      `Finish Focus or 3 daily quests for a Chest · Epic+ ≤ ${5 - r.pity} opens`,
                    )
                  : `${t("Sử thi+", "Epic+")} ≤ ${5 - r.pity} ${t("lần mở", "opens")}`}
              </small>
            </div>
            <button
              className="btn btn-primary"
              disabled={!r.chests || phase === "shaking" || phase === "burst" || phase === "levitate"}
              onClick={open}
            >
              {t("Mở rương", "Open chest")}
            </button>
          </div>

          {receipt && (phase === "reveal" || phase === "idle" || phase === "levitate") && (
            <p
              className="collect-reveal"
              role="status"
              data-rarity={receipt.rarity}
              style={{ "--rarity-color": colors[receipt.rarity] } as Record<string, string>}
            >
              <Sparkles size={15} />{" "}
              <strong>{receipt[en ? "en" : "vi"]}</strong> ·{" "}
              <span className="collect-rarity">
                <RarityGem color={colors[receipt.rarity]} />
                {rarityName(receipt.rarity)}
              </span>
              {r.duplicate ? <span className="collect-dup">+ ◆ {r.duplicate}</span> : null}
            </p>
          )}

          {renderFeatured(special)}

          <div className="collect-tabs">
            {groups.map((g, idx) => (
              <button
                className="btn"
                aria-pressed={g === group}
                key={g}
                onClick={() => setGroup(g)}
              >
                {names[idx]}
              </button>
            ))}
          </div>

          <div className="collect-grid">
            {items.filter((i) => i.group === group).map(renderItem)}
          </div>
        </div>

        <aside>
          <section
            className="collect-nitro-preview"
            data-previewing={Boolean(previewItem)}
            data-effect={effect || "none"}
            aria-label={t("Xem thử hồ sơ trực tiếp", "Live Profile Try-On")}
          >
            <div className="collect-nitro-banner">
              {effect ? (
                <svg
                  className="collect-nitro-banner-fx"
                  viewBox="0 0 360 250"
                  preserveAspectRatio="xMidYMid slice"
                  aria-hidden="true"
                >
                  <ProfileEffect effect={effect} />
                </svg>
              ) : null}
              <span className="collect-nitro-badge">
                <Sparkles size={11} aria-hidden="true" />
                {previewItem
                  ? `${t("Đang thử", "Try-on")}: ${previewItem[en ? "en" : "vi"]}`
                  : t("Hồ sơ trực tiếp", "Live Profile")}
              </span>
            </div>
            <div className="collect-nitro-body">
              <div className="collect-nitro-avatar-wrap">
                <img
                  src={state.settings.profileAvatar || passportClayUrl}
                  alt=""
                  width={64}
                  height={64}
                  className="collect-nitro-avatar-img"
                />
                <AvatarFrameOverlay frame={frame} size="full" quiet={quiet} />
              </div>
              <div className="collect-nitro-identity">
                <div className="collect-nitro-name-row">
                  <strong>{state.settings.profileName?.trim() || "Mochi"}</strong>
                  <span className="collect-nitro-rank-pill">{rank}</span>
                </div>
                <p className="collect-nitro-status">{status.slice(0, 48)}</p>
                <div className="collect-nitro-meta">
                  <span>🔥 {streak}</span>
                  <span>·</span>
                  <span>{r.xp} XP</span>
                  <span>·</span>
                  <span>Lv {1 + Math.floor(r.xp / 250)}</span>
                </div>
              </div>
            </div>
            {preview && previewItem && (
              <div className="collect-nitro-tryon-bar">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!r.owned.includes(previewItem.id) && r.gems < priceOn(previewItem, today)}
                  onClick={() => {
                    dispatch({ type: "COLLECTION_BUY", id: previewItem.id, today });
                    setPreview("");
                    playCollectSound("pop");
                  }}
                >
                  {r.owned.includes(previewItem.id)
                    ? r.equipped[previewItem.group] === previewItem.id
                      ? t("Tháo", "Remove")
                      : t("Trang bị ngay", "Equip now")
                    : `${t("Mua", "Buy")} · ${priceOn(previewItem, today)}`}
                </button>
                <button type="button" className="btn" onClick={() => setPreview("")}>
                  {t("Đặt lại", "Reset")}
                </button>
              </div>
            )}
          </section>

          <div className="collect-mochi-room" data-previewing={Boolean(previewItem && previewItem.group === "pet")}>
            <div className="collect-mochi-room-head">
              <span className="collect-mochi-room-title">
                <Sparkles size={13} aria-hidden="true" /> {t("Phòng thử đồ 3D", "3D Mochi Studio")}
              </span>
              <span className="collect-mochi-room-badge">
                {pet ? pet[en ? "en" : "vi"] : t("Mochi nguyên bản", "Classic Clay")}
              </span>
            </div>
            <Mochi3DStage
              mode="mochi-turntable"
              accessory={pet?.id ?? ""}
              mood={mochiMood}
              still={quiet}
              dragHint={t("Kéo xoay 360° · Chạm nắn", "Drag 360° · Tap squish")}
              ariaLabel={t("Mochi 3D xoay 360 độ", "Interactive 360-degree 3D Clay Mochi")}
              onSquish={() => {
                if (!quiet) playCollectSound("pop");
              }}
            />
            <div className="collect-mochi-moods" role="group" aria-label={t("Biểu cảm Mochi 3D", "3D Mochi mood")}>
              {(
                [
                  ["idle", t("Thư giãn", "Chill")],
                  ["happy", t("Vui vẻ", "Joy")],
                  ["focused", t("Tập trung", "Focus")],
                  ["sleepy", t("Ngủ gật", "Sleepy")],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  className="collect-mochi-mood-btn"
                  aria-pressed={mochiMood === m}
                  onClick={() => setMochiMood(m)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={holoStage}
            className="passport-holo-stage"
            data-rarity={previewItem?.rarity ?? (effect ? "Epic" : "Rare")}
            onPointerMove={handleHoloMove}
            onPointerLeave={resetHolo}
          >
            <svg
              ref={passport}
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 360 392"
              role="img"
              aria-label="Study Passport"
            >
              <defs>
                <linearGradient
                  id={`${uid}-sky`}
                  x2="1"
                  y2="1"
                  gradientUnits="objectBoundingBox"
                >
                  <stop stopColor="#132840" />
                  <stop offset="0.52" stopColor="#2b1d54" />
                  <stop offset="1" stopColor="#521f4e" />
                </linearGradient>
                <radialGradient id={`${uid}-aura`} cx="50%" cy="35%" r="55%">
                  <stop offset="0%" stopColor="#ff9f6e" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#16293a" stopOpacity="0" />
                </radialGradient>
                <clipPath id={`${uid}-avatar-clip`}>
                  <circle cx="180" cy="138" r="52" />
                </clipPath>
              </defs>
              <rect width="360" height="392" rx="23" fill={`url(#${uid}-sky)`} />
              <rect width="360" height="392" rx="23" fill={`url(#${uid}-aura)`} />
              <g fill="none" stroke="#8ad1dc" opacity=".2">
                {[78, 108, 140, 174].map((rad) => (
                  <circle key={rad} cx="180" cy="138" r={rad} />
                ))}
              </g>
              <ProfileEffect effect={effect} />
              <g textAnchor="middle" fontFamily="sans-serif" fill="#fff3da">
                <text x="180" y="34" fontSize="11.5" letterSpacing="3.2" opacity="0.86">
                  LOCKIN · STUDY PASSPORT
                </text>
                <circle cx="180" cy="138" r="52" fill="#ffa978" />
                {state.settings.profileAvatar ? (
                  <image
                    href={state.settings.profileAvatar}
                    x="128"
                    y="86"
                    width="104"
                    height="104"
                    preserveAspectRatio="xMidYMid slice"
                    clipPath={`url(#${uid}-avatar-clip)`}
                  />
                ) : (
                  <g>
                    <image
                      href={passportClayUrl}
                      x="130"
                      y="88"
                      width="100"
                      height="100"
                      preserveAspectRatio="xMidYMid meet"
                      clipPath={`url(#${uid}-avatar-clip)`}
                    />
                    <g transform="translate(128 90)">
                      <ellipse cx="30" cy="58" rx="6.2" ry="3.3" fill="#ef8d9e" opacity=".78" />
                      <ellipse cx="70" cy="58" rx="6.2" ry="3.3" fill="#ef8d9e" opacity=".78" />
                      <g fill="#493346">
                        <ellipse cx="36.5" cy="46.5" rx="4.7" ry="5.5" />
                        <ellipse cx="63.5" cy="46.5" rx="4.7" ry="5.5" />
                        <circle cx="34.8" cy="44.2" r="1.9" fill="#fff9ec" />
                        <circle cx="61.8" cy="44.2" r="1.9" fill="#fff9ec" />
                        <circle cx="38.2" cy="49.2" r="0.9" fill="#ffc2aa" />
                        <circle cx="65.2" cy="49.2" r="0.9" fill="#ffc2aa" />
                        <path d="M47 54.5q3-2.6 6 0-2 3.8-3 3.8t-3-3.8Z" fill="#713a45" />
                        <path
                          d={stage === "saved" ? "M42 62q8 7 16-1" : "M43.5 60.5q3.5 5 6.5 0 3 5 6.5 0"}
                          stroke="#713a45"
                          fill="none"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        {stage === "red" && (
                          <path
                            d="M32 53q-11 16 0 15 8 0 0-15zm36 0q-11 16 0 15 8 0 0-15z"
                            fill="#7cdbff"
                          />
                        )}
                        {stage === "worried" && (
                          <path
                            d="m28 40 12-4m20 0 12 4"
                            fill="none"
                            stroke="#a35344"
                            strokeWidth="2.6"
                            strokeLinecap="round"
                          />
                        )}
                        {stage === "watch" && (
                          <text x="84" y="36" fontSize="18" fill="#ffce82">
                            ◷
                          </text>
                        )}
                      </g>
                      {pet?.id && pet.id !== "phones" && <PetAccessory skin={pet.id} layer="front" />}
                    </g>
                  </g>
                )}
                <svg
                  x="110"
                  y="68"
                  width="140"
                  height="140"
                  overflow="visible"
                  pointerEvents="none"
                  viewBox="0 0 100 100"
                >
                  <AvatarFrame frame={frame} />
                </svg>
                <text x="180" y="238" fontSize="24" fontWeight="bold">
                  {rank}
                </text>
                <text x="180" y="268" fontSize="14" opacity="0.88">
                  {status.slice(0, 42)}
                </text>
                <text x="180" y="310" fontSize="18">
                  🔥 {streak} · {r.xp} XP
                </text>
                <text x="180" y="352" fontSize="13" opacity="0.82">
                  {state.settings.profileName?.trim() || 'Mochi'} · Lv {1 + Math.floor(r.xp / 250)}
                </text>
              </g>
            </svg>
            {previewItem && (
              <span className="passport-preview-pill">
                <Sparkles size={11} /> {t("Đang xem thử", "Previewing")}: {previewItem[en ? "en" : "vi"]}
              </span>
            )}
            {passportPropUrl && (
              <img
                src={passportPropUrl}
                alt=""
                aria-hidden="true"
                width={52}
                height={52}
                decoding="async"
                className="passport-3d-prop"
              />
            )}
            <div className="passport-aurora" aria-hidden="true" />
            <div className="passport-holo-sheen" aria-hidden="true" />
            <div className="passport-holo-glare" aria-hidden="true" />
          </div>

          <div className="passport-actions">
            <button className="btn" onClick={() => void exportPassport()}>
              <Download size={15} aria-hidden="true" /> {t("Lưu thẻ học (PNG)", "Save Study Passport PNG")}
            </button>
            {previewItem && (
              <button className="btn" onClick={() => setPreview("")}>
                {t("Kết thúc xem thử", "End preview")}
              </button>
            )}
          </div>

          {exportStatus === "ok" && (
            <p className="collect-export-ok" role="status">
              <Check size={14} /> {t("Đã lưu thẻ học (PNG)", "Saved Study Passport PNG")}
            </p>
          )}
          {exportStatus === "err" && (
            <p role="alert">{t("Xuất ảnh thất bại", "Could not export image")}</p>
          )}

          <div className="collect-rival-card">
            <div className="collect-rival-head">
              <span>
                <Trophy size={14} /> Ghost Rival
              </span>
              <strong>+40 Gems</strong>
            </div>
            <div className="collect-rival-bar" aria-hidden="true">
              <span style={{ width: `${rivalPct}%` }} />
            </div>
            <small>
              {t("Tuần này", "This week")}: {thisWeek} XP · {t("Tuần trước", "Last week")}: {lastWeek} XP
            </small>
          </div>

          <div className="collect-stat-chips">
            <span className="collect-stat-chip">
              <Shield size={13} /> {t("Khiên Streak", "Streak Freeze")}: <strong>{r.freezes}</strong>
            </span>
            <span className="collect-stat-chip">
              <Zap size={13} /> XP ×2: <strong>{r.boosts}</strong>
            </span>
            <span className={r.fever ? "collect-stat-chip is-fever" : "collect-stat-chip"}>
              <Flame size={13} /> {r.fever ? "Fever · " : ""}Combo ×{comboRate(r.chain)}
            </span>
          </div>

          <div className="collect-pref-row">
            <span className="collect-pref-label">
              <Volume2 size={14} /> {t("Bộ âm thanh", "Sound pack")}
            </span>
            <div className="collect-segmented" role="group" aria-label={t("Bộ âm thanh", "Sound pack")}>
              {(
                [
                  ["playful", t("Vui nhộn", "Playful")],
                  ["wood", "Lo-fi"],
                  ["off", t("Tắt", "Off")],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className="collect-seg-btn"
                  aria-pressed={r.pack === val}
                  onClick={() => dispatch({ type: "COLLECTION_PACK", pack: val })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="collect-toggle-row">
            <label htmlFor={`${uid}-floating`}>{t("Đồng hồ Mochi nổi", "Floating Mochi pill")}</label>
            <ToggleSwitch
              id={`${uid}-floating`}
              label={t("Đồng hồ Mochi nổi", "Floating Mochi pill")}
              checked={r.floating}
              onChange={(next) =>
                dispatch({
                  type: "COLLECTION_PREF",
                  pref: "floating",
                  value: next,
                })
              }
            />
          </div>
        </aside>
      </div>
    </section>
  );
}

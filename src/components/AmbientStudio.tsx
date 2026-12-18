import { memo } from 'react';
import {
  Check,
  ChevronDown,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import {
  AMBIENT_LAYERS,
  AMBIENT_PRESETS,
  ambientEngine,
  type AmbientCategory,
  type AmbientWarmthMode,
} from '../lib/ambient';
import { getStrings } from '../lib/i18n';
import { MOTION_EASE } from '../motion';
import '../styles/ui-harmony.css';
import { AmbientLayerVisual } from './AmbientLayerVisual';
import type {
  AmbientLayerId,
  AmbientPresetId,
  AmbientSettings,
  AppLanguage,
  SavedAmbientMix,
} from '../types';

export interface AmbientStudioProps {
  ambient: AmbientSettings;
  language: AppLanguage;
  compact?: boolean;
  onUpdateAmbient: (next: AmbientSettings) => void;
}

const CATEGORIES: AmbientCategory[] = ['rain', 'nature', 'cozy', 'focus'];
const PRESET_LIST = Object.values(AMBIENT_PRESETS);

function AmbientStudioImpl({
  ambient,
  language,
  compact = false,
  onUpdateAmbient,
}: AmbientStudioProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(language).ambientStudio;
  const [mixName, setMixName] = useState('');
  const [continuityOpen, setContinuityOpen] = useState(!compact);
  const [warmthMode, setWarmthMode] = useState<AmbientWarmthMode>(() => ambientEngine.getWarmthMode());

  const handleWarmthChange = (mode: AmbientWarmthMode) => {
    setWarmthMode(mode);
    ambientEngine.setWarmthMode(mode);
  };

  const activeLayerIds = (Object.keys(ambient.layers) as AmbientLayerId[]).filter(
    (id) => (ambient.layers[id] ?? 0) > 0
  );
  const playingCount = ambient.playing ? activeLayerIds.length : 0;

  const togglePlayAll = () => {
    if (!ambient.playing && activeLayerIds.length === 0) {
      const preset = AMBIENT_PRESETS.rainy_night;
      onUpdateAmbient({
        ...ambient,
        playing: true,
        activePresetId: preset.id,
        masterVolume: preset.masterVolume,
        layers: { ...preset.layers },
      });
      return;
    }
    onUpdateAmbient({ ...ambient, playing: !ambient.playing });
  };

  const applyPreset = (presetId: AmbientPresetId) => {
    const preset = AMBIENT_PRESETS[presetId];
    onUpdateAmbient({
      ...ambient,
      playing: true,
      activePresetId: preset.id,
      masterVolume: preset.masterVolume,
      layers: { ...preset.layers },
    });
  };

  const toggleLayer = (layerId: AmbientLayerId, defaultVolume: number) => {
    const nextLayers = { ...ambient.layers };
    const isActive = (nextLayers[layerId] ?? 0) > 0;
    if (isActive) {
      delete nextLayers[layerId];
    } else {
      nextLayers[layerId] = defaultVolume;
    }
    const hasAny = Object.values(nextLayers).some((v) => typeof v === 'number' && v > 0);
    onUpdateAmbient({
      ...ambient,
      playing: hasAny ? true : false,
      activePresetId: null,
      layers: nextLayers,
    });
  };

  const setLayerVolume = (layerId: AmbientLayerId, value: number) => {
    onUpdateAmbient({
      ...ambient,
      activePresetId: null,
      layers: {
        ...ambient.layers,
        [layerId]: Math.max(0.05, Math.min(1, value)),
      },
    });
  };

  const resetMix = () => {
    onUpdateAmbient({
      ...ambient,
      playing: false,
      activePresetId: null,
      layers: {},
    });
  };

  const handleSaveMix = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = mixName.trim();
    if (!trimmed || activeLayerIds.length === 0) return;
    const entry: SavedAmbientMix = {
      id: `mix-${Date.now().toString(36)}`,
      name: trimmed,
      layers: { ...ambient.layers },
      masterVolume: ambient.masterVolume,
    };
    onUpdateAmbient({
      ...ambient,
      savedMixes: [entry, ...ambient.savedMixes].slice(0, 12),
    });
    setMixName('');
  };

  const applySavedMix = (mix: SavedAmbientMix) => {
    onUpdateAmbient({
      ...ambient,
      playing: true,
      activePresetId: null,
      masterVolume: mix.masterVolume,
      layers: { ...mix.layers },
    });
  };

  const deleteSavedMix = (id: string) => {
    onUpdateAmbient({
      ...ambient,
      savedMixes: ambient.savedMixes.filter((m) => m.id !== id),
    });
  };

  return (
    <div className={`ambient-studio${compact ? ' is-compact' : ''}`} data-testid="ambient-studio">
      {/* Master Bar */}
      <div className="ambient-master-bar">
        <div className="ambient-master-left">
          <button
            type="button"
            className={`btn btn-sm${ambient.playing ? ' btn-primary' : ''}`}
            data-testid="ambient-master-toggle"
            onClick={togglePlayAll}
          >
            {ambient.playing ? (
              <Pause size={14} strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <Play size={14} strokeWidth={2.2} aria-hidden="true" />
            )}
            <span>{ambient.playing ? s.pauseAll : s.playAll}</span>
          </button>
          <span className="ambient-status-pill tabular-nums">
            {s.playingCount(playingCount)}
          </span>
        </div>

        <div className="ambient-master-volume">
          <Volume2 size={14} strokeWidth={2} aria-hidden="true" />
          <label htmlFor={`ambient-master-vol-${compact ? 'c' : 'f'}`} className="sr-only">
            {s.masterVolume}
          </label>
          <input
            id={`ambient-master-vol-${compact ? 'c' : 'f'}`}
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={ambient.masterVolume}
            aria-label={s.masterVolume}
            onChange={(e) =>
              onUpdateAmbient({ ...ambient, masterVolume: Number(e.target.value) })
            }
          />
          <span className="tabular-nums">{Math.round(ambient.masterVolume * 100)}%</span>
          <div
            className="ambient-warmth-toggle"
            role="group"
            aria-label={language === 'en' ? 'Tone warmth' : 'Chất âm'}
            data-testid="ambient-warmth-toggle"
          >
            <button
              type="button"
              className={`ambient-warmth-pill${warmthMode === 'lofi' ? ' is-active' : ''}`}
              aria-pressed={warmthMode === 'lofi'}
              onClick={() => handleWarmthChange('lofi')}
            >
              Lofi Velvet
            </button>
            <button
              type="button"
              className={`ambient-warmth-pill${warmthMode === 'natural' ? ' is-active' : ''}`}
              aria-pressed={warmthMode === 'natural'}
              onClick={() => handleWarmthChange('natural')}
            >
              Natural
            </button>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={resetMix}
            aria-label={s.resetMix}
            title={s.resetMix}
          >
            <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
            {!compact && <span>{s.resetMix}</span>}
          </button>
        </div>
      </div>

      {/* Live Multi-Layer Atmosphere Visualizer */}
      {playingCount > 0 && (
        <div className="ambient-live-banner" data-testid="ambient-live-banner">
          <div className="ambient-live-icons" aria-hidden="true">
            {activeLayerIds.slice(0, 5).map((id) => (
              <AmbientLayerVisual
                key={id}
                layerId={id}
                active
                playing={ambient.playing}
                compact
              />
            ))}
          </div>
          <div className="ambient-live-meta">
            <span className="ambient-live-title">
              {ambient.activePresetId
                ? s.presets[ambient.activePresetId]
                : s.playingCount(playingCount)}
            </span>
            <span className="ambient-live-sub">
              {activeLayerIds.map((id) => s.layers[id].title).join(' · ')}
            </span>
          </div>
          <span className="ambient-eq-bars" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </span>
        </div>
      )}

      {ambient.playing && playingCount > 0 && (
        <div
          className="ambient-wave-visualizer"
          data-testid="ambient-wave-visualizer"
          aria-hidden="true"
        >
          {Array.from({ length: 18 }, (_, i) => (
            <span key={i} className="ambient-wave-bar" />
          ))}
        </div>
      )}

      {/* 9 Curated Presets */}
      <div className="ambient-section">
        <span className="ambient-section-label">{s.presetsLabel}</span>
        <div className="ambient-preset-row">
          {PRESET_LIST.map((preset) => {
            const active = ambient.activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`ambient-preset-${preset.id}`}
                className={`ambient-preset-pill${active ? ' is-active' : ''}`}
                onClick={() => applyPreset(preset.id)}
              >
                {active && <Check size={12} strokeWidth={2.4} aria-hidden="true" />}
                <span>{s.presets[preset.id]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 12 Procedural Layers across 4 Categories */}
      <div className="ambient-categories">
        {CATEGORIES.map((cat) => {
          const catLayers = AMBIENT_LAYERS.filter((l) => l.category === cat);
          return (
            <div key={cat} className="ambient-category-group">
              <span className="ambient-section-label">{s.categories[cat]}</span>
              <div className="ambient-layer-grid">
                {catLayers.map((layer) => {
                  const vol = ambient.layers[layer.id] ?? 0;
                  const active = vol > 0;
                  const copy = s.layers[layer.id];
                  const sliderId = `ambient-layer-vol-${compact ? 'c' : 'f'}-${layer.id}`;
                  return (
                    <div
                      key={layer.id}
                      data-category={layer.category}
                      className={`ambient-layer-card${active ? ' is-active' : ''}${active && ambient.playing ? ' is-playing' : ''}`}
                    >
                      <button
                        type="button"
                        data-testid={`ambient-layer-${layer.id}`}
                        className="ambient-layer-toggle"
                        aria-pressed={active}
                        onClick={() => toggleLayer(layer.id, layer.defaultVolume)}
                      >
                        <div className="ambient-layer-head">
                          <AmbientLayerVisual
                            layerId={layer.id}
                            active={active}
                            playing={ambient.playing}
                            compact={compact}
                          />
                          <div className="ambient-layer-copy">
                            <span className="ambient-layer-title">{copy.title}</span>
                            {!compact && <span className="ambient-layer-desc">{copy.desc}</span>}
                          </div>
                        </div>
                      </button>

                      {active && (
                        <div className="ambient-layer-slider-row">
                          <label htmlFor={sliderId} className="sr-only">
                            {copy.title}
                          </label>
                          <input
                            id={sliderId}
                            type="range"
                            min={0.05}
                            max={1}
                            step={0.05}
                            value={vol}
                            aria-label={copy.title}
                            onChange={(e) => setLayerVolume(layer.id, Number(e.target.value))}
                          />
                          <span className="tabular-nums">{Math.round(vol * 100)}%</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Saved Custom Mixes */}
      <div className="ambient-section">
        <span className="ambient-section-label">{s.savedMixesTitle}</span>
        <form className="ambient-mix-row" onSubmit={handleSaveMix}>
          <label htmlFor={`ambient-save-mix-${compact ? 'c' : 'f'}`} className="sr-only">
            {s.saveMixPlaceholder}
          </label>
          <input
            id={`ambient-save-mix-${compact ? 'c' : 'f'}`}
            type="text"
            className="field-input"
            data-testid="ambient-save-mix-input"
            aria-label={s.saveMixPlaceholder}
            placeholder={s.saveMixPlaceholder}
            value={mixName}
            onChange={(e) => setMixName(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-sm"
            data-testid="ambient-save-mix-btn"
            disabled={!mixName.trim() || activeLayerIds.length === 0}
          >
            <Plus size={13} strokeWidth={2.2} aria-hidden="true" />
            <span>{s.saveMixBtn}</span>
          </button>
        </form>

        {ambient.savedMixes.length === 0 ? (
          <p className="ambient-empty-note">{s.noSavedMixes}</p>
        ) : (
          <div className="ambient-mix-list">
            {ambient.savedMixes.map((mix) => (
              <div key={mix.id} className="ambient-mix-chip">
                <button
                  type="button"
                  className="ambient-mix-apply"
                  onClick={() => applySavedMix(mix)}
                >
                  {mix.name}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`${s.deleteMixBtn}: ${mix.name}`}
                  onClick={() => deleteSavedMix(mix.id)}
                >
                  <Trash2 size={12} strokeWidth={2} aria-hidden="true" />
                  <span className="sr-only">{s.deleteMixBtn}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Continuity Options */}
      <div className="ambient-section">
        {compact ? (
          <button
            type="button"
            className="ambient-continuity-trigger"
            aria-expanded={continuityOpen}
            onClick={() => setContinuityOpen((v) => !v)}
          >
            <Sliders size={13} strokeWidth={2} aria-hidden="true" />
            <span>{s.continuityTitle}</span>
            <ChevronDown
              size={14}
              strokeWidth={2}
              aria-hidden="true"
              style={{ transform: continuityOpen ? 'rotate(180deg)' : undefined }}
            />
          </button>
        ) : (
          <span className="ambient-section-label">{s.continuityTitle}</span>
        )}

        <AnimatePresence initial={false}>
          {continuityOpen && (
            <motion.div
              className="ambient-continuity-list"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: prefersReduced ? 0.08 : 0.2, ease: MOTION_EASE }}
            >
              {(
                [
                  ['startWithFocus', s.startWithFocus],
                  ['pauseDuringBreaks', s.pauseDuringBreaks],
                  ['continueAfterFocus', s.continueAfterFocus],
                  ['autoRestoreOnLaunch', s.autoRestoreOnLaunch],
                ] as const
              ).map(([key, label]) => {
                const inputId = `ambient-cont-${compact ? 'c' : 'f'}-${key}`;
                return (
                  <label key={key} htmlFor={inputId} className="ambient-check-row">
                    <input
                      id={inputId}
                      type="checkbox"
                      aria-label={label}
                      checked={ambient[key]}
                      onChange={(e) =>
                        onUpdateAmbient({ ...ambient, [key]: e.target.checked })
                      }
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!compact && <p className="ambient-offline-note">{s.offlineNote}</p>}
    </div>
  );
}

export const AmbientStudio = memo(AmbientStudioImpl);

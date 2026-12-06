import type { Settings, StudyScene, StudySceneSnapshot } from '../types';
import { GLASS_PRESETS } from './appearance';

export const BUILT_IN_SCENES: readonly StudyScene[] = [
  {
    id: 'rainy_night',
    name: 'Đêm mưa yên tĩnh',
    nameEn: 'Rainy Night',
    builtIn: true,
    snapshot: {
      themeMode: 'dark',
      background: {
        kind: 'gradient',
        fit: 'cover',
        solidColor: '#0f172a',
        gradientId: 'midnight-indigo',
        assetKey: null,
        brightness: 0.95,
        dimming: 0.16,
        blurPx: 0,
      },
      glass: { ...GLASS_PRESETS.midnight },
      ambientLayers: { rain: 0.72, thunder: 0.3, hearth: 0.35 },
      ambientPresetId: 'rainy_night',
      ambientMasterVolume: 0.62,
      studyProfile: 'mixed',
      rankEffectIntensity: 'balanced',
      performanceProfile: 'ultra',
    },
  },
  {
    id: 'morning_cafe',
    name: 'Quán cà phê sáng',
    nameEn: 'Morning Cafe',
    builtIn: true,
    snapshot: {
      themeMode: 'light',
      background: {
        kind: 'gradient',
        fit: 'cover',
        solidColor: '#f6efe4',
        gradientId: 'warm-cream',
        assetKey: null,
        brightness: 1,
        dimming: 0.08,
        blurPx: 0,
      },
      glass: { ...GLASS_PRESETS.frosted },
      ambientLayers: { cafe: 0.68, rain: 0.34, hearth: 0.25 },
      ambientPresetId: 'cozy_cafe',
      ambientMasterVolume: 0.58,
      studyProfile: 'mixed',
      rankEffectIntensity: 'balanced',
      performanceProfile: 'ultra',
    },
  },
  {
    id: 'forest_retreat',
    name: 'Khu rừng tĩnh lặng',
    nameEn: 'Forest Retreat',
    builtIn: true,
    snapshot: {
      themeMode: 'light',
      background: {
        kind: 'gradient',
        fit: 'cover',
        solidColor: '#eef5ef',
        gradientId: 'mist-sage',
        assetKey: null,
        brightness: 1,
        dimming: 0.08,
        blurPx: 0,
      },
      glass: { ...GLASS_PRESETS.soft },
      ambientLayers: { forest: 0.74, wind: 0.42, rain: 0.22 },
      ambientPresetId: 'forest_escape',
      ambientMasterVolume: 0.6,
      studyProfile: 'paper',
      rankEffectIntensity: 'balanced',
      performanceProfile: 'ultra',
    },
  },
  {
    id: 'midnight_coding',
    name: 'Lập trình nửa đêm',
    nameEn: 'Midnight Coding',
    builtIn: true,
    snapshot: {
      themeMode: 'dark',
      background: {
        kind: 'gradient',
        fit: 'cover',
        solidColor: '#121216',
        gradientId: 'obsidian-ember',
        assetKey: null,
        brightness: 0.96,
        dimming: 0.14,
        blurPx: 0,
      },
      glass: { ...GLASS_PRESETS.crystal },
      ambientLayers: { rain: 0.5, brown: 0.48, fan: 0.32 },
      ambientPresetId: 'midnight_coding',
      ambientMasterVolume: 0.56,
      studyProfile: 'digital',
      rankEffectIntensity: 'balanced',
      performanceProfile: 'ultra',
    },
  },
  {
    id: 'deep_work',
    name: 'Tập trung sâu',
    nameEn: 'Deep Work',
    builtIn: true,
    snapshot: {
      themeMode: 'light',
      background: {
        kind: 'gradient',
        fit: 'cover',
        solidColor: '#dfe7f2',
        gradientId: 'nordic-slate',
        assetKey: null,
        brightness: 1,
        dimming: 0.1,
        blurPx: 0,
      },
      glass: { ...GLASS_PRESETS.frosted },
      ambientLayers: { brown: 0.65, pink: 0.28, fan: 0.22 },
      ambientPresetId: 'deep_focus',
      ambientMasterVolume: 0.55,
      studyProfile: 'digital',
      rankEffectIntensity: 'minimal',
      performanceProfile: 'ultra',
    },
  },
  {
    id: 'minimal_workspace',
    name: 'Không gian tối giản',
    nameEn: 'Minimal Workspace',
    builtIn: true,
    snapshot: {
      themeMode: 'light',
      background: {
        kind: 'original',
        fit: 'cover',
        solidColor: '#f6efe4',
        gradientId: 'warm-cream',
        assetKey: null,
        brightness: 1,
        dimming: 0.12,
        blurPx: 0,
      },
      glass: { ...GLASS_PRESETS.original },
      ambientLayers: {},
      ambientPresetId: null,
      ambientMasterVolume: 0.5,
      studyProfile: 'mixed',
      rankEffectIntensity: 'minimal',
      performanceProfile: 'battery_saver',
    },
  },
] as const;

export function captureSceneSnapshot(settings: Settings, name?: string): StudySceneSnapshot {
  return {
    ...(name ? { name } : {}),
    themeMode: settings.themeMode,
    background: {
      kind: settings.background.kind,
      fit: settings.background.fit,
      solidColor: settings.background.solidColor,
      gradientId: settings.background.gradientId,
      assetKey: settings.background.assetKey,
      brightness: settings.background.brightness,
      dimming: settings.background.dimming,
      blurPx: settings.background.blurPx,
    },
    glass: { ...settings.glass },
    ambientLayers: { ...settings.ambient.layers },
    ambientPresetId: settings.ambient.activePresetId,
    ambientMasterVolume: settings.ambient.masterVolume,
    studyProfile: settings.studyProfile,
    rankEffectIntensity: settings.rankEffectIntensity,
    performanceProfile: settings.performanceProfile,
  };
}

function makeSceneId(): string {
  return `scene-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createCustomScene(settings: Settings, name: string): StudyScene {
  const cleanName = name.trim() || 'My Study Scene';
  return {
    id: makeSceneId(),
    name: cleanName,
    builtIn: false,
    createdAt: new Date().toISOString(),
    snapshot: captureSceneSnapshot(settings, cleanName),
  };
}

export function renameCustomScene(
  scenes: readonly StudyScene[],
  id: string,
  name: string
): StudyScene[] {
  const cleanName = name.trim();
  if (!cleanName) return [...scenes];
  return scenes.map((s) =>
    s.id === id && !s.builtIn
      ? { ...s, name: cleanName, snapshot: { ...s.snapshot, name: cleanName } }
      : s
  );
}

export function duplicateStudyScene(
  scenes: readonly StudyScene[],
  scene: StudyScene
): StudyScene[] {
  const copyName = `${scene.name} (Copy)`;
  const duplicated: StudyScene = {
    id: makeSceneId(),
    name: copyName,
    builtIn: false,
    createdAt: new Date().toISOString(),
    snapshot: {
      ...scene.snapshot,
      name: copyName,
      background: { ...scene.snapshot.background },
      glass: { ...scene.snapshot.glass },
      ambientLayers: { ...scene.snapshot.ambientLayers },
    },
  };
  return [...scenes, duplicated];
}

export function deleteCustomScene(scenes: readonly StudyScene[], id: string): StudyScene[] {
  return scenes.filter((s) => s.id !== id || s.builtIn);
}

/**
 * Applies a Study Scene onto current Settings while saving a 1-click restore snapshot.
 *
 * HARD SAFETY RULE: NEVER modifies `focusGuardEnabled`, `headDownMonitoringEnabled`,
 * `drowsinessEnabled`, or `postureGuardEnabled`. Scenes never silently enable camera
 * or opt-in monitoring.
 */
export function applyStudySceneToSettings(
  currentSettings: Settings,
  scene: StudyScene
): Partial<Settings> {
  const snap = scene.snapshot;
  const hasAmbientLayers = Object.keys(snap.ambientLayers).length > 0;
  return {
    previousSceneSnapshot: captureSceneSnapshot(currentSettings),
    activeSceneId: scene.id,
    theme: snap.themeMode,
    themeMode: snap.themeMode,
    background: {
      ...currentSettings.background,
      kind: snap.background.kind,
      fit: snap.background.fit,
      solidColor: snap.background.solidColor,
      gradientId: snap.background.gradientId,
      assetKey: snap.background.assetKey,
      brightness: snap.background.brightness,
      dimming: snap.background.dimming,
      blurPx: snap.background.blurPx,
    },
    glass: { ...snap.glass },
    ambient: {
      ...currentSettings.ambient,
      layers: { ...snap.ambientLayers },
      activePresetId: snap.ambientPresetId,
      masterVolume: snap.ambientMasterVolume,
      playing: hasAmbientLayers ? currentSettings.ambient.playing : false,
    },
    studyProfile: snap.studyProfile,
    rankEffectIntensity: snap.rankEffectIntensity,
    performanceProfile: snap.performanceProfile,
  };
}

/**
 * Restores Settings from `previousSceneSnapshot`.
 *
 * HARD SAFETY RULE: NEVER modifies `focusGuardEnabled`, `headDownMonitoringEnabled`,
 * `drowsinessEnabled`, or `postureGuardEnabled`.
 */
export function restorePreviousScene(currentSettings: Settings): Partial<Settings> | null {
  const prev = currentSettings.previousSceneSnapshot;
  if (!prev) return null;
  const hasAmbientLayers = Object.keys(prev.ambientLayers).length > 0;
  return {
    previousSceneSnapshot: null,
    activeSceneId: null,
    theme: prev.themeMode,
    themeMode: prev.themeMode,
    background: {
      ...currentSettings.background,
      kind: prev.background.kind,
      fit: prev.background.fit,
      solidColor: prev.background.solidColor,
      gradientId: prev.background.gradientId,
      assetKey: prev.background.assetKey,
      brightness: prev.background.brightness,
      dimming: prev.background.dimming,
      blurPx: prev.background.blurPx,
    },
    glass: { ...prev.glass },
    ambient: {
      ...currentSettings.ambient,
      layers: { ...prev.ambientLayers },
      activePresetId: prev.ambientPresetId,
      masterVolume: prev.ambientMasterVolume,
      playing: hasAmbientLayers ? currentSettings.ambient.playing : false,
    },
    studyProfile: prev.studyProfile,
    rankEffectIntensity: prev.rankEffectIntensity,
    performanceProfile: prev.performanceProfile,
  };
}

/**
 * Collects every custom background `assetKey` still referenced anywhere in Settings
 * (current background, recent history, saved study scenes, or previous restore snapshot)
 * so media cleanup never deletes an asset still used by a scene.
 */
export function collectReferencedMediaKeys(settings: Settings): Set<string> {
  const keys = new Set<string>();
  if (settings.background.assetKey) {
    keys.add(settings.background.assetKey);
  }
  for (const item of settings.background.recent ?? []) {
    if (item?.assetKey) keys.add(item.assetKey);
  }
  for (const scene of settings.studyScenes ?? []) {
    if (scene?.snapshot?.background?.assetKey) {
      keys.add(scene.snapshot.background.assetKey);
    }
  }
  if (settings.previousSceneSnapshot?.background?.assetKey) {
    keys.add(settings.previousSceneSnapshot.background.assetKey);
  }
  return keys;
}

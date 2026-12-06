import type { Settings, StudyProfileId } from '../types';

export interface StudyProfileRules {
  phoneDetectionEnabled: boolean;
  awayDetectionEnabled: boolean;
  lookingAwayEnabled: boolean;
  headDownMonitoringEnabled: boolean;
  drowsinessEnabled: boolean;
  postureGuardEnabled: boolean;
}

export interface StudyProfileTolerances {
  yawLimitDeg: number;
  pitchUpLimitDeg: number;
  pitchDownLimitDeg: number;
  eyeLookSideLimit: number;
  recoveryHoldSec: number;
}

export interface StudyProfileDefinition {
  id: StudyProfileId;
  rules: StudyProfileRules;
  tolerances: StudyProfileTolerances;
}

export interface ResolvedFocusGuardRules extends StudyProfileRules, StudyProfileTolerances {
  studyProfile: StudyProfileId;
}

export const STUDY_PROFILES: Record<StudyProfileId, StudyProfileDefinition> = {
  mixed: {
    id: 'mixed',
    rules: {
      phoneDetectionEnabled: true,
      awayDetectionEnabled: true,
      lookingAwayEnabled: true,
      headDownMonitoringEnabled: false,
      drowsinessEnabled: false,
      postureGuardEnabled: false,
    },
    tolerances: {
      yawLimitDeg: 28,
      pitchUpLimitDeg: -24,
      pitchDownLimitDeg: 50,
      eyeLookSideLimit: 0.68,
      recoveryHoldSec: 2.5,
    },
  },
  digital: {
    id: 'digital',
    rules: {
      phoneDetectionEnabled: true,
      awayDetectionEnabled: true,
      lookingAwayEnabled: true,
      headDownMonitoringEnabled: false,
      drowsinessEnabled: false,
      postureGuardEnabled: false,
    },
    tolerances: {
      yawLimitDeg: 22,
      pitchUpLimitDeg: -22,
      pitchDownLimitDeg: 46,
      eyeLookSideLimit: 0.6,
      recoveryHoldSec: 2.5,
    },
  },
  paper: {
    id: 'paper',
    rules: {
      phoneDetectionEnabled: true,
      awayDetectionEnabled: true,
      lookingAwayEnabled: true,
      headDownMonitoringEnabled: false,
      drowsinessEnabled: false,
      postureGuardEnabled: false,
    },
    tolerances: {
      yawLimitDeg: 38,
      pitchUpLimitDeg: -28,
      pitchDownLimitDeg: 60,
      eyeLookSideLimit: 0.78,
      recoveryHoldSec: 3.0,
    },
  },
  video_lecture: {
    id: 'video_lecture',
    rules: {
      phoneDetectionEnabled: true,
      awayDetectionEnabled: true,
      lookingAwayEnabled: true,
      headDownMonitoringEnabled: false,
      drowsinessEnabled: false,
      postureGuardEnabled: false,
    },
    tolerances: {
      yawLimitDeg: 34,
      pitchUpLimitDeg: -26,
      pitchDownLimitDeg: 55,
      eyeLookSideLimit: 0.74,
      recoveryHoldSec: 3.5,
    },
  },
  custom: {
    id: 'custom',
    rules: {
      phoneDetectionEnabled: true,
      awayDetectionEnabled: true,
      lookingAwayEnabled: true,
      headDownMonitoringEnabled: false,
      drowsinessEnabled: false,
      postureGuardEnabled: false,
    },
    tolerances: {
      yawLimitDeg: 28,
      pitchUpLimitDeg: -24,
      pitchDownLimitDeg: 50,
      eyeLookSideLimit: 0.68,
      recoveryHoldSec: 2.5,
    },
  },
};

export function isStudyProfileId(value: unknown): value is StudyProfileId {
  return (
    value === 'mixed' ||
    value === 'digital' ||
    value === 'paper' ||
    value === 'video_lecture' ||
    value === 'custom'
  );
}

/**
 * Returns a partial Settings update applying the chosen Study Profile.
 * Selecting `'custom'` preserves the user's existing independent rule toggles.
 */
export function applyStudyProfile(
  settings: Settings,
  profileId: StudyProfileId
): Partial<Settings> {
  if (profileId === 'custom') {
    return {
      studyProfile: 'custom',
      phoneDetectionEnabled: settings.phoneDetectionEnabled,
      awayDetectionEnabled: settings.awayDetectionEnabled,
      lookingAwayEnabled: settings.lookingAwayEnabled,
      headDownMonitoringEnabled: settings.headDownMonitoringEnabled,
      drowsinessEnabled: settings.drowsinessEnabled,
      postureGuardEnabled: settings.postureGuardEnabled,
    };
  }
  const def = STUDY_PROFILES[profileId];
  return {
    studyProfile: profileId,
    ...def.rules,
  };
}

/**
 * Resolves effective Focus Guard 2.0 rule gates and yaw/pitch/gaze tolerances from Settings.
 */
export function resolveFocusGuardRules(settings: Partial<Settings>): ResolvedFocusGuardRules {
  const profileId: StudyProfileId = isStudyProfileId(settings.studyProfile)
    ? settings.studyProfile
    : 'mixed';
  const def = STUDY_PROFILES[profileId];

  return {
    studyProfile: profileId,
    phoneDetectionEnabled:
      typeof settings.phoneDetectionEnabled === 'boolean'
        ? settings.phoneDetectionEnabled
        : def.rules.phoneDetectionEnabled,
    awayDetectionEnabled:
      typeof settings.awayDetectionEnabled === 'boolean'
        ? settings.awayDetectionEnabled
        : def.rules.awayDetectionEnabled,
    lookingAwayEnabled:
      typeof settings.lookingAwayEnabled === 'boolean'
        ? settings.lookingAwayEnabled
        : def.rules.lookingAwayEnabled,
    headDownMonitoringEnabled:
      typeof settings.headDownMonitoringEnabled === 'boolean'
        ? settings.headDownMonitoringEnabled
        : def.rules.headDownMonitoringEnabled,
    drowsinessEnabled:
      typeof settings.drowsinessEnabled === 'boolean'
        ? settings.drowsinessEnabled
        : def.rules.drowsinessEnabled,
    postureGuardEnabled:
      typeof settings.postureGuardEnabled === 'boolean'
        ? settings.postureGuardEnabled
        : def.rules.postureGuardEnabled,
    ...def.tolerances,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DrowsinessTracker,
  extractFaceStateMetrics,
  type DrowsinessAlert,
  type DrowsinessObservation,
  type DrowsinessStepResult,
} from '../lib/drowsiness';
import {
  extractEyeGazeMetrics,
  extractHeadPoseDegrees,
  FocusGuardTracker,
  extractFaceBox,
  parseObjectDetections,
  type DistractionReason,
  type FocusGuardAlert,
  type FocusGuardObservation,
  type FocusGuardStepResult,
} from '../lib/focus-guard';
import {
  createInitialSessionQuality,
  FocusQualityTracker,
} from '../lib/focus-quality';
import {
  GestureTracker,
  parseGestureResult,
  type ExitPhase,
  type GestureAction,
  type GestureFrame,
  type GestureStepResult,
} from '../lib/gestures';
import {
  extractFaceGeometry,
  PostureTracker,
  type PostureAlert,
  type PostureIssueKind,
  type PostureObservation,
  type PostureStepResult,
} from '../lib/posture';
import {
  createAsyncDetectors,
  createAsyncGestures,
  type AsyncDetectors,
  type AsyncGestures,
} from '../lib/vision-engine';
import {
  buildPreviewFace,
  publishFace,
  publishHands,
  publishPhone,
  setPreviewStream,
} from '../lib/tracking-preview';
import type { AppLanguage, FocusSessionQuality } from '../types';

export type FocusGuardStatus =
  | 'idle'
  | 'starting'
  | 'watching'
  | 'distracted'
  | 'denied'
  | 'unsupported'
  | 'error';

export interface FocusGuardAutoPauseEvent {
  awaySec: number;
  timestampMs: number;
}

export interface FocusGuardState {
  status: FocusGuardStatus;
  reason: DistractionReason | null;
  distractedSec: number;
  phoneSec: number;
  thresholdSec: number;
  phoneThresholdSec: number;
  lastAlert: FocusGuardAlert | null;
  errorMessage: string | null;
  cameraActive: boolean;
  /** True while the eyes look heavy / closed (drowsiness detector). */
  drowsy: boolean;
  drowsySec: number;
  /** True while hand-gesture recognition is running. */
  gesturesActive: boolean;
  gesturePhase: ExitPhase;
  /** 0..1 progress of the palm→fist exit gesture (bucketed to 0.1). */
  gestureProgress: number;
  /** Active ergonomic posture warning (`slouch` | `tilt` | null). */
  postureIssue: PostureIssueKind | null;
  postureSec: number;
  /** Live Focus Quality % & alert telemetry for the current focus session. */
  sessionQuality: FocusSessionQuality;
}

export interface UseFocusGuardResult extends FocusGuardState {
  getSessionQuality: () => FocusSessionQuality;
  resetSessionQuality: () => void;
}

export interface UseFocusGuardOptions {
  /** True ONLY when an active focus session is running (never break, paused, or idle). */
  isFocusActive: boolean;
  /** Mirrors `settings.focusGuardEnabled`. */
  enabled: boolean;
  /** Mirrors `settings.focusGuardThresholdSec` (default: 90). */
  thresholdSec?: number;
  /** Mirrors `settings.phoneThresholdSec` (default: 15). */
  phoneThresholdSec?: number;
  /** Independent rule gate: phone detection (default: true). */
  phoneDetectionEnabled?: boolean;
  /** Independent rule gate: away / left-desk detection (default: true). */
  awayDetectionEnabled?: boolean;
  /** Independent rule gate: sideways / upward looking-away detection (default: true). */
  lookingAwayEnabled?: boolean;
  /** Independent rule gate: head-down monitoring (default: false to protect paper/book study). */
  headDownMonitoringEnabled?: boolean;
  /** Optional profile-derived yaw tolerance in degrees. */
  yawLimitDeg?: number;
  /** Optional profile-derived sideways eye gaze threshold. */
  eyeLookSideLimit?: number;
  /** Optional profile-derived steady-focus recovery duration in seconds. */
  recoveryHoldSec?: number;
  /** Mirrors `settings.drowsinessEnabled` (default: false; runs only while the guard runs). */
  drowsinessEnabled?: boolean;
  /** Mirrors `settings.postureGuardEnabled` (default: false; runs only while the guard runs). */
  postureGuardEnabled?: boolean;
  /** Mirrors `settings.postureThresholdSec` (default: 45). */
  postureThresholdSec?: number;
  /** Optional active session ID; changing to a new session resets session quality telemetry cleanly. */
  sessionId?: string | null;
  /** Run hand-gesture recognition (camera stays on while true, even without the guard). */
  gesturesActive?: boolean;
  /** Mirrors `settings.gestureSwapHands`. */
  gestureSwapHands?: boolean;
  /** Active app language for camera error messages (default: 'vi'). */
  language?: AppLanguage;
  onAlert?: (alert: FocusGuardAlert) => void;
  onAutoPause?: (event: FocusGuardAutoPauseEvent) => void;
  onDrowsy?: (alert: DrowsinessAlert) => void;
  onPostureAlert?: (alert: PostureAlert) => void;
  onGesture?: (action: GestureAction) => void;
  /** Attach `window.__ontapGuardDebug` in DEV mode (default: true). */
  registerDebug?: boolean;
}

export interface FocusGuardDebugApi {
  inject: (obs: FocusGuardObservation | FocusGuardObservation[]) => FocusGuardStepResult;
  injectDrowsy: (obs: DrowsinessObservation | DrowsinessObservation[]) => DrowsinessStepResult;
  injectPosture: (obs: PostureObservation | PostureObservation[]) => PostureStepResult;
  injectGesture: (frames: GestureFrame | GestureFrame[]) => GestureStepResult;
  getSessionQuality: () => FocusSessionQuality;
  resetSessionQuality: () => void;
  getState: () => FocusGuardState;
  reset: () => void;
}

declare global {
  interface Window {
    __ontapGuardDebug?: FocusGuardDebugApi;
  }
}

const FACE_POLL_MS = 500; // ~2 Hz FaceLandmarker; ObjectDetector runs every 2nd tick (~1 Hz)
const HAND_POLL_MS = 90; // ~11 Hz GestureRecognizer — swipes need a fast sample rate
/** Hand landmarks older than this are treated as unknown by the phone check. */
const HAND_SHARE_MAX_AGE_MS = 700;
const MAX_STALLED_FRAME_TICKS = 10; // 5s of identical video.currentTime => stalled webcam

function createIdleState(thresholdSec: number, phoneThresholdSec = 15): FocusGuardState {
  return {
    status: 'idle',
    reason: null,
    distractedSec: 0,
    phoneSec: 0,
    thresholdSec,
    phoneThresholdSec,
    lastAlert: null,
    errorMessage: null,
    cameraActive: false,
    drowsy: false,
    drowsySec: 0,
    gesturesActive: false,
    gesturePhase: 'idle',
    gestureProgress: 0,
    postureIssue: null,
    postureSec: 0,
    sessionQuality: createInitialSessionQuality(),
  };
}

function classifyMediaError(
  err: unknown,
  lang: AppLanguage
): {
  status: 'denied' | 'unsupported' | 'error';
  message: string;
} {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';

  if (
    name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError'
  ) {
    return {
      status: 'denied',
      message:
        lang === 'en'
          ? 'Camera permission denied for Focus Guard.'
          : 'Chưa cấp quyền camera cho Giám sát tập trung.',
    };
  }

  if (
    name === 'NotFoundError' ||
    name === 'DevicesNotFoundError' ||
    name === 'OverconstrainedError'
  ) {
    return {
      status: 'unsupported',
      message:
        lang === 'en'
          ? 'No available camera found on this device.'
          : 'Không tìm thấy camera khả dụng trên thiết bị.',
    };
  }

  return {
    status: 'error',
    message:
      lang === 'en'
        ? 'Could not open camera (it may be in use by another app).'
        : 'Không thể mở camera (có thể đang được ứng dụng khác sử dụng).',
  };
}

function stopStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped tracks
    }
  }
}

export function useFocusGuard({
  isFocusActive,
  enabled,
  thresholdSec = 90,
  phoneThresholdSec = 15,
  phoneDetectionEnabled = true,
  awayDetectionEnabled = true,
  lookingAwayEnabled = true,
  headDownMonitoringEnabled = false,
  yawLimitDeg,
  eyeLookSideLimit,
  recoveryHoldSec,
  drowsinessEnabled = false,
  postureGuardEnabled = false,
  postureThresholdSec = 45,
  sessionId = null,
  gesturesActive = false,
  gestureSwapHands = false,
  language = 'vi',
  onAlert,
  onAutoPause,
  onDrowsy,
  onPostureAlert,
  onGesture,
  registerDebug = true,
}: UseFocusGuardOptions): UseFocusGuardResult {
  const safeThreshold = Math.max(1, thresholdSec);
  const safePhoneThreshold = Math.max(3, phoneThresholdSec);
  const safePostureThreshold = Math.max(5, postureThresholdSec);
  const guardActive = isFocusActive && enabled;
  const cameraNeeded = guardActive || gesturesActive;

  const [state, setState] = useState<FocusGuardState>(() =>
    createIdleState(safeThreshold, safePhoneThreshold)
  );

  const stateRef = useRef<FocusGuardState>(state);
  const onAlertRef = useRef(onAlert);
  const onAutoPauseRef = useRef(onAutoPause);
  const onDrowsyRef = useRef(onDrowsy);
  const onPostureAlertRef = useRef(onPostureAlert);
  const onGestureRef = useRef(onGesture);
  const thresholdRef = useRef<number>(safeThreshold);
  const phoneThresholdRef = useRef<number>(safePhoneThreshold);
  const guardActiveRef = useRef(guardActive);
  const drowsyEnabledRef = useRef(drowsinessEnabled);
  const postureEnabledRef = useRef(postureGuardEnabled);
  const gesturesActiveRef = useRef(gesturesActive);
  const swapHandsRef = useRef(gestureSwapHands);
  const languageRef = useRef<AppLanguage>(language);

  const trackerRef = useRef<FocusGuardTracker>(
    new FocusGuardTracker({
      thresholdSec: safeThreshold,
      phoneThresholdSec: safePhoneThreshold,
      phoneDetectionEnabled,
      awayDetectionEnabled,
      lookingAwayEnabled,
      headDownMonitoringEnabled,
      yawLimitDeg,
      eyeLookSideLimit,
      recoveryHoldSec,
    })
  );
  const drowsyRef = useRef<DrowsinessTracker>(new DrowsinessTracker());
  const postureRef = useRef<PostureTracker>(new PostureTracker({ thresholdSec: safePostureThreshold }));
  const qualityRef = useRef<FocusQualityTracker>(new FocusQualityTracker());
  const gestureRef = useRef<GestureTracker>(new GestureTracker());
  const detectorsRef = useRef<AsyncDetectors | null>(null);
  const detectorsPromiseRef = useRef<Promise<AsyncDetectors> | null>(null);
  const gestureModelRef = useRef<AsyncGestures | null>(null);
  const gestureModelPromiseRef = useRef<Promise<AsyncGestures | null> | null>(null);
  const gestureModelFailedRef = useRef(false);
  /** Camera was released because the gesture-only start failed; the guard must reopen it later. */
  const cameraReleasedRef = useRef(false);
  const [cameraRetry, setCameraRetry] = useState(0);
  const cameraSessionIdRef = useRef(0);
  const lastDetectorTsRef = useRef<number>(0);
  const lastGestureTsRef = useRef<number>(0);

  const ensureDetectors = (): Promise<AsyncDetectors> => {
    if (detectorsRef.current) {
      return Promise.resolve(detectorsRef.current);
    }
    if (!detectorsPromiseRef.current) {
      detectorsPromiseRef.current = createAsyncDetectors()
        .then((handle) => {
          detectorsRef.current = handle;
          return handle;
        })
        .finally(() => {
          detectorsPromiseRef.current = null;
        });
    }
    return detectorsPromiseRef.current;
  };

  const ensureGestureModel = (): Promise<AsyncGestures | null> => {
    if (gestureModelRef.current) {
      return Promise.resolve(gestureModelRef.current);
    }
    if (gestureModelFailedRef.current) {
      return Promise.resolve(null);
    }
    if (!gestureModelPromiseRef.current) {
      gestureModelPromiseRef.current = createAsyncGestures()
        .then((handle) => {
          gestureModelRef.current = handle;
          return handle;
        })
        .catch(() => {
          gestureModelFailedRef.current = true;
          return null;
        })
        .finally(() => {
          gestureModelPromiseRef.current = null;
        });
    }
    return gestureModelPromiseRef.current;
  };

  const ensureDetectorsRef = useRef(ensureDetectors);
  const ensureGestureModelRef = useRef(ensureGestureModel);

  // Keep refs synchronized outside render
  useEffect(() => {
    stateRef.current = {
      ...state,
      thresholdSec: safeThreshold,
      phoneThresholdSec: safePhoneThreshold,
    };
    onAlertRef.current = onAlert;
    onAutoPauseRef.current = onAutoPause;
    onDrowsyRef.current = onDrowsy;
    onPostureAlertRef.current = onPostureAlert;
    onGestureRef.current = onGesture;
    thresholdRef.current = safeThreshold;
    phoneThresholdRef.current = safePhoneThreshold;
    drowsyEnabledRef.current = drowsinessEnabled;
    postureEnabledRef.current = postureGuardEnabled;
    swapHandsRef.current = gestureSwapHands;
    languageRef.current = language;
    ensureDetectorsRef.current = ensureDetectors;
    ensureGestureModelRef.current = ensureGestureModel;
  });

  useEffect(() => {
    trackerRef.current.updateConfig({
      thresholdSec: safeThreshold,
      phoneThresholdSec: safePhoneThreshold,
      phoneDetectionEnabled,
      awayDetectionEnabled,
      lookingAwayEnabled,
      headDownMonitoringEnabled,
      yawLimitDeg,
      eyeLookSideLimit,
      recoveryHoldSec,
    });
  }, [
    safeThreshold,
    safePhoneThreshold,
    phoneDetectionEnabled,
    awayDetectionEnabled,
    lookingAwayEnabled,
    headDownMonitoringEnabled,
    yawLimitDeg,
    eyeLookSideLimit,
    recoveryHoldSec,
  ]);

  useEffect(() => {
    if (!drowsinessEnabled) {
      drowsyRef.current.reset();
    }
  }, [drowsinessEnabled]);

  useEffect(() => {
    if (!postureGuardEnabled) {
      postureRef.current.reset();
    }
  }, [postureGuardEnabled]);

  useEffect(() => {
    postureRef.current.setThresholdSec(safePostureThreshold);
  }, [safePostureThreshold]);

  const getSessionQuality = useCallback((): FocusSessionQuality => {
    return qualityRef.current.getSnapshot();
  }, []);

  const resetSessionQuality = useCallback((): void => {
    qualityRef.current.reset();
    const fresh = qualityRef.current.getSnapshot();
    setState((prev) => ({ ...prev, sessionQuality: fresh }));
  }, []);

  // Reset session quality telemetry automatically when a new focus session ID starts
  const lastSessionIdRef = useRef<string | null>(sessionId);
  useEffect(() => {
    if (sessionId && sessionId !== lastSessionIdRef.current) {
      qualityRef.current.reset();
      postureRef.current.reset();
    }
    lastSessionIdRef.current = sessionId;
  }, [sessionId]);

  // Guard on/off while the camera keeps running for gestures: reset distraction state and lazy-load guard models if needed.
  useEffect(() => {
    guardActiveRef.current = guardActive;
    if (guardActive && cameraReleasedRef.current) {
      // Gesture-only start had failed and freed the camera: open it again for the guard.
      cameraReleasedRef.current = false;
      setCameraRetry((n) => n + 1);
    }
    trackerRef.current.reset();
    drowsyRef.current.reset();
    postureRef.current.reset();
    const sessionId = cameraSessionIdRef.current;

    if (!guardActive) {
      setState((prev) => {
        if (!prev.cameraActive) return prev;
        return {
          ...prev,
          status: 'idle',
          reason: null,
          distractedSec: 0,
          lastAlert: null,
          drowsy: false,
          drowsySec: 0,
          postureIssue: null,
          postureSec: 0,
        };
      });
      return;
    }

    if (detectorsRef.current) {
      setState((prev) =>
        prev.cameraActive
          ? {
              ...prev,
              status: 'watching',
              reason: null,
              distractedSec: 0,
              lastAlert: null,
              drowsy: false,
              drowsySec: 0,
            }
          : prev
      );
      return;
    }

    // Camera may already be active for gestures — lazy-load face/object models now.
    if (stateRef.current.cameraActive) {
      setState((prev) =>
        prev.cameraActive
          ? {
              ...prev,
              status: 'starting',
              reason: null,
              distractedSec: 0,
              lastAlert: null,
              drowsy: false,
              drowsySec: 0,
            }
          : prev
      );
      void ensureDetectorsRef
        .current()
        .then(() => {
          if (cameraSessionIdRef.current !== sessionId || !guardActiveRef.current) return;
          setState((prev) => (prev.cameraActive ? { ...prev, status: 'watching' } : prev));
        })
        .catch(() => {
          if (cameraSessionIdRef.current !== sessionId || !guardActiveRef.current) return;
          setState((prev) => ({
            ...prev,
            status: 'error',
            errorMessage:
              languageRef.current === 'en'
                ? 'Could not initialize local AI detection models.'
                : 'Không thể khởi tạo mô hình nhận diện cục bộ.',
          }));
        });
    }
  }, [guardActive]);

  useEffect(() => {
    gesturesActiveRef.current = gesturesActive;
    gestureRef.current.reset();
    const sessionId = cameraSessionIdRef.current;

    if (!gesturesActive) {
      setState((prev) =>
        prev.cameraActive
          ? { ...prev, gesturesActive: false, gesturePhase: 'idle', gestureProgress: 0 }
          : prev
      );
      return;
    }

    if (gestureModelRef.current) {
      setState((prev) =>
        prev.cameraActive
          ? { ...prev, gesturesActive: true, gesturePhase: 'idle', gestureProgress: 0 }
          : prev
      );
      return;
    }

    // Camera may already be active for guard — lazy-load gesture model now.
    if (stateRef.current.cameraActive && !gestureModelFailedRef.current) {
      void ensureGestureModelRef.current().then((handle) => {
        if (cameraSessionIdRef.current !== sessionId || !gesturesActiveRef.current) return;
        setState((prev) =>
          prev.cameraActive
            ? { ...prev, gesturesActive: Boolean(handle), gesturePhase: 'idle', gestureProgress: 0 }
            : prev
        );
      });
    }
  }, [gesturesActive]);

  // Close cached models on unmount
  useEffect(() => {
    return () => {
      detectorsRef.current?.close();
      detectorsRef.current = null;
      gestureModelRef.current?.close();
      gestureModelRef.current = null;
    };
  }, []);

  /** Applies a drowsiness step to callbacks; returns whether the user currently looks drowsy. */
  const applyDrowsyStep = (step: DrowsinessStepResult) => {
    if (step.triggerAlert) onDrowsyRef.current?.(step.triggerAlert);
    return step.isDrowsy;
  };

  /** Applies a gesture step: fires the action and returns the bucketed HUD progress. */
  const applyGestureStep = (step: GestureStepResult) => {
    if (step.action) onGestureRef.current?.(step.action);
    return { phase: step.exitPhase, progress: Math.round(step.exitProgress * 10) / 10 };
  };

  // DEV debug bridge for Playwright testing without a physical webcam
  useEffect(() => {
    if (!import.meta.env.DEV || !registerDebug || typeof window === 'undefined') {
      return;
    }

    const commit = (patch: Partial<FocusGuardState>) => {
      const next = {
        ...stateRef.current,
        ...patch,
        thresholdSec: thresholdRef.current,
        phoneThresholdSec: phoneThresholdRef.current,
      };
      stateRef.current = next;
      setState(next);
    };

    const debugApi: FocusGuardDebugApi = {
      inject: (input) => {
        const list = Array.isArray(input) ? input : [input];
        let lastStep = trackerRef.current.getSnapshot();
        let emittedAlert: FocusGuardAlert | null = null;
        for (const obs of list) {
          lastStep = trackerRef.current.update(obs);
          qualityRef.current.recordSample(obs.timestampMs, !lastStep.isDistracted);
          if (lastStep.triggerAlert) {
            emittedAlert = lastStep.triggerAlert;
            qualityRef.current.recordAlert(lastStep.triggerAlert.reason);
            onAlertRef.current?.(lastStep.triggerAlert);
          }
          if (lastStep.shouldAutoPause) {
            onAutoPauseRef.current?.({
              awaySec: lastStep.continuousAwaySec,
              timestampMs: obs.timestampMs,
            });
          }
        }
        commit({
          status: lastStep.isDistracted ? 'distracted' : 'watching',
          reason: lastStep.reason,
          distractedSec: lastStep.distractedSec,
          phoneSec: lastStep.phoneSec,
          lastAlert: emittedAlert ?? stateRef.current.lastAlert,
          sessionQuality: qualityRef.current.getSnapshot(),
          errorMessage: null,
        });
        return lastStep;
      },
      injectDrowsy: (input) => {
        const list = Array.isArray(input) ? input : [input];
        let last: DrowsinessStepResult | null = null;
        for (const obs of list) {
          last = drowsyRef.current.update(obs);
          if (last.triggerAlert) {
            qualityRef.current.recordAlert('drowsy');
          }
          applyDrowsyStep(last);
        }
        if (last) {
          commit({
            drowsy: last.isDrowsy,
            drowsySec: last.drowsySec,
            sessionQuality: qualityRef.current.getSnapshot(),
          });
        }
        return last as DrowsinessStepResult;
      },
      injectPosture: (input) => {
        const list = Array.isArray(input) ? input : [input];
        let last: PostureStepResult | null = null;
        for (const obs of list) {
          last = postureRef.current.update(obs);
          if (last.triggerAlert) {
            qualityRef.current.recordAlert('posture');
            onPostureAlertRef.current?.(last.triggerAlert);
          }
        }
        if (last) {
          commit({
            status: stateRef.current.status === 'idle' ? 'watching' : stateRef.current.status,
            postureIssue: last.issue,
            postureSec: last.poorPostureSec,
            sessionQuality: qualityRef.current.getSnapshot(),
          });
        }
        return last as PostureStepResult;
      },
      injectGesture: (input) => {
        const list = Array.isArray(input) ? input : [input];
        let last: GestureStepResult | null = null;
        for (const frame of list) {
          last = gestureRef.current.update(frame);
          applyGestureStep(last);
        }
        if (last) commit({ gesturePhase: last.exitPhase, gestureProgress: last.exitProgress });
        return last as GestureStepResult;
      },
      getSessionQuality: () => qualityRef.current.getSnapshot(),
      resetSessionQuality: () => {
        qualityRef.current.reset();
        commit({ sessionQuality: qualityRef.current.getSnapshot() });
      },
      getState: () => stateRef.current,
      reset: () => {
        trackerRef.current.reset();
        drowsyRef.current.reset();
        postureRef.current.reset();
        qualityRef.current.reset();
        gestureRef.current.reset();
        const idle = createIdleState(thresholdRef.current);
        stateRef.current = idle;
        setState(idle);
      },
    };

    window.__ontapGuardDebug = debugApi;
    return () => {
      if (window.__ontapGuardDebug === debugApi) {
        delete window.__ontapGuardDebug;
      }
    };
  }, [registerDebug]);

  // Camera + offscreen <video> + MediaPipe inference lifecycle
  useEffect(() => {
    const tracker = trackerRef.current;
    const drowsy = drowsyRef.current;
    const posture = postureRef.current;
    const quality = qualityRef.current;
    const gestures = gestureRef.current;
    const activeThreshold = thresholdRef.current;
    cameraSessionIdRef.current += 1;

    if (!cameraNeeded) {
      tracker.reset();
      drowsy.reset();
      posture.reset();
      gestures.reset();
      setState((prev) =>
        prev.status === 'idle' &&
        prev.distractedSec === 0 &&
        prev.reason === null &&
        !prev.cameraActive &&
        prev.errorMessage === null &&
        prev.lastAlert === null &&
        !prev.gesturesActive &&
        prev.postureIssue === null
          ? prev
          : {
              ...createIdleState(activeThreshold),
              sessionQuality: quality.getSnapshot(),
            }
      );
      return;
    }

    let cancelled = false;
    let stream: MediaStream | null = null;
    let watchedTracks: MediaStreamTrack[] = [];
    let offscreenVideo: HTMLVideoElement | null = null;
    let pollTimer: number | null = null;
    let handTimer: number | null = null;
    let inFlight = false;
    let handInFlight = false;
    let faceFailures = 0;
    let handFailures = 0;
    let tickCount = 0;
    let lastVideoTime = -1;
    let lastHandVideoTime = -1;
    /** Latest hand landmarks from the gesture loop, shared with the face loop for phone checks. */
    let latestHands: { sets: { x: number; y: number }[][]; at: number } | null = null;
    let stalledFrameTicks = 0;
    let videoStalled = false;

    tracker.reset();
    drowsy.reset();
    posture.reset();
    gestures.reset();
    setState({
      ...createIdleState(activeThreshold),
      status: guardActiveRef.current ? 'starting' : 'idle',
    });

    const failWith = (status: FocusGuardStatus, message: string) => {
      setState({ ...createIdleState(thresholdRef.current), status, errorMessage: message });
    };

    const handleTrackEnded = () => {
      if (cancelled) return;
      cleanupMedia();
      tracker.reset();
      failWith(
        'error',
        languageRef.current === 'en'
          ? 'Camera was disconnected.'
          : 'Camera đã bị ngắt kết nối.'
      );
    };

    const cleanupMedia = () => {
      for (const track of watchedTracks) {
        track.removeEventListener('ended', handleTrackEnded);
      }
      watchedTracks = [];
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (handTimer !== null) {
        window.clearInterval(handTimer);
        handTimer = null;
      }
      if (offscreenVideo) {
        try {
          offscreenVideo.pause();
        } catch {
          // Ignore
        }
        offscreenVideo.srcObject = null;
        offscreenVideo = null;
      }
      setPreviewStream(null);
      stopStreamTracks(stream);
      stream = null;
    };

    const videoReady = () =>
      Boolean(
        offscreenVideo &&
          offscreenVideo.readyState >= 2 &&
          offscreenVideo.videoWidth > 0 &&
          offscreenVideo.videoHeight > 0
      );

    const startGuard = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) {
          failWith(
            'unsupported',
            languageRef.current === 'en'
              ? 'This device or browser does not support camera access.'
              : 'Thiết bị hoặc trình duyệt không hỗ trợ camera.'
          );
        }
        return;
      }

      // 1. Acquire webcam stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 640 },
            height: { ideal: 480 },
            facingMode: 'user',
          },
          audio: false,
        });
      } catch (err) {
        if (!cancelled) {
          const classified = classifyMediaError(err, languageRef.current);
          failWith(classified.status, classified.message);
        }
        return;
      }

      if (cancelled) {
        cleanupMedia();
        return;
      }

      watchedTracks = stream.getVideoTracks();
      for (const track of watchedTracks) {
        track.addEventListener('ended', handleTrackEnded);
      }

      // 2. Detached offscreen <video> (NEVER added to DOM or rendered visibly)
      offscreenVideo = document.createElement('video');
      offscreenVideo.muted = true;
      offscreenVideo.playsInline = true;
      offscreenVideo.autoplay = true;
      offscreenVideo.srcObject = stream;

      try {
        await offscreenVideo.play();
      } catch {
        // readyState check guards inference
      }
      if (!cancelled) setPreviewStream(stream);

      if (cancelled) {
        cleanupMedia();
        return;
      }

      // 3. Lazy-load ONLY the local MediaPipe models currently needed
      const wantGuardNow = guardActiveRef.current;
      const wantGesturesNow = gesturesActiveRef.current;
      const [detectorsOutcome, gestureOutcome] = await Promise.allSettled([
        wantGuardNow ? ensureDetectorsRef.current() : Promise.resolve(null),
        wantGesturesNow ? ensureGestureModelRef.current() : Promise.resolve(null),
      ]);

      if (cancelled) {
        cleanupMedia();
        return;
      }

      if (wantGuardNow && detectorsOutcome.status === 'rejected') {
        cleanupMedia();
        failWith(
          'error',
          languageRef.current === 'en'
            ? 'Could not initialize local AI detection models.'
            : 'Không thể khởi tạo mô hình nhận diện cục bộ.'
        );
        return;
      }

      const gestureReady = Boolean(
        gestureModelRef.current ||
          (gestureOutcome.status === 'fulfilled' && gestureOutcome.value !== null)
      );

      // If camera was opened ONLY for gestures and the gesture model failed, release camera cleanly.
      if (!guardActiveRef.current && wantGesturesNow && !gestureReady) {
        // Gestures are optional: release the camera quietly (no "camera error" on the guard pill)
        // and let the guard reopen it when a focus session starts.
        cleanupMedia();
        cameraReleasedRef.current = true;
        setState(createIdleState(thresholdRef.current));
        return;
      }
      cameraReleasedRef.current = false;

      setState({
        ...createIdleState(thresholdRef.current),
        status: guardActiveRef.current
          ? detectorsRef.current
            ? 'watching'
            : 'starting'
          : 'idle',
        cameraActive: true,
        gesturesActive: gesturesActiveRef.current && gestureReady,
      });

      // If guard turned on while camera was acquiring stream and detectors aren't loaded yet, load now.
      if (guardActiveRef.current && !detectorsRef.current) {
        void ensureDetectorsRef
          .current()
          .then(() => {
            if (!cancelled && guardActiveRef.current) {
              setState((prev) => (prev.cameraActive ? { ...prev, status: 'watching' } : prev));
            }
          })
          .catch(() => {
            if (!cancelled) {
              cleanupMedia();
              failWith(
                'error',
                languageRef.current === 'en'
                  ? 'Could not initialize local AI detection models.'
                  : 'Không thể khởi tạo mô hình nhận diện cục bộ.'
              );
            }
          });
      }

      // 4a. Frozen-frame check + Face/object loop @ 2 Hz (ObjectDetector adapts 1 Hz -> 2 Hz on phone/look-down)
      let phoneCandidateHotTicks = 0;
      let lastLookDownHot = false;
      pollTimer = window.setInterval(async () => {
        if (cancelled || inFlight || !offscreenVideo) return;
        if (!videoReady()) return;

        // Frozen-frame guard runs whenever camera is active (even in gesture-only mode)
        const currentVideoTime = offscreenVideo.currentTime;
        if (lastVideoTime >= 0 && Math.abs(currentVideoTime - lastVideoTime) < 1e-4) {
          videoStalled = true;
          stalledFrameTicks += 1;
          if (stalledFrameTicks >= MAX_STALLED_FRAME_TICKS) {
            cleanupMedia();
            tracker.reset();
            drowsy.reset();
            gestures.reset();
            failWith(
              'error',
              languageRef.current === 'en'
                ? 'Camera feed stalled (frames stopped updating).'
                : 'Tín hiệu camera bị treo (khung hình không cập nhật).'
            );
          }
          return;
        }
        lastVideoTime = currentVideoTime;
        stalledFrameTicks = 0;
        videoStalled = false;

        if (!guardActiveRef.current || !detectorsRef.current) return;

        inFlight = true;
        try {
          tickCount += 1;
          const nowMs = Date.now();
          const detectorTs = Math.max(Math.round(performance.now()), lastDetectorTsRef.current + 1);
          lastDetectorTsRef.current = detectorTs;

          // Run ObjectDetector @ 2 Hz when a phone candidate was recently seen or head/eyes look down; 1 Hz otherwise.
          const runObjects = tickCount % 2 === 1 || phoneCandidateHotTicks > 0 || lastLookDownHot;
          if (phoneCandidateHotTicks > 0) phoneCandidateHotTicks -= 1;

          const frame = await detectorsRef.current.detect(offscreenVideo, detectorTs, runObjects);
          // Camera may have been closed while the worker was busy.
          if (cancelled || !offscreenVideo) return;
          faceFailures = 0;
          const faceResult = frame.face;
          const hasFace = (faceResult.faceLandmarks?.length ?? 0) > 0;
          const matrixData = faceResult.facialTransformationMatrixes?.[0]?.data;
          const pose =
            hasFace && matrixData && matrixData.length >= 16
              ? extractHeadPoseDegrees(matrixData)
              : null;
          const gaze = hasFace ? extractEyeGazeMetrics(faceResult.faceBlendshapes) : null;
          const faceState = hasFace ? extractFaceStateMetrics(faceResult.faceBlendshapes) : null;
          publishFace(
            hasFace
              ? buildPreviewFace(
                  faceResult.faceLandmarks?.[0],
                  { eyeClosure: faceState?.eyeClosure, yawDeg: pose?.yaw, pitchDeg: pose?.pitch },
                  nowMs
                )
              : null
          );

          const obs: FocusGuardObservation = {
            timestampMs: nowMs,
            hasFace,
            yawDeg: pose?.yaw,
            pitchDeg: pose?.pitch,
            rollDeg: pose?.roll,
            eyeLookDown: gaze?.eyeLookDown,
            eyeLookSide: gaze?.eyeLookSide,
          };

          let parsedPhoneForPreview: { score: number; box: { x: number; y: number; w: number; h: number } } | null = null;
          let rejectedPhoneForPreview: { score: number; box: { x: number; y: number; w: number; h: number } } | null = null;
          if (runObjects && frame.objects) {
            const objResult = frame.objects;
            // Hands are "known" only while the gesture loop runs and its sample is fresh;
            // otherwise phone geometry falls back to stricter face-relative rules.
            const handsFresh =
              gesturesActiveRef.current &&
              gestureModelRef.current !== null &&
              latestHands !== null &&
              nowMs - latestHands.at < HAND_SHARE_MAX_AGE_MS;
            const parsed = parseObjectDetections(
              objResult.detections,
              offscreenVideo.videoWidth,
              offscreenVideo.videoHeight,
              undefined,
              undefined,
              undefined,
              {
                faceBox: hasFace ? extractFaceBox(faceResult.faceLandmarks?.[0]) : null,
                hands: handsFresh && latestHands ? latestHands.sets : undefined,
              }
            );
            obs.phoneNearHand = parsed.phoneNearHand;
            obs.phoneNearFace = parsed.phoneNearFace;
            if (parsed.rejectedPhone) {
              rejectedPhoneForPreview = { score: parsed.rejectedPhone.score, box: parsed.rejectedPhone.box };
            }
            obs.hasPerson = parsed.hasPerson;
            obs.hasPhone = parsed.hasPhone;
            obs.phoneScore = parsed.phoneScore;
            obs.phoneAreaRatio = parsed.phoneAreaRatio;
            obs.phoneAspectRatio = parsed.phoneAspectRatio;
            obs.phoneCenterX = parsed.phoneCenterX;
            obs.phoneCenterY = parsed.phoneCenterY;
            obs.phoneNearPerson = parsed.phoneNearPerson;
            if (parsed.hasPhone) {
              phoneCandidateHotTicks = 6; // stay at 2 Hz for 3s to track phone/occlusion tightly
              if (parsed.phoneBox) {
                parsedPhoneForPreview = { score: parsed.phoneScore, box: parsed.phoneBox };
              }
            }
          }

          const step = tracker.update(obs);

          // Update adaptive 2 Hz trigger for next tick based on calibrated pitch & downward gaze
          const deltaPitchNow = pose ? pose.pitch - step.baselinePitchDeg : 0;
          lastLookDownHot =
            (pose !== null && deltaPitchNow >= 10) ||
            (gaze !== null && gaze.eyeLookDown >= 0.45);

          // Red box only when the sample counts as a phone; everything else is drawn grey ("bỏ qua").
          if (runObjects) {
            const counted =
              parsedPhoneForPreview !== null && (step.reason === 'phone' || step.phoneSampleValid);
            const ignored = counted ? null : (parsedPhoneForPreview ?? rejectedPhoneForPreview);
            publishPhone(
              counted && parsedPhoneForPreview
                ? { ...parsedPhoneForPreview, counted: true, at: nowMs }
                : ignored
                  ? { ...ignored, counted: false, at: nowMs }
                  : null
            );
          }

          // Drowsiness runs on the same face sample (pitch relative to calibrated baseline)
          let isDrowsy = false;
          let drowsySec = 0;
          if (drowsyEnabledRef.current) {
            const dStep = drowsy.update({
              timestampMs: nowMs,
              hasFace: hasFace && faceState !== null,
              eyeClosure: faceState?.eyeClosure,
              eyeLookDown: faceState?.eyeLookDown,
              jawOpen: faceState?.jawOpen,
              smile: faceState?.smile,
              pitchDeltaDeg: pose ? pose.pitch - step.baselinePitchDeg : undefined,
            });
            if (dStep.triggerAlert) {
              quality.recordAlert('drowsy');
            }
            isDrowsy = applyDrowsyStep(dStep);
            drowsySec = dStep.drowsySec;
          }

          // Ergonomic sitting posture runs on the same FaceLandmarker landmarks + roll/pitch (zero extra model)
          let postureIssue: PostureIssueKind | null = null;
          let postureSec = 0;
          if (postureEnabledRef.current) {
            const geom = hasFace ? extractFaceGeometry(faceResult.faceLandmarks?.[0]) : null;
            const pStep = posture.update({
              timestampMs: nowMs,
              hasFace: hasFace && geom !== null && pose !== null,
              faceCenterY: geom?.faceCenterY,
              faceHeight: geom?.faceHeight,
              rollDeg: pose?.roll,
              pitchDeg: pose?.pitch,
              eyeLookDown: gaze?.eyeLookDown,
              isDistractedOrDrowsy: step.isDistracted || isDrowsy,
            });
            postureIssue = pStep.issue;
            postureSec = pStep.poorPostureSec;
            if (pStep.triggerAlert) {
              quality.recordAlert('posture');
              onPostureAlertRef.current?.(pStep.triggerAlert);
            }
          }

          // Record live Focus Quality % sample
          quality.recordSample(nowMs, !step.isDistracted && !isDrowsy);

          // A dozing head tilts down: report it as drowsiness, not "looking away".
          if (step.triggerAlert && !(isDrowsy && step.triggerAlert.reason === 'looking_away')) {
            quality.recordAlert(step.triggerAlert.reason);
            onAlertRef.current?.(step.triggerAlert);
          }
          if (step.shouldAutoPause) {
            onAutoPauseRef.current?.({ awaySec: step.continuousAwaySec, timestampMs: nowMs });
          }

          const liveQuality = quality.getSnapshot();

          setState((prev) => {
            const nextStatus: FocusGuardStatus = step.isDistracted ? 'distracted' : 'watching';
            const nextAlert = step.triggerAlert ?? prev.lastAlert;
            if (
              prev.status === nextStatus &&
              prev.reason === step.reason &&
              Math.floor(prev.distractedSec) === Math.floor(step.distractedSec) &&
              Math.floor(prev.phoneSec) === Math.floor(step.phoneSec) &&
              prev.lastAlert === nextAlert &&
              prev.cameraActive &&
              prev.drowsy === isDrowsy &&
              Math.floor(prev.drowsySec) === Math.floor(drowsySec) &&
              prev.postureIssue === postureIssue &&
              Math.floor(prev.postureSec) === Math.floor(postureSec) &&
              prev.sessionQuality.score === liveQuality.score &&
              prev.sessionQuality.totalSec === liveQuality.totalSec
            ) {
              return prev;
            }
            return {
              ...prev,
              status: nextStatus,
              reason: step.reason,
              distractedSec: step.distractedSec,
              phoneSec: step.phoneSec,
              lastAlert: nextAlert,
              errorMessage: null,
              cameraActive: true,
              drowsy: isDrowsy,
              drowsySec,
              postureIssue,
              postureSec,
              sessionQuality: liveQuality,
            };
          });
        } catch {
          // A single bad frame is ignored; repeated failures (worker crashed / timed out) rebuild
          // the detectors, which falls back to the main thread if the worker cannot recover.
          faceFailures += 1;
          if (faceFailures >= 3 && detectorsRef.current) {
            faceFailures = 0;
            detectorsRef.current = null;
            void ensureDetectorsRef.current().catch(() => {});
          }
        } finally {
          inFlight = false;
        }
      }, FACE_POLL_MS);

      // 4b. Hand-gesture loop @ ~11 Hz — skips stalled or duplicate video frames
      handTimer = window.setInterval(async () => {
        if (cancelled || handInFlight || videoStalled || !offscreenVideo || !gestureModelRef.current) {
          return;
        }
        if (!gesturesActiveRef.current || !videoReady()) {
          publishHands([]);
          return;
        }
        const handVideoTime = offscreenVideo.currentTime;
        if (lastHandVideoTime >= 0 && Math.abs(handVideoTime - lastHandVideoTime) < 1e-4) {
          return;
        }
        lastHandVideoTime = handVideoTime;
        handInFlight = true;
        try {
          const ts = Math.max(Math.round(performance.now()), lastGestureTsRef.current + 1);
          lastGestureTsRef.current = ts;
          const result = await gestureModelRef.current.recognize(offscreenVideo, ts);
          if (cancelled || !gesturesActiveRef.current) return;
          handFailures = 0;
          const nowHands = Date.now();
          latestHands = { sets: (result.landmarks ?? []).map((lm) => lm.map((p) => ({ x: p.x, y: p.y }))), at: nowHands };
          publishHands(
            (result.landmarks ?? []).map((lm, i) => {
              const label = (result.handedness?.[i]?.[0]?.categoryName || '').toLowerCase();
              const isLeft = swapHandsRef.current ? label !== 'left' : label === 'left';
              return {
                points: lm.map((p) => ({ x: p.x, y: p.y })),
                side: isLeft ? ('left' as const) : ('right' as const),
                gesture: result.gestures?.[i]?.[0]?.categoryName ?? 'None',
                at: nowHands,
              };
            })
          );
          const gStep = gestures.update({
            timestampMs: Date.now(),
            hands: parseGestureResult(result, swapHandsRef.current),
          });
          const hud = applyGestureStep(gStep);
          setState((prev) =>
            prev.gesturePhase === hud.phase && prev.gestureProgress === hud.progress
              ? prev
              : { ...prev, gesturePhase: hud.phase, gestureProgress: hud.progress }
          );
        } catch {
          handFailures += 1;
          if (handFailures >= 3 && gestureModelRef.current) {
            handFailures = 0;
            gestureModelRef.current = null;
            void ensureGestureModelRef.current().catch(() => {});
          }
        } finally {
          handInFlight = false;
        }
      }, HAND_POLL_MS);
    };

    void startGuard();

    return () => {
      cancelled = true;
      cleanupMedia();
      tracker.reset();
      drowsy.reset();
      posture.reset();
      gestures.reset();
    };
  }, [cameraNeeded, cameraRetry]);

  return {
    ...state,
    thresholdSec: safeThreshold,
    phoneThresholdSec: safePhoneThreshold,
    getSessionQuality,
    resetSessionQuality,
  };
}

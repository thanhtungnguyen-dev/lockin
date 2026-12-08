import { Link2, Moon, Music, Play, ShieldCheck, Waves, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  memo,
  type ClipboardEvent,
  type FormEvent,
  type RefObject,
} from 'react';
import { getStrings } from '../../lib/i18n';
import type { ParsedMusicEmbed } from '../../lib/youtube';
import { subscribeYouTubeIframe } from '../../lib/youtube-bridge';
import { LAYOUT_SPRING, MOTION_EASE } from '../../motion';
import type { AmbientSettings, AppLanguage, MusicVfxIntensity, MusicVfxMode } from '../../types';
import { AmbientStudio } from '../AmbientStudio';

interface FocusAudioPanelProps {
  lang: AppLanguage;
  soundTab: 'ambient' | 'youtube';
  setSoundTab: (tab: 'ambient' | 'youtube') => void;
  ambient: AmbientSettings;
  onUpdateAmbient: (next: AmbientSettings) => void;
  isDesktop: boolean;
  youtubeInput: string;
  youtubeInputRef: RefObject<HTMLInputElement | null>;
  youtubeInvalid: boolean;
  activeEmbedUrl: string | null;
  activeMusicEmbed: ParsedMusicEmbed | null;
  musicIframeRef: RefObject<HTMLIFrameElement | null>;
  musicTitle: string;
  ytSlept: boolean;
  onSleepYoutube: () => void;
  onWakeYoutube: () => void;
  onSubmitYoutube: (e: FormEvent) => void;
  onPasteYoutube: (e: ClipboardEvent<HTMLInputElement>) => void;
  onYoutubeInputChange: (val: string) => void;
  onChangeYoutubeLink: () => void;
  onStopYoutube: () => void;
  musicVfxMode: MusicVfxMode;
  musicVfxIntensity: MusicVfxIntensity;
  musicVfxShake: boolean;
  onUpdateMusicVfx: (partial: {
    musicVfxMode?: MusicVfxMode;
    musicVfxIntensity?: MusicVfxIntensity;
    musicVfxShake?: boolean;
  }) => void;
}

export const FocusAudioPanel = memo(function FocusAudioPanel({
  lang,
  soundTab,
  setSoundTab,
  ambient,
  onUpdateAmbient,
  isDesktop,
  youtubeInput,
  youtubeInputRef,
  youtubeInvalid,
  activeEmbedUrl,
  activeMusicEmbed,
  musicIframeRef,
  musicTitle,
  ytSlept,
  onSleepYoutube,
  onWakeYoutube,
  onSubmitYoutube,
  onPasteYoutube,
  onYoutubeInputChange,
  onChangeYoutubeLink,
  onStopYoutube,
  musicVfxMode,
  musicVfxIntensity,
  musicVfxShake,
  onUpdateMusicVfx,
}: FocusAudioPanelProps) {
  const prefersReduced = useReducedMotion();
  const s = getStrings(lang);
  const quickTransition = prefersReduced
    ? { duration: 0.01 }
    : { duration: 0.22, ease: MOTION_EASE };

  return (
    <div className="focus-side-card focus-sound-card">
      <div className="focus-sound-header">
        <div className="focus-sound-tabs" role="tablist" aria-label={s.focus.youtubeTitle}>
          <button
            type="button"
            role="tab"
            aria-selected={soundTab === 'ambient'}
            className={`focus-sound-tab${soundTab === 'ambient' ? ' is-active' : ''}`}
            data-testid="focus-tab-ambient"
            onClick={() => setSoundTab('ambient')}
          >
            {soundTab === 'ambient' && (
              <motion.span
                layoutId="focus-sound-tab-bg"
                className="focus-sound-tab-bg"
                transition={prefersReduced ? { duration: 0.01 } : LAYOUT_SPRING}
              />
            )}
            <Waves size={14} strokeWidth={2} aria-hidden="true" />
            <span>{s.focus.tabAmbient}</span>
            {ambient.playing &&
              Object.values(ambient.layers).some((v) => (v ?? 0) > 0) && (
                <span className="focus-sound-live-dot" aria-hidden="true" />
              )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={soundTab === 'youtube'}
            className={`focus-sound-tab${soundTab === 'youtube' ? ' is-active' : ''}`}
            data-testid="focus-tab-youtube"
            onClick={() => setSoundTab('youtube')}
          >
            {soundTab === 'youtube' && (
              <motion.span
                layoutId="focus-sound-tab-bg"
                className="focus-sound-tab-bg"
                transition={prefersReduced ? { duration: 0.01 } : LAYOUT_SPRING}
              />
            )}
            <Music size={14} strokeWidth={2} aria-hidden="true" />
            <span>YouTube / Spotify</span>
            {activeEmbedUrl && !ytSlept && (
              <span className="focus-sound-live-dot" aria-hidden="true" />
            )}
          </button>
        </div>
        {isDesktop && soundTab === 'youtube' && (
          <span
            className="focus-yt-adblock-badge"
            title={
              lang === 'en'
                ? 'YouTube ad filtering enabled'
                : 'Đã bật lọc quảng cáo YouTube'
            }
          >
            <ShieldCheck size={13} strokeWidth={2} aria-hidden="true" />
            <span>{lang === 'en' ? 'Ad-free' : 'Lọc QC'}</span>
          </span>
        )}
      </div>

      {soundTab === 'ambient' && (
        <div className="focus-ambient-panel" data-testid="focus-ambient-panel">
          <AmbientStudio
            compact
            ambient={ambient}
            language={lang}
            onUpdateAmbient={onUpdateAmbient}
          />
        </div>
      )}

      <div className={soundTab === 'youtube' ? 'focus-yt-panel' : 'focus-yt-panel is-hidden-tab'}>
        <p className="focus-side-hint">{s.focus.youtubeHint}</p>

        <form className="focus-yt-form" onSubmit={onSubmitYoutube}>
          <label htmlFor="focus-youtube-url" className="sr-only">
            {s.focus.youtubeTitle}
          </label>
          <input
            ref={youtubeInputRef}
            id="focus-youtube-url"
            type="url"
            className="field-input"
            aria-label={s.focus.youtubeTitle}
            placeholder={
              lang === 'en'
                ? 'Paste a YouTube or Spotify link...'
                : 'Dán link YouTube hoặc Spotify...'
            }
            value={youtubeInput}
            onPaste={onPasteYoutube}
            onChange={(e) => onYoutubeInputChange(e.target.value)}
          />
          {activeEmbedUrl && (
            <div className="focus-yt-controls">
              <button
                type="button"
                className="btn btn-sm"
                onClick={onChangeYoutubeLink}
              >
                <Link2 size={14} strokeWidth={2} aria-hidden="true" />
                <span>{s.focus.youtubeChange}</span>
              </button>
              {!ytSlept && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  data-testid="yt-sleep-btn"
                  title={
                    lang === 'en'
                      ? 'Unload player to free ~200 MB RAM'
                      : 'Ngắt trình phát để giải phóng ~200 MB RAM'
                  }
                  onClick={onSleepYoutube}
                >
                  <Moon size={13} strokeWidth={2} aria-hidden="true" />
                  <span>{lang === 'en' ? 'Free RAM' : 'Ngắt nhẹ RAM'}</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onStopYoutube}
              >
                <X size={14} strokeWidth={2} aria-hidden="true" />
                <span>{s.focus.youtubeClear}</span>
              </button>
            </div>
          )}
        </form>

        <AnimatePresence initial={false}>
          {youtubeInvalid && (
            <motion.p
              key="yt-error"
              className="form-error-msg"
              role="alert"
              initial={prefersReduced ? false : { opacity: 0, x: 8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -8 }}
              transition={quickTransition}
            >
              {s.focus.youtubeInvalid}
            </motion.p>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {activeEmbedUrl && ytSlept && (
            <motion.div
              key="yt-slept-card"
              className="focus-yt-slept-card"
              data-testid="yt-slept-card"
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={quickTransition}
            >
              <div className="focus-yt-slept-info">
                <Moon size={15} strokeWidth={2} aria-hidden="true" />
                <div>
                  <strong>
                    {musicTitle || (lang === 'en' ? 'Player sleeping' : 'Trình phát đang ngủ')}
                  </strong>
                  <span>
                    {lang === 'en'
                      ? 'Unloaded to save ~200 MB RAM'
                      : 'Đã ngắt iframe để tiết kiệm ~200 MB RAM'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="yt-wake-btn"
                onClick={onWakeYoutube}
              >
                <Play size={13} strokeWidth={2} aria-hidden="true" />
                <span>{lang === 'en' ? 'Resume' : 'Phát tiếp'}</span>
              </button>
            </motion.div>
          )}

          {activeEmbedUrl && !ytSlept && (
            <motion.div
              key={activeEmbedUrl}
              className="focus-yt-frame-wrap"
              initial={prefersReduced ? false : { opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
              transition={prefersReduced ? { duration: 0.01 } : { duration: 0.34, ease: MOTION_EASE }}
            >
              <iframe
                ref={musicIframeRef}
                src={activeEmbedUrl}
                title={
                  activeMusicEmbed?.provider === 'spotify'
                    ? lang === 'en'
                      ? 'Spotify music player'
                      : 'Trình phát nhạc Spotify'
                    : lang === 'en'
                      ? 'YouTube music player'
                      : 'Trình phát nhạc YouTube'
                }
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                onLoad={() => {
                  if (activeMusicEmbed?.provider === 'youtube') {
                    subscribeYouTubeIframe(musicIframeRef.current);
                  }
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="focus-yt-vfx-bar">
          <span className="focus-yt-vfx-label">
            {lang === 'en' ? 'Music VFX' : 'Hiệu ứng nhạc nền'}
          </span>
          <div
            className="collect-segmented focus-yt-vfx-pills"
            role="group"
            aria-label={lang === 'en' ? 'Music VFX mode' : 'Chế độ hiệu ứng nhạc nền'}
          >
            {(
              [
                ['off', lang === 'en' ? 'Off' : 'Tắt'],
                ['aurora', 'Aurora'],
                ['wave', lang === 'en' ? 'Silk Wave' : 'Sóng lụa'],
                ['bokeh', 'Bokeh'],
                ['raindrop', lang === 'en' ? 'Raindrop' : 'Mưa kính'],
                ['crt', lang === 'en' ? 'Lo-fi CRT' : 'CRT nhẹ'],
                ['cinema', 'Ultra Mix'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                className="collect-seg-btn"
                aria-pressed={musicVfxMode === val}
                onClick={() => onUpdateMusicVfx({ musicVfxMode: val })}
              >
                {label}
              </button>
            ))}
          </div>
          {musicVfxMode !== 'off' && (
            <div className="focus-yt-vfx-sub">
              <div
                className="collect-segmented"
                role="group"
                aria-label={lang === 'en' ? 'Music VFX intensity' : 'Cường độ hiệu ứng nhạc'}
              >
                {(
                  [
                    ['subtle', lang === 'en' ? 'Subtle' : 'Dịu'],
                    ['normal', lang === 'en' ? 'Normal' : 'Vừa'],
                    ['vivid', lang === 'en' ? 'Vivid' : 'Rực rỡ'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className="collect-seg-btn"
                    aria-pressed={musicVfxIntensity === val}
                    onClick={() => onUpdateMusicVfx({ musicVfxIntensity: val })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="collect-seg-btn focus-yt-shake-btn"
                aria-pressed={musicVfxShake}
                onClick={() => onUpdateMusicVfx({ musicVfxShake: !musicVfxShake })}
              >
                {lang === 'en' ? 'Bass pulse' : 'Rung theo Bass'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

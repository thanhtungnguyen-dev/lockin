import { Camera, Globe, RotateCcw, Upload, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { memo, type ChangeEvent, type RefObject } from 'react';
import { sanitizeProfileName } from '../../lib/avatar';
import { type getStrings } from '../../lib/i18n';
import { MOTION_SPRING } from '../../motion';
import type { AppLanguage, Settings } from '../../types';

interface SettingsAccountTabProps {
  lang: AppLanguage;
  s: ReturnType<typeof getStrings>;
  settings: Settings;
  defaultAvatarUrl: string;
  avatarBusy: boolean;
  avatarError: string | null;
  avatarInputRef: RefObject<HTMLInputElement | null>;
  onAvatarUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onUpdateSettings: (partial: Partial<Settings>) => void;
}

export const SettingsAccountTab = memo(function SettingsAccountTab({
  lang,
  s,
  settings,
  defaultAvatarUrl,
  avatarBusy,
  avatarError,
  avatarInputRef,
  onAvatarUpload,
  onUpdateSettings,
}: SettingsAccountTabProps) {
  const prefersReduced = useReducedMotion();

  return (
    <>
      <section className="settings-card" aria-labelledby="sec-profile">
        <div className="settings-card-head">
          <User size={17} strokeWidth={2} aria-hidden="true" />
          <h3 id="sec-profile">{lang === 'en' ? 'Account profile' : 'Hồ sơ tài khoản'}</h3>
        </div>
        <div className="settings-profile-card">
          <button
            type="button"
            className="settings-avatar-trigger"
            data-testid="avatar-upload-trigger"
            onClick={() => avatarInputRef.current?.click()}
            aria-label={lang === 'en' ? 'Upload account avatar' : 'Đổi ảnh đại diện'}
          >
            <img
              src={settings.profileAvatar || defaultAvatarUrl}
              alt={settings.profileName || 'LockIn'}
              width={96}
              height={96}
              className="settings-avatar-img"
            />
            <span className="settings-avatar-overlay" aria-hidden="true">
              <Camera size={20} strokeWidth={2} />
            </span>
          </button>
          <input
            ref={avatarInputRef}
            type="file"
            className="sr-only"
            data-testid="avatar-upload-input"
            aria-label={lang === 'en' ? 'Upload account avatar' : 'Chọn ảnh đại diện'}
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={onAvatarUpload}
          />
          <div className="settings-profile-fields">
            <label htmlFor="profile-name-input" className="settings-label">
              {lang === 'en' ? 'Display name' : 'Tên hiển thị'}
            </label>
            <input
              id="profile-name-input"
              type="text"
              className="settings-name-input"
              maxLength={40}
              placeholder={lang === 'en' ? 'Your name (optional)' : 'Tên của bạn (tùy chọn)'}
              value={settings.profileName ?? ''}
              onChange={(e) => onUpdateSettings({ profileName: sanitizeProfileName(e.target.value) })}
            />
            <div className="settings-profile-actions">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
              >
                <Upload size={14} strokeWidth={2} aria-hidden="true" />
                <span>
                  {avatarBusy
                    ? lang === 'en'
                      ? 'Processing…'
                      : 'Đang xử lý…'
                    : lang === 'en'
                      ? 'Change avatar'
                      : 'Đổi ảnh đại diện'}
                </span>
              </button>
              {settings.profileAvatar && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onUpdateSettings({ profileAvatar: null })}
                >
                  <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{lang === 'en' ? 'Reset' : 'Mặc định'}</span>
                </button>
              )}
            </div>
            {avatarError && <p className="settings-error-text">{avatarError}</p>}
          </div>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="sec-lang">
        <div className="settings-card-head">
          <Globe size={17} strokeWidth={2} aria-hidden="true" />
          <h3 id="sec-lang">{s.settings.secLanguage}</h3>
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-label">{s.settings.langLabel}</span>
            <p className="settings-hint">{s.settings.langDesc}</p>
          </div>
          <div
            className="segmented-track"
            role="group"
            aria-label={s.settings.langLabel}
            data-testid="settings-lang-track"
          >
            {(['vi', 'en'] as const).map((code) => {
              const isActive = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  className={`segmented-btn${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  data-testid={`settings-lang-${code}`}
                  onClick={() => onUpdateSettings({ language: code })}
                >
                  {isActive && (
                    <motion.span
                      layoutId="lang-slide-pill"
                      className="segmented-pill"
                      transition={prefersReduced ? { duration: 0.1 } : MOTION_SPRING}
                      aria-hidden="true"
                    />
                  )}
                  <span className="segmented-label">
                    {code === 'vi' ? s.settings.langVi : s.settings.langEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
});

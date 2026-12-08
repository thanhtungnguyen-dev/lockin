import { Keyboard, RotateCcw, Zap } from 'lucide-react';
import { memo, useState } from 'react';
import {
  DEFAULT_GLOBAL_SHORTCUTS,
  findDuplicateShortcut,
  type GlobalShortcutConfig,
  type GlobalShortcutField,
} from '../../lib/shortcuts';
import type { AppLanguage } from '../../types';
import { ShortcutRecorder } from '../ShortcutRecorder';
import { ToggleSwitch } from '../ToggleSwitch';

interface SettingsShortcutsTabProps {
  lang: AppLanguage;
  globalShortcutCfg: GlobalShortcutConfig;
  shortcutStatus: { toggleFocus: boolean; toggleIsland: boolean; quickNote: boolean } | null;
  onUpdateGlobalHotkeyCfg: (patch: Partial<GlobalShortcutConfig>) => Promise<void> | void;
}

export const SettingsShortcutsTab = memo(function SettingsShortcutsTab({
  lang,
  globalShortcutCfg,
  shortcutStatus,
  onUpdateGlobalHotkeyCfg,
}: SettingsShortcutsTabProps) {
  const en = lang === 'en';
  const [duplicateWarn, setDuplicateWarn] = useState<GlobalShortcutField | null>(null);

  const handleRecord = (field: GlobalShortcutField, accel: string) => {
    const dup = findDuplicateShortcut(globalShortcutCfg, field, accel);
    if (dup) {
      setDuplicateWarn(field);
      setTimeout(() => setDuplicateWarn(null), 2400);
      return;
    }
    setDuplicateWarn(null);
    void onUpdateGlobalHotkeyCfg({ [field]: accel });
  };

  const isAllDefault =
    globalShortcutCfg.toggleFocus === DEFAULT_GLOBAL_SHORTCUTS.toggleFocus &&
    globalShortcutCfg.toggleIsland === DEFAULT_GLOBAL_SHORTCUTS.toggleIsland &&
    globalShortcutCfg.quickNote === DEFAULT_GLOBAL_SHORTCUTS.quickNote;

  return (
    <>
      <section className="settings-card" aria-labelledby="sec-shortcuts-global">
        <div className="settings-card-head settings-card-head-between">
          <div className="settings-card-head-left">
            <Keyboard size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-shortcuts-global">
              {en ? 'Global Windows Hotkeys' : 'Phím tắt toàn Windows (Raycast style)'}
            </h3>
          </div>
          {!isAllDefault && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              data-testid="shortcuts-reset-all"
              onClick={() => void onUpdateGlobalHotkeyCfg({ ...DEFAULT_GLOBAL_SHORTCUTS, enabled: globalShortcutCfg.enabled })}
            >
              <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
              <span>{en ? 'Reset defaults' : 'Mặc định'}</span>
            </button>
          )}
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <label htmlFor="toggle-global-shortcuts" className="settings-label">
              {en ? 'Enable system-wide hotkeys' : 'Bật phím tắt toàn hệ thống'}
            </label>
            <p className="settings-hint">
              {en
                ? 'Works even while LockIn is minimized behind Chrome, PDFs, or VS Code.'
                : 'Hoạt động ngay cả khi LockIn đang thu nhỏ phía sau Chrome, PDF hoặc VS Code.'}
            </p>
          </div>
          <ToggleSwitch
            id="toggle-global-shortcuts"
            checked={globalShortcutCfg.enabled}
            label={en ? 'Enable system-wide hotkeys' : 'Bật phím tắt toàn hệ thống'}
            onChange={(next) => void onUpdateGlobalHotkeyCfg({ enabled: next })}
          />
        </div>

        <div className={`settings-row${!globalShortcutCfg.enabled ? ' is-disabled' : ''}`}>
          <div className="settings-row-info">
            <label htmlFor="hk-toggle-focus" className="settings-label">
              {en ? 'Pause / Resume Focus' : 'Tạm dừng / Tiếp tục Focus'}
            </label>
            <p className="settings-hint">
              {duplicateWarn === 'toggleFocus'
                ? en
                  ? 'Already assigned to another LockIn action.'
                  : 'Tổ hợp này đã dùng cho thao tác khác trong LockIn.'
                : shortcutStatus && !shortcutStatus.toggleFocus && globalShortcutCfg.enabled
                  ? en
                    ? 'Conflict detected with another app — click to re-record'
                    : 'Trùng phím với app khác — bấm để ghi tổ hợp mới'
                  : en
                    ? 'Click the keycap pill and press your desired combo.'
                    : 'Bấm vào ô phím rồi nhấn tổ hợp phím muốn đặt.'}
            </p>
          </div>
          <ShortcutRecorder
            id="hk-toggle-focus"
            testId="hk-toggle-focus"
            label={en ? 'Pause / Resume Focus' : 'Tạm dừng / Tiếp tục Focus'}
            value={globalShortcutCfg.toggleFocus}
            defaultValue={DEFAULT_GLOBAL_SHORTCUTS.toggleFocus}
            disabled={!globalShortcutCfg.enabled}
            language={lang}
            conflict={duplicateWarn === 'toggleFocus' || Boolean(shortcutStatus && !shortcutStatus.toggleFocus && globalShortcutCfg.enabled)}
            onChange={(accel) => handleRecord('toggleFocus', accel)}
          />
        </div>

        <div className={`settings-row${!globalShortcutCfg.enabled ? ' is-disabled' : ''}`}>
          <div className="settings-row-info">
            <label htmlFor="hk-toggle-island" className="settings-label">
              {en ? 'Show / Hide Dynamic Island' : 'Hiện / Ẩn Dynamic Island'}
            </label>
            {duplicateWarn === 'toggleIsland' && (
              <p className="settings-hint">
                {en ? 'Already assigned to another LockIn action.' : 'Tổ hợp này đã dùng cho thao tác khác trong LockIn.'}
              </p>
            )}
          </div>
          <ShortcutRecorder
            id="hk-toggle-island"
            testId="hk-toggle-island"
            label={en ? 'Show / Hide Dynamic Island' : 'Hiện / Ẩn Dynamic Island'}
            value={globalShortcutCfg.toggleIsland}
            defaultValue={DEFAULT_GLOBAL_SHORTCUTS.toggleIsland}
            disabled={!globalShortcutCfg.enabled}
            language={lang}
            conflict={duplicateWarn === 'toggleIsland' || Boolean(shortcutStatus && !shortcutStatus.toggleIsland && globalShortcutCfg.enabled)}
            onChange={(accel) => handleRecord('toggleIsland', accel)}
          />
        </div>

        <div className={`settings-row${!globalShortcutCfg.enabled ? ' is-disabled' : ''}`}>
          <div className="settings-row-info">
            <label htmlFor="hk-quick-note" className="settings-label">
              {en ? 'Dynamic Island Quick Note' : 'Ghi chú nhanh trên Dynamic Island'}
            </label>
            {duplicateWarn === 'quickNote' && (
              <p className="settings-hint">
                {en ? 'Already assigned to another LockIn action.' : 'Tổ hợp này đã dùng cho thao tác khác trong LockIn.'}
              </p>
            )}
          </div>
          <ShortcutRecorder
            id="hk-quick-note"
            testId="hk-quick-note"
            label={en ? 'Dynamic Island Quick Note' : 'Ghi chú nhanh trên Dynamic Island'}
            value={globalShortcutCfg.quickNote}
            defaultValue={DEFAULT_GLOBAL_SHORTCUTS.quickNote}
            disabled={!globalShortcutCfg.enabled}
            language={lang}
            conflict={duplicateWarn === 'quickNote' || Boolean(shortcutStatus && !shortcutStatus.quickNote && globalShortcutCfg.enabled)}
            onChange={(accel) => handleRecord('quickNote', accel)}
          />
        </div>
      </section>

      <section className="settings-card" aria-labelledby="sec-shortcuts-app">
        <div className="settings-card-head">
          <Zap size={17} strokeWidth={2} aria-hidden="true" />
          <h3 id="sec-shortcuts-app">
            {en ? 'In-App Keyboard Shortcuts' : 'Phím tắt trong ứng dụng'}
          </h3>
        </div>
        <div className="settings-row">
          <span className="settings-label">{en ? 'Command Palette' : 'Bảng lệnh nhanh'}</span>
          <kbd className="focus-kbd">Ctrl + K</kbd>
        </div>
        <div className="settings-row">
          <span className="settings-label">{en ? 'Focus Room / Exit Fullscreen' : 'Phòng Focus / Thoát toàn màn hình'}</span>
          <kbd className="focus-kbd">Ctrl + Shift + F / Esc</kbd>
        </div>
        <div className="settings-row">
          <span className="settings-label">{en ? 'Flip Active Recall Flashcard' : 'Lật thẻ nhớ Active Recall'}</span>
          <kbd className="focus-kbd">Space</kbd>
        </div>
        <div className="settings-row">
          <span className="settings-label">{en ? 'Quick Add Plan Card' : 'Thêm nhanh thẻ Plan'}</span>
          <kbd className="focus-kbd">Ctrl + Shift + N</kbd>
        </div>
      </section>
    </>
  );
});

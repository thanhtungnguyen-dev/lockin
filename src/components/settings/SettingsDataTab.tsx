import { Database, Download, FileText, History, Monitor, RefreshCw, Upload } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { memo, type ChangeEvent, type RefObject } from 'react';
import type { AutoBackupEntry, StartupStatusResult } from '../../desktop';
import type { BulkCardDraft } from '../../lib/backup';
import { type getStrings } from '../../lib/i18n';
import type { UpdateCheckResult } from '../../lib/sync-and-update';
import { MOTION_EASE } from '../../motion';
import type { AppLanguage, ImportableState, Settings } from '../../types';
import { ToggleSwitch } from '../ToggleSwitch';

interface SettingsDataTabProps {
  lang: AppLanguage;
  s: ReturnType<typeof getStrings>;
  isDesktop: boolean;
  settings: Settings;
  startupStatus: StartupStatusResult | null;
  setStartupStatus: (next: StartupStatusResult | null) => void;
  onUpdateSettings: (partial: Partial<Settings>) => void;
  syncFolderPath: string;
  syncStatus: string | null;
  syncConflictRemoteAt?: string | null;
  syncBusy: boolean;
  syncWebInputRef: RefObject<HTMLInputElement | null>;
  onPickSyncFolder: () => void;
  onPushSync: () => void;
  onForcePushSync?: () => void;
  onPullSync: () => void;
  onWebSyncFile: (e: ChangeEvent<HTMLInputElement>) => void;
  updateInfo: UpdateCheckResult | null;
  updateChecking: boolean;
  onCheckUpdate: () => void;
  onReplayTour?: () => void;
  onExportClick: () => void;
  importError: string | null;
  pendingImport: ImportableState | null;
  setPendingImport: (next: ImportableState | null) => void;
  onImportState?: (nextState: ImportableState) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onImportFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  autoBackups: AutoBackupEntry[];
  autoBackupsLoading: boolean;
  onLoadAutoBackups: () => void;
  onRestoreAutoBackup: (fileName: string) => void;
  bulkFileInputRef: RefObject<HTMLInputElement | null>;
  onBulkFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  bulkText: string;
  setBulkText: (next: string) => void;
  setBulkImportedCount: (next: number | null) => void;
  bulkImportedCount: number | null;
  parsedBulkCards: BulkCardDraft[];
  onBulkAddCards?: (items: BulkCardDraft[]) => void;
  onBulkImportSubmit: () => void;
  confirmReset: boolean;
  setConfirmReset: (next: boolean) => void;
  onResetAll: () => void;
}

export const SettingsDataTab = memo(function SettingsDataTab({
  lang,
  s,
  isDesktop,
  settings,
  startupStatus,
  setStartupStatus,
  onUpdateSettings,
  syncFolderPath,
  syncStatus,
  syncConflictRemoteAt,
  syncBusy,
  syncWebInputRef,
  onPickSyncFolder,
  onPushSync,
  onForcePushSync,
  onPullSync,
  onWebSyncFile,
  updateInfo,
  updateChecking,
  onCheckUpdate,
  onReplayTour,
  onExportClick,
  importError,
  pendingImport,
  setPendingImport,
  onImportState,
  fileInputRef,
  onImportFileChange,
  autoBackups,
  autoBackupsLoading,
  onLoadAutoBackups,
  onRestoreAutoBackup,
  bulkFileInputRef,
  onBulkFileChange,
  bulkText,
  setBulkText,
  setBulkImportedCount,
  bulkImportedCount,
  parsedBulkCards,
  onBulkAddCards,
  onBulkImportSubmit,
  confirmReset,
  setConfirmReset,
  onResetAll,
}: SettingsDataTabProps) {
  const prefersReduced = useReducedMotion();

  return (
    <>
      {isDesktop && (
        <section className="settings-card" aria-labelledby="sec-app">
          <div className="settings-card-head">
            <Monitor size={17} strokeWidth={2} aria-hidden="true" />
            <h3 id="sec-app">{s.settings.secDesktop}</h3>
          </div>
          <p className="settings-banner-note">{s.settings.trayDesc}</p>

          <div className="settings-row">
            <div className="settings-row-info">
              <div className="startup-label-row">
                <label htmlFor="toggle-startup" className="settings-label">
                  {s.settings.startupLabel}
                </label>
                {startupStatus && (
                  <span
                    className={`startup-status-pill${startupStatus.openAtLogin ? ' is-on' : ''}`}
                    data-testid="startup-status-pill"
                  >
                    {startupStatus.openAtLogin
                      ? startupStatus.minimized
                        ? s.settings.startupStatusMinimized
                        : s.settings.startupStatusOn
                      : s.settings.startupStatusOff}
                  </span>
                )}
              </div>
              <p className="settings-hint">{s.settings.startupDesc}</p>
              {startupStatus?.storeManaged ? (
                <p className="settings-hint">
                  {lang === 'en'
                    ? 'Microsoft Store version: manage startup in Windows Settings → Apps → Startup.'
                    : 'Bản Microsoft Store: bật/tắt khởi động cùng máy trong Windows Settings → Apps → Startup.'}
                </p>
              ) : (
                startupStatus && !startupStatus.isPackaged && (
                  <p className="settings-hint">{s.settings.startupDevNote}</p>
                )
              )}
            </div>
            <ToggleSwitch
              id="toggle-startup"
              checked={settings.launchAtStartup}
              label={s.settings.startupLabel}
              onChange={async (next) => {
                onUpdateSettings({ launchAtStartup: next });
                const res = await window.desktop?.setLaunchAtStartup?.({
                  enabled: next,
                  minimized: settings.launchMinimizedToTray,
                });
                if (res) {
                  setStartupStatus({
                    openAtLogin: res.openAtLogin,
                    minimized: res.minimized,
                    isPackaged: res.isPackaged,
                  });
                }
              }}
            />
          </div>

          <div className={`settings-row${!settings.launchAtStartup ? ' is-disabled' : ''}`}>
            <div className="settings-row-info">
              <label htmlFor="toggle-startup-minimized" className="settings-label">
                {s.settings.startupMinimizedLabel}
              </label>
              <p className="settings-hint">{s.settings.startupMinimizedDesc}</p>
            </div>
            <ToggleSwitch
              id="toggle-startup-minimized"
              checked={settings.launchMinimizedToTray}
              disabled={!settings.launchAtStartup}
              label={s.settings.startupMinimizedLabel}
              onChange={async (next) => {
                onUpdateSettings({ launchMinimizedToTray: next });
                if (settings.launchAtStartup) {
                  const res = await window.desktop?.setLaunchAtStartup?.({
                    enabled: true,
                    minimized: next,
                  });
                  if (res) {
                    setStartupStatus({
                      openAtLogin: res.openAtLogin,
                      minimized: res.minimized,
                      isPackaged: res.isPackaged,
                    });
                  }
                }
              }}
            />
          </div>

          <div className="settings-row">
            <div className="settings-row-info">
              <label htmlFor="toggle-tray" className="settings-label">
                {s.settings.trayLabel}
              </label>
            </div>
            <ToggleSwitch
              id="toggle-tray"
              checked={settings.closeToTray}
              label={s.settings.trayLabel}
              onChange={(next) => {
                onUpdateSettings({ closeToTray: next });
                window.desktop?.setCloseToTray(next);
              }}
            />
          </div>
        </section>
      )}

      <section className="settings-card" aria-labelledby="sec-cloud-sync">
        <div className="settings-card-head">
          <RefreshCw size={17} strokeWidth={2} aria-hidden="true" />
          <h3 id="sec-cloud-sync">
            {lang === 'en'
              ? '1-Click Sync (Web <-> Desktop) & Updates'
              : 'Đồng bộ 1 chạm (Web <-> Desktop) & Cập nhật'}
          </h3>
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-label">
              {lang === 'en'
                ? 'OneDrive / Google Drive Sync Folder'
                : 'Thư mục đồng bộ OneDrive / Google Drive'}
            </span>
            <p className="settings-hint">
              {syncFolderPath
                ? syncFolderPath
                : lang === 'en'
                  ? 'Push or pull lockin-sync.json to keep Web & Windows in sync.'
                  : 'Đẩy hoặc kéo tệp lockin-sync.json để đồng bộ dữ liệu giữa Web và Windows.'}
            </p>
          </div>
          <div className="backup-actions-row">
            {isDesktop && (
              <button
                type="button"
                className="btn btn-sm"
                aria-label={lang === 'en' ? 'Choose sync folder' : 'Chọn thư mục đồng bộ'}
                onClick={onPickSyncFolder}
              >
                <span>{lang === 'en' ? 'Choose folder' : 'Chọn thư mục'}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              disabled={syncBusy}
              aria-label={lang === 'en' ? 'Push Sync' : 'Đẩy đồng bộ'}
              onClick={onPushSync}
            >
              <Upload size={13} strokeWidth={2} aria-hidden="true" />
              <span>{lang === 'en' ? 'Push Sync' : 'Đẩy đồng bộ'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={syncBusy}
              aria-label={lang === 'en' ? 'Pull Sync' : 'Kéo về'}
              onClick={onPullSync}
            >
              <Download size={13} strokeWidth={2} aria-hidden="true" />
              <span>{lang === 'en' ? 'Pull Sync' : 'Kéo về'}</span>
            </button>
            <input
              ref={syncWebInputRef}
              type="file"
              accept=".json,application/json"
              aria-label={lang === 'en' ? 'Import sync JSON file' : 'Chọn tệp đồng bộ JSON'}
              className="sr-only"
              onChange={onWebSyncFile}
            />
          </div>
        </div>
        {syncStatus && <p className="settings-banner-note">{syncStatus}</p>}
        {syncConflictRemoteAt && (
          <div className="settings-confirm-banner" role="alert">
            <p className="settings-confirm-text">
              {lang === 'en'
                ? `Cloud sync file is newer (${new Date(syncConflictRemoteAt).toLocaleString()}). Pull first or overwrite anyway?`
                : `Bản trên mây mới hơn (${new Date(syncConflictRemoteAt).toLocaleString('vi-VN')}). Hãy kéo về trước hoặc chọn ghi đè nếu chắc chắn.`}
            </p>
            <div className="settings-confirm-actions">
              <button
                type="button"
                className="btn btn-sm"
                aria-label={lang === 'en' ? 'Pull newer file' : 'Kéo bản mới về'}
                disabled={syncBusy}
                onClick={onPullSync}
              >
                <span>{lang === 'en' ? 'Pull newer file' : 'Kéo bản mới về'}</span>
              </button>
              {onForcePushSync && (
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  aria-label={lang === 'en' ? 'Overwrite cloud file' : 'Ghi đè bản trên mây'}
                  disabled={syncBusy}
                  onClick={onForcePushSync}
                >
                  <span>{lang === 'en' ? 'Overwrite cloud file' : 'Ghi đè bản trên mây'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-label">
              {lang === 'en' ? 'Walkthrough & Privacy' : 'Hướng dẫn & Quyền riêng tư'}
            </span>
            <p className="settings-hint">
              {lang === 'en'
                ? 'Replay the interactive 10-step tour or review LockIn’s offline-first privacy policy.'
                : 'Xem lại hướng dẫn tương tác 10 bước hoặc đọc chính sách quyền riêng tư cục bộ của LockIn.'}
            </p>
          </div>
          <div className="backup-actions-row">
            {onReplayTour && (
              <button
                type="button"
                className="btn btn-sm"
                aria-label={lang === 'en' ? 'Replay walkthrough tour' : 'Xem lại hướng dẫn'}
                onClick={onReplayTour}
              >
                <span>{lang === 'en' ? 'Replay tour' : 'Xem lại hướng dẫn'}</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              aria-label={lang === 'en' ? 'Open Privacy Policy' : 'Mở Chính sách quyền riêng tư'}
              onClick={() => {
                const url = 'https://github.com/thanhtungnguyen-dev/lockin/blob/main/docs/PRIVACY.md';
                if (isDesktop && window.desktop?.openExternalUrl) {
                  void window.desktop.openExternalUrl(url);
                } else {
                  window.open(url, '_blank', 'noopener,noreferrer');
                }
              }}
            >
              <span>{lang === 'en' ? 'Privacy Policy' : 'Quyền riêng tư'}</span>
            </button>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-label">
              {window.desktop?.isWindowsStore
                ? lang === 'en'
                  ? 'Software Updates (Microsoft Store)'
                  : 'Cập nhật ứng dụng (Microsoft Store)'
                : lang === 'en'
                  ? 'Software Updates (GitHub Releases)'
                  : 'Kiểm tra bản cập nhật'}
            </span>
            <p className="settings-hint">
              {window.desktop?.isWindowsStore
                ? lang === 'en'
                  ? `Updates are managed automatically by Microsoft Store (v${__APP_VERSION__}).`
                  : `Ứng dụng tự động cập nhật qua Microsoft Store (v${__APP_VERSION__}).`
                : updateInfo
                  ? updateInfo.ok
                    ? updateInfo.hasUpdate
                      ? lang === 'en'
                        ? `New version v${updateInfo.latestVersion} available (current v${updateInfo.currentVersion}).`
                        : `Đã có bản mới v${updateInfo.latestVersion} (hiện tại v${updateInfo.currentVersion}).`
                      : lang === 'en'
                        ? `You are up to date (v${updateInfo.currentVersion}).`
                        : `Bạn đang dùng bản mới nhất (v${updateInfo.currentVersion}).`
                    : lang === 'en'
                      ? 'Could not reach GitHub Releases right now.'
                      : 'Không thể kết nối GitHub Releases lúc này.'
                  : lang === 'en'
                    ? `Current version: v${__APP_VERSION__}`
                    : `Phiên bản hiện tại: v${__APP_VERSION__}`}
            </p>
          </div>
          {!window.desktop?.isWindowsStore && (
            <div className="backup-actions-row">
              <button
                type="button"
                className="btn btn-sm"
                disabled={updateChecking}
                aria-label={lang === 'en' ? 'Check for updates' : 'Kiểm tra bản cập nhật'}
                onClick={onCheckUpdate}
              >
                <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
                <span>
                  {updateChecking
                    ? lang === 'en'
                      ? 'Checking...'
                      : 'Đang kiểm tra...'
                    : lang === 'en'
                      ? 'Check now'
                      : 'Kiểm tra ngay'}
                </span>
              </button>
              {updateInfo?.hasUpdate && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={lang === 'en' ? 'Download update' : 'Tải bản mới'}
                  onClick={() => {
                    if (isDesktop && window.desktop?.openExternalUrl) {
                      void window.desktop.openExternalUrl(updateInfo.releaseUrl);
                    } else {
                      window.open(updateInfo.releaseUrl, '_blank', 'noopener,noreferrer');
                    }
                  }}
                >
                  <span>{lang === 'en' ? 'Download' : 'Tải bản mới'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="settings-card" aria-labelledby="sec-data">
        <div className="settings-card-head">
          <Database size={17} strokeWidth={2} aria-hidden="true" />
          <h3 id="sec-data">{s.settings.secData}</h3>
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-label">{s.settings.backupExportLabel}</span>
            <p className="settings-hint">{s.settings.backupExportDesc}</p>
          </div>
          <div className="backup-actions-row">
            <button
              type="button"
              className="btn btn-sm"
              aria-label={s.settings.backupExportBtn}
              data-testid="backup-export-btn"
              onClick={onExportClick}
            >
              <Download size={13} strokeWidth={2} aria-hidden="true" />
              <span>{s.settings.backupExportBtn}</span>
            </button>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-label">{s.settings.backupImportLabel}</span>
            <p className="settings-hint">{s.settings.backupImportDesc}</p>
            {importError && (
              <p className="settings-import-error" role="alert" data-testid="backup-import-error">
                {importError}
              </p>
            )}
            {pendingImport && (
              <p className="settings-hint" role="status" data-testid="backup-import-confirm">
                {s.settings.backupImportConfirm(pendingImport.cards.length)}
              </p>
            )}
          </div>
          <div className="backup-actions-row">
            {pendingImport && (
              <div className="settings-inline-pair">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPendingImport(null)}>
                  {s.card.cancel}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  data-testid="backup-import-apply"
                  onClick={() => {
                    onImportState?.(pendingImport);
                    setPendingImport(null);
                  }}
                >
                  {lang === 'en' ? 'Replace data' : 'Ghi đè dữ liệu'}
                </button>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              aria-label={s.settings.backupImportBtn}
              data-testid="backup-import-input"
              onChange={onImportFileChange}
            />
            <button
              type="button"
              className="btn btn-sm"
              aria-label={s.settings.backupImportBtn}
              hidden={Boolean(pendingImport)}
              data-testid="backup-import-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} strokeWidth={2} aria-hidden="true" />
              <span>{s.settings.backupImportBtn}</span>
            </button>
          </div>
        </div>

        {isDesktop && Boolean(window.desktop?.listAutoBackups) && (
          <div className="settings-row auto-backup-section" data-testid="auto-backup-section">
            <div className="settings-row-info auto-backup-info">
              <div className="auto-backup-head">
                <span className="settings-label">
                  <History size={14} strokeWidth={2} aria-hidden="true" />{' '}
                  {s.settings.autoBackupLabel}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label={s.settings.autoBackupRefreshBtn}
                  disabled={autoBackupsLoading}
                  onClick={() => void onLoadAutoBackups()}
                >
                  <RefreshCw size={12} strokeWidth={2} aria-hidden="true" />
                  <span>{s.settings.autoBackupRefreshBtn}</span>
                </button>
              </div>
              <p className="settings-hint">{s.settings.autoBackupDesc}</p>
              {autoBackups.length === 0 ? (
                <p className="settings-hint auto-backup-empty">{s.settings.autoBackupEmpty}</p>
              ) : (
                <ul className="auto-backup-list" data-testid="auto-backup-list">
                  {autoBackups.map((entry) => {
                    const kb = Math.max(1, Math.round(entry.sizeBytes / 1024));
                    return (
                      <li key={entry.fileName} className="auto-backup-row">
                        <span className="auto-backup-date tabular-nums">{entry.dateKey}</span>
                        <span className="auto-backup-size tabular-nums">{kb} KB</span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          data-testid={`auto-backup-restore-${entry.dateKey}`}
                          onClick={() => void onRestoreAutoBackup(entry.fileName)}
                        >
                          {s.settings.autoBackupRestoreBtn}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        <div className="settings-row bulk-import-section" data-testid="bulk-import-section">
          <div className="settings-row-info bulk-import-info">
            <div className="bulk-import-head">
              <span className="settings-label">
                <FileText size={14} strokeWidth={2} aria-hidden="true" />{' '}
                {s.settings.bulkImportLabel}
              </span>
              <input
                ref={bulkFileInputRef}
                type="file"
                accept=".csv,.tsv,.md,.txt,text/csv,text/plain,text/markdown"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                aria-label={s.settings.bulkImportFileBtn}
                data-testid="bulk-import-file-input"
                onChange={onBulkFileChange}
              />
              <button
                type="button"
                className="btn btn-sm"
                aria-label={s.settings.bulkImportFileBtn}
                data-testid="bulk-import-file-btn"
                onClick={() => bulkFileInputRef.current?.click()}
              >
                <Upload size={13} strokeWidth={2} aria-hidden="true" />
                <span>{s.settings.bulkImportFileBtn}</span>
              </button>
            </div>
            <p className="settings-hint">{s.settings.bulkImportDesc}</p>
            <textarea
              className="field-input bulk-import-textarea"
              rows={4}
              value={bulkText}
              placeholder={s.settings.bulkImportPlaceholder}
              aria-label={s.settings.bulkImportLabel}
              data-testid="bulk-import-textarea"
              onChange={(e) => {
                setBulkText(e.target.value);
                setBulkImportedCount(null);
              }}
            />
            <div className="bulk-import-footer">
              <span className="settings-hint tabular-nums" data-testid="bulk-import-status">
                {bulkImportedCount !== null
                  ? s.settings.bulkImportSuccess(bulkImportedCount)
                  : parsedBulkCards.length > 0
                    ? s.settings.bulkImportPreview(parsedBulkCards.length)
                    : ''}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!onBulkAddCards || parsedBulkCards.length === 0}
                data-testid="bulk-import-submit"
                onClick={onBulkImportSubmit}
              >
                {s.settings.bulkImportBtn(parsedBulkCards.length)}
              </button>
            </div>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-label">{s.settings.resetLabel}</span>
            <p className="settings-hint">{s.settings.resetDesc}</p>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {!confirmReset ? (
              <motion.button
                key="reset-trigger"
                type="button"
                className="btn btn-sm"
                onClick={() => setConfirmReset(true)}
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -10 }}
                transition={{ duration: 0.16, ease: MOTION_EASE }}
              >
                {s.settings.resetBtn}
              </motion.button>
            ) : (
              <motion.div
                key="reset-confirm"
                className="settings-inline-pair"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: -10 }}
                transition={{ duration: 0.18, ease: MOTION_EASE }}
              >
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmReset(false)}
                >
                  {s.card.cancel}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={lang === 'en' ? 'Download update' : 'Tải bản mới'}
                  onClick={() => {
                    onResetAll();
                    setConfirmReset(false);
                  }}
                >
                  {lang === 'en' ? 'Confirm reset' : 'Xác nhận đặt lại'}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </>
  );
});

export type NotifyTargetView = 'board' | 'focus';

export interface NotifyOptions {
  title: string;
  body: string;
  tag?: string;
  mood?: string;
  /** Which view to open when the user clicks the native Windows notification. Defaults to 'board'. */
  targetView?: NotifyTargetView;
  /**
   * When true and the desktop window is currently visible & focused, Electron suppresses
   * the native Windows notification beep so the app's own custom Web Audio chime plays cleanly.
   * When minimized or hidden in tray, Windows still plays its native chime.
   */
  silent?: boolean;
  /**
   * When true, suppresses popping a redundant OS notification toast while the app window is
   * already visible & focused (since the user sees the in-app banner/modal directly).
   * When minimized, unfocused, or in the system tray, the OS notification is always delivered.
   */
  onlyWhenBackground?: boolean;
}

export interface NotifyExtraOptions {
  targetView?: NotifyTargetView;
  silent?: boolean;
  onlyWhenBackground?: boolean;
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined') return 'denied';
  if (window.desktop?.isDesktop) return 'granted';
  if (!('Notification' in window)) return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function getWebNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined') return 'unsupported';
  if (window.desktop?.isDesktop) return 'granted';
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export function notify(options: NotifyOptions, enabled?: boolean): void;
export function notify(
  title: string,
  body: string,
  tag?: string,
  enabled?: boolean,
  extra?: NotifyExtraOptions
): void;
export function notify(
  titleOrOptions: string | NotifyOptions,
  bodyOrEnabled?: string | boolean,
  tag?: string,
  enabled = true,
  extra?: NotifyExtraOptions
): void {
  const isObjectCall = typeof titleOrOptions === 'object' && titleOrOptions !== null;
  const isEnabled = isObjectCall
    ? typeof bodyOrEnabled === 'boolean'
      ? bodyOrEnabled
      : true
    : enabled;
  if (!isEnabled || typeof window === 'undefined' || window.document?.documentElement?.dataset.exam === 'true') return;

  const payload: NotifyOptions = isObjectCall
    ? {
        title: titleOrOptions.title,
        body: titleOrOptions.body,
        tag: titleOrOptions.tag,
        mood: titleOrOptions.mood,
        targetView: titleOrOptions.targetView ?? 'board',
        silent: titleOrOptions.silent,
        onlyWhenBackground: titleOrOptions.onlyWhenBackground,
      }
    : {
        title: titleOrOptions,
        body: typeof bodyOrEnabled === 'string' ? bodyOrEnabled : '',
        tag,
        targetView: extra?.targetView ?? 'board',
        silent: extra?.silent,
        onlyWhenBackground: extra?.onlyWhenBackground,
      };

  if (document.documentElement.dataset.exam==='true') return;
  if (window.desktop?.notify) {
    Promise.resolve(window.desktop.notify(payload)).catch(() => {});
    return;
  }

  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    const isVisibleFocused =
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      document.hasFocus();
    if (payload.onlyWhenBackground && isVisibleFocused) {
      return;
    }
    const webNote = new Notification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      silent: Boolean(payload.silent && isVisibleFocused),
    });
    webNote.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors
      }
      webNote.close();
    };
  } catch {
    // Ignore browser notification errors in restricted contexts
  }
}

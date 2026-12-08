export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  releaseNotes: string;
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export async function checkLatestRelease(currentVersion = '1.2.1'): Promise<UpdateCheckResult> {
  const fallbackUrl = 'https://github.com/thanhtungnguyen-dev/lockin/releases';
  if (typeof window !== 'undefined' && window.desktop?.checkAppUpdate) {
    const res = await window.desktop.checkAppUpdate();
    if (res?.ok && res.latestVersion) {
      return {
        ok: true,
        currentVersion: res.currentVersion || currentVersion,
        latestVersion: res.latestVersion,
        hasUpdate: compareSemver(res.latestVersion, res.currentVersion || currentVersion) > 0,
        releaseUrl: res.releaseUrl || fallbackUrl,
        releaseNotes: res.releaseNotes || '',
      };
    }
    return {
      ok: false,
      currentVersion: res?.currentVersion || currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: fallbackUrl,
      releaseNotes: '',
    };
  }

  try {
    const resp = await fetch('https://api.github.com/repos/thanhtungnguyen-dev/lockin/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!resp.ok) {
      return {
        ok: false,
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        releaseUrl: fallbackUrl,
        releaseNotes: '',
      };
    }
    const data = (await resp.json()) as Record<string, unknown>;
    const tag = typeof data.tag_name === 'string' ? data.tag_name.replace(/^v/i, '').trim() : currentVersion;
    const releaseUrl = typeof data.html_url === 'string' ? data.html_url : fallbackUrl;
    const releaseNotes = typeof data.body === 'string' ? data.body.slice(0, 600) : '';
    return {
      ok: true,
      currentVersion,
      latestVersion: tag,
      hasUpdate: compareSemver(tag, currentVersion) > 0,
      releaseUrl,
      releaseNotes,
    };
  } catch {
    return {
      ok: false,
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseUrl: fallbackUrl,
      releaseNotes: '',
    };
  }
}

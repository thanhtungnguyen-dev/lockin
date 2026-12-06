/**
 * Local media storage for custom Background images and videos.
 *
 * - On Electron: delegates to `window.desktop.saveMediaAsset` / `resolveMediaAsset` / `deleteMediaAsset`
 *   when available so large media lives cleanly in userData.
 * - On Web (or fallback): stores raw `Blob`s inside IndexedDB (`lockin-media-v1`).
 * - Never writes Base64 payloads to `localStorage`.
 */

export type MediaAssetKind = 'image' | 'video';

export type MediaValidationResult =
  | { ok: true; kind: MediaAssetKind; mime: string }
  | { ok: false; error: 'empty' | 'unsupported_type' | 'too_large'; maxMb: number };

export interface SavedMediaAsset {
  assetKey: string;
  kind: MediaAssetKind;
  mime: string;
}

export interface ResolvedMediaUrl {
  url: string;
  revoke?: () => void;
}

interface StoredIdbAsset {
  assetKey: string;
  blob: Blob;
  kind: MediaAssetKind;
  mime: string;
  name: string;
  createdAt: string;
}

interface DesktopMediaBridge {
  saveMediaAsset?: (payload: {
    ext: string;
    bytes: ArrayBuffer | Uint8Array;
  }) => Promise<{ ok: boolean; assetKey?: string; error?: string }>;
  deleteMediaAsset?: (assetKey: string) => Promise<{ ok: boolean } | void>;
  getMediaBaseUrl?: () => Promise<string>;
}

const IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

const VIDEO_MIMES = new Set(['video/mp4', 'video/webm']);

const MAX_IMAGE_MB = 25;
const MAX_VIDEO_MB = 60;

const IDB_NAME = 'lockin-media-v1';
const IDB_STORE = 'assets';
const IDB_VERSION = 1;

function getDesktopMediaBridge(): DesktopMediaBridge | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { desktop?: DesktopMediaBridge }).desktop;
  return candidate && typeof candidate === 'object' ? candidate : null;
}

function inferMimeFromName(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  return '';
}

export function validateMediaFile(file: File): MediaValidationResult {
  if (!file || file.size <= 0) {
    return { ok: false, error: 'empty', maxMb: MAX_IMAGE_MB };
  }

  const mime = (file.type || inferMimeFromName(file.name)).toLowerCase();
  let kind: MediaAssetKind | null = null;
  if (IMAGE_MIMES.has(mime)) {
    kind = 'image';
  } else if (VIDEO_MIMES.has(mime)) {
    kind = 'video';
  }

  if (!kind) {
    return { ok: false, error: 'unsupported_type', maxMb: MAX_VIDEO_MB };
  }

  const maxMb = kind === 'video' ? MAX_VIDEO_MB : MAX_IMAGE_MB;
  if (file.size > maxMb * 1024 * 1024) {
    return { ok: false, error: 'too_large', maxMb };
  }

  return { ok: true, kind, mime };
}

function createAssetKey(kind: MediaAssetKind): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `media-${kind}-${rand}`;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'assetKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open media DB'));
  });
}

async function idbPut(record: StoredIdbAsset): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to store media asset'));
    });
  } finally {
    db.close();
  }
}

async function idbGet(assetKey: string): Promise<StoredIdbAsset | null> {
  const db = await openMediaDb();
  try {
    return await new Promise<StoredIdbAsset | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(assetKey);
      req.onsuccess = () => resolve((req.result as StoredIdbAsset | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read media asset'));
    });
  } finally {
    db.close();
  }
}

async function idbDelete(assetKey: string): Promise<void> {
  const db = await openMediaDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(assetKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete media asset'));
    });
  } finally {
    db.close();
  }
}

function extFromMimeOrName(mime: string, name: string): string {
  switch (mime) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/avif':
      return '.avif';
    case 'image/gif':
      return '.gif';
    case 'video/mp4':
      return '.mp4';
    case 'video/webm':
      return '.webm';
    default: {
      const idx = name.lastIndexOf('.');
      return idx >= 0 ? name.slice(idx).toLowerCase() : '.bin';
    }
  }
}

export async function saveCustomMedia(file: File): Promise<SavedMediaAsset> {
  const validation = validateMediaFile(file);
  if (!validation.ok) {
    throw new Error(`Invalid media file: ${validation.error}`);
  }

  const desktop = getDesktopMediaBridge();
  if (desktop?.saveMediaAsset) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const ext = extFromMimeOrName(validation.mime, file.name);
    const saved = await desktop.saveMediaAsset({ ext, bytes });
    if (saved?.ok && saved.assetKey) {
      return {
        assetKey: saved.assetKey,
        kind: validation.kind,
        mime: validation.mime,
      };
    }
  }

  const assetKey = createAssetKey(validation.kind);
  await idbPut({
    assetKey,
    blob: file,
    kind: validation.kind,
    mime: validation.mime,
    name: file.name,
    createdAt: new Date().toISOString(),
  });

  return {
    assetKey,
    kind: validation.kind,
    mime: validation.mime,
  };
}

export async function resolveMediaUrl(assetKey: string): Promise<ResolvedMediaUrl | null> {
  if (!assetKey) return null;

  const desktop = getDesktopMediaBridge();
  if (desktop?.getMediaBaseUrl && !assetKey.startsWith('media-')) {
    try {
      const baseUrl = await desktop.getMediaBaseUrl();
      if (baseUrl) {
        const trimmed = baseUrl.replace(/\/+$/, '');
        return { url: `${trimmed}/${encodeURIComponent(assetKey)}` };
      }
    } catch {
      // Fall through to IndexedDB lookup
    }
  }

  try {
    const record = await idbGet(assetKey);
    if (!record?.blob) return null;
    const url = URL.createObjectURL(record.blob);
    return {
      url,
      revoke: () => URL.revokeObjectURL(url),
    };
  } catch {
    return null;
  }
}

export async function deleteCustomMedia(assetKey: string): Promise<void> {
  if (!assetKey) return;

  const desktop = getDesktopMediaBridge();
  if (desktop?.deleteMediaAsset) {
    try {
      await desktop.deleteMediaAsset(assetKey);
    } catch {
      // Continue with IndexedDB cleanup
    }
  }

  try {
    await idbDelete(assetKey);
  } catch {
    // Ignore when IndexedDB is unavailable
  }
}

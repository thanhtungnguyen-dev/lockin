const MAX_AVATAR_DATA_URL_LEN = 220_000;
const VALID_AVATAR_DATA_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);

export function sanitizeProfileName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 40);
}

export function sanitizeAvatarDataUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_DATA_URL_LEN) return null;
  return VALID_AVATAR_DATA_RE.test(trimmed) ? trimmed : null;
}

export async function processAvatarFile(file: File, size = 256): Promise<string> {
  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    throw new Error('UNSUPPORTED_IMAGE_TYPE');
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'));
      img.src = objectUrl;
    });

    const sw = img.naturalWidth;
    const sh = img.naturalHeight;
    if (!(sw > 0 && sh > 0)) {
      throw new Error('IMAGE_EMPTY');
    }

    const crop = Math.min(sw, sh);
    const sx = Math.floor((sw - crop) / 2);
    const sy = Math.floor((sh - crop) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_UNAVAILABLE');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, crop, crop, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.88);
    if (webp.startsWith('data:image/webp') && webp.length <= MAX_AVATAR_DATA_URL_LEN) {
      return webp;
    }
    const jpeg = canvas.toDataURL('image/jpeg', 0.85);
    if (jpeg.length <= MAX_AVATAR_DATA_URL_LEN) {
      return jpeg;
    }
    return canvas.toDataURL('image/jpeg', 0.68);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

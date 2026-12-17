/**
 * Blender 5.2 pre-rendered 3D WebP assets for LockIn Studio Shop, Avatar Frames,
 * Mochi Chest, and Study Passport export.
 */

const FRAME_IDS = new Set(['ears', 'solar', 'cyber', 'grad', 'sakura']);
const SUPPLY_IDS = new Set(['freeze', 'boost']);
const PET_IDS = new Set([
  'crown',
  'phones',
  'shades',
  'glasses',
  'flower',
  'partyhat',
  'scarf',
  'hoodie',
  'cape',
]);

export function resolveShopAssetBase(): string {
  try {
    const base = import.meta.env?.BASE_URL;
    if (typeof base === 'string' && base.length > 0) {
      return base.endsWith('/') ? base : `${base}/`;
    }
  } catch {
    // Node / non-Vite runtime fallback
  }
  return './';
}

export function getShop3dAssetUrl(
  group: 'frame' | 'pet' | 'supply' | 'chest',
  id?: string
): string | null {
  const base = resolveShopAssetBase();
  if (group === 'chest') return `${base}shop-3d/mochi-chest.webp`;
  if (!id) return null;
  if (group === 'frame' && FRAME_IDS.has(id)) return `${base}shop-3d/frame-${id}.webp`;
  if (group === 'supply' && SUPPLY_IDS.has(id)) return `${base}shop-3d/supply-${id}.webp`;
  if (group === 'pet' && PET_IDS.has(id)) return `${base}shop-3d/pet-${id}.webp`;
  return null;
}

/** Resolves the matching Blender 3D Clay Mochi WebP portrait for FocusPet & Study Passport export. */
export function getMochiClayAssetUrl(stage?: string, skin?: string, mood?: string): string {
  const base = `${resolveShopAssetBase()}mochi-3d/`;
  if (skin === 'phones') return `${base}mochi-headphones.webp`;
  if (mood === 'alert' || stage === 'red' || stage === 'worried') return `${base}mochi-base-angry.webp`;
  if (mood === 'sleepy' || stage === 'saved') return `${base}mochi-base-mint.webp`;
  if (mood === 'pause-hover' || stage === 'watch') return `${base}mochi-base-curious.webp`;
  if (mood === 'watching') return `${base}mochi-patrol-bino.webp`;
  return `${base}mochi-base-warm.webp`;
}

export const ALL_SHOP_3D_FILES: readonly string[] = [
  'frame-ears.webp',
  'frame-solar.webp',
  'frame-cyber.webp',
  'frame-grad.webp',
  'frame-sakura.webp',
  'mochi-chest.webp',
  'supply-freeze.webp',
  'supply-boost.webp',
  'pet-crown.webp',
  'pet-phones.webp',
  'pet-shades.webp',
  'pet-glasses.webp',
  'pet-flower.webp',
  'pet-partyhat.webp',
  'pet-scarf.webp',
  'pet-hoodie.webp',
  'pet-cape.webp',
];

async function urlToDataUrl(url: string): Promise<string | null> {
  if (!url || url.startsWith('data:')) return url;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Clones an SVG element, embeds any external `<image href="...">` assets as inline data URLs
 * so browser SVG-to-Canvas rasterization never drops 3D WebP frames or avatars, and returns PNG data URL.
 */
export async function exportSvgWithEmbeddedImages(
  sourceSvg: SVGSVGElement,
  width = 720,
  height = 784
): Promise<string> {
  const clone = sourceSvg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const images = Array.from(clone.querySelectorAll('image'));
  await Promise.all(
    images.map(async (imgEl) => {
      const href =
        imgEl.getAttribute('href') ||
        imgEl.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ||
        '';
      if (!href || href.startsWith('data:')) return;
      const inlined = await urlToDataUrl(href);
      if (inlined) {
        imgEl.setAttribute('href', inlined);
      }
    })
  );

  const svgText = new XMLSerializer().serializeToString(clone);
  const blobUrl = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image();
    img.src = blobUrl;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

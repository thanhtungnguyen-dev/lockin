/** Curated hues (OKLCH) that all keep dark ink >= 4.5:1 on their tinted chip background. */
export const TAG_HUES = [20, 55, 95, 150, 185, 235, 280, 335] as const;

/** Deterministic hue for a tag label: the same text always maps to the same curated hue. */
export function tagHue(tag: string): number {
  const key = tag.trim().toLowerCase();
  let h = 5381;
  for (let i = 0; i < key.length; i += 1) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0;
  return TAG_HUES[h % TAG_HUES.length];
}

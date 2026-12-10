import os
from collections import deque
import numpy as np
from PIL import Image

ARTIFACT_DIR = r"C:\Users\ntung\.gemini\antigravity\brain\f7771036-dc91-4109-9ed0-8615c5290316"
SHEET_A = os.path.join(ARTIFACT_DIR, "v1223_hands_sheet_a_1796866757228.jpg")
SHEET_B = os.path.join(ARTIFACT_DIR, "v1223_hands_sheet_b_1796866638265.jpg")

OUT_WEBP_DIR = r"C:\Users\ntung\.gemini\antigravity\scratch\spaced-board\electron\island-3d"
OUT_PNG_DIR = os.path.join(OUT_WEBP_DIR, "_v1223_png")
os.makedirs(OUT_PNG_DIR, exist_ok=True)


def key_chroma_green(crop_rgb: Image.Image, is_magnifying_glass: bool = False) -> Image.Image:
    arr = np.array(crop_rgb.convert("RGB"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    h, w = r.shape

    # Green dominance metric: how much G exceeds max(R, B)
    max_rb = np.maximum(r, b)
    green_excess = g - max_rb

    # Flood-fill exterior background starting from image edges where green_excess is strong
    bg_seed = (green_excess > 38) & (g > 110)
    exterior = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bg_seed[y, x] and not exterior[y, x]:
                exterior[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bg_seed[y, x] and not exterior[y, x]:
                exterior[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not exterior[ny, nx] and bg_seed[ny, nx]:
                exterior[ny, nx] = True
                q.append((ny, nx))

    alpha = np.full((h, w), 255.0, dtype=np.float32)
    alpha[exterior] = 0.0

    # Smooth feathering on pixels adjacent to exterior that still have green spill
    # Dilate exterior by 3 pixels to locate fringe zone
    fringe = exterior.copy()
    for _ in range(3):
        padded = np.pad(fringe, 1, mode="constant", constant_values=True)
        fringe = (
            padded[:-2, 1:-1]
            | padded[2:, 1:-1]
            | padded[1:-1, :-2]
            | padded[1:-1, 2:]
            | padded[:-2, :-2]
            | padded[:-2, 2:]
            | padded[2:, :-2]
            | padded[2:, 2:]
        )
    fringe_band = fringe & (~exterior)

    # Ramp alpha smoothly down in the fringe where green_excess > 8
    spill_t = np.clip((green_excess - 6.0) / 36.0, 0.0, 1.0)
    alpha[fringe_band] = np.minimum(alpha[fringe_band], (1.0 - spill_t[fringe_band]) * 255.0)

    # Despill green channel in fringe + any greenish pixels on white clay
    despill_mask = (green_excess > 4.0) & (alpha > 0)
    g_new = np.where(despill_mask, np.minimum(g, max_rb * 0.96 + 4.0), g)

    if is_magnifying_glass:
        # Interior enclosed lens region: smooth translucent icy-blue glass tint based on green_excess (zero jagged threshold!)
        interior_lens = (~exterior) & (green_excess > 3.0) & (g > 115) & (~fringe_band)
        t_glass = np.clip((green_excess - 3.0) / 30.0, 0.0, 1.0)
        r_new = np.where(interior_lens, r * (1.0 - t_glass) + 195.0 * t_glass, r)
        g_new = np.where(interior_lens, g_new * (1.0 - t_glass) + 232.0 * t_glass, g_new)
        b_new = np.where(interior_lens, b * (1.0 - t_glass) + 255.0 * t_glass, b)
        alpha = np.where(interior_lens, 255.0 - t_glass * 155.0, alpha)
        r = r_new
        b = b_new

    rgba = np.stack([np.clip(r, 0, 255), np.clip(g_new, 0, 255), np.clip(b, 0, 255), np.clip(alpha, 0, 255)], axis=-1).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def crop_and_fit(img: Image.Image, size: int = 384, pad_ratio: float = 0.08) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img.resize((size, size), Image.Resampling.LANCZOS)
    cropped = img.crop(bbox)
    cw, ch = cropped.size
    target_inner = int(size * (1.0 - 2.0 * pad_ratio))
    scale = min(target_inner / max(cw, 1), target_inner / max(ch, 1))
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - nw) // 2
    oy = (size - nh) // 2
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def process_sheet(sheet_path: str, specs: list[tuple[str, float, float, bool]]):
    sheet = Image.open(sheet_path).convert("RGB")
    w, h = sheet.size
    for name, x0_frac, x1_frac, is_mag in specs:
        box = (int(w * x0_frac), 0, int(w * x1_frac), h)
        sub = sheet.crop(box)
        matted = key_chroma_green(sub, is_magnifying_glass=is_mag)
        final_img = crop_and_fit(matted, size=384, pad_ratio=0.07)
        out_png = os.path.join(OUT_PNG_DIR, f"{name}.png")
        final_img.save(out_png, "PNG")
        print(f"Extracted: {out_png} ({final_img.size})")


if __name__ == "__main__":
    process_sheet(
        SHEET_A,
        [
            ("arm-thumbs-up", 0.02, 0.34, False),
            ("arm-magnifying-glass", 0.34, 0.66, True),
            ("arm-glowstick", 0.66, 0.98, False),
        ],
    )
    process_sheet(
        SHEET_B,
        [
            ("arm-bonk-stop", 0.02, 0.34, False),
            ("arm-wave-hello", 0.34, 0.66, False),
            ("arm-boba-tea", 0.66, 0.98, False),
        ],
    )
    print("DONE_EXTRACT_HANDS")

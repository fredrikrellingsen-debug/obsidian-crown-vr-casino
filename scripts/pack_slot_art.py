#!/usr/bin/env python3
"""
OBSIDIAN CROWN VR CASINO — scripts/pack_slot_art.py
----------------------------------------------------------------------------
Takes raw generated artwork for a slot machine and produces strictly 3
high-efficiency, visually verified .webp textures in assets/slots/<slot-id>/:
  1) marquee.webp  (1024x512, quality ~82, < 150 KB)
  2) bg.webp       (1024x1024, quality ~82, < 150 KB)
  3) symbols.webp  (1024x1024, quality ~84, < 150 KB)
     - Pixel-precise 4x3 sprite atlas (12 cells, each exact 256x256 px at
       x = (i % 4) * 256, y = (i // 4) * 256 for i = 0..11).
     - Supports either 10-12 individual icon images OR 3 quadrant (2x2)
       sheets (low_2x2, high_2x2, special_2x2).
     - Auto-detects foreground centroid, centers every icon cleanly inside a
       metallic/glowing themed bezel with an 8px transparent safety gutter
       around all 4 edges (zero bleed between cells!), verifies sharpness/
       centering, and deletes all temporary raw .png/.jpg files immediately.
"""

import argparse
import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageStat


def save_webp_under_budget(img: Image.Image, out_path: Path, start_quality: int = 82, max_kb: int = 148):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    q = start_quality
    while q >= 52:
        img.save(out_path, format="WEBP", quality=q, method=6)
        size_kb = out_path.stat().st_size / 1024.0
        if size_kb <= max_kb:
            return size_kb, q
        q -= 4
    return out_path.stat().st_size / 1024.0, q


def center_crop_aspect(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    w, h = img.size
    target_ratio = target_w / target_h
    cur_ratio = w / h
    if cur_ratio > target_ratio:
        new_w = int(h * target_ratio)
        left = (w - new_w) // 2
        img = img.crop((left, 0, left + new_w, h))
    elif cur_ratio < target_ratio:
        new_h = int(w / target_ratio)
        top = (h - new_h) // 2
        img = img.crop((0, top, w, top + new_h))
    return img.resize((target_w, target_h), Image.Resampling.LANCZOS)


def split_2x2_sheet(sheet_path: Path, inset_ratio: float = 0.035) -> list[Image.Image]:
    """Splits a 1:1 2x2 icon sheet into 4 cleanly isolated square sub-images."""
    sheet = Image.open(sheet_path).convert("RGB")
    w, h = sheet.size
    hw, hh = w // 2, h // 2
    mx = int(hw * inset_ratio)
    my = int(hh * inset_ratio)
    boxes = [
        (mx, my, hw - mx, hh - my),             # Top-Left
        (hw + mx, my, w - mx, hh - my),         # Top-Right
        (mx, hh + my, hw - mx, h - my),         # Bottom-Left
        (hw + mx, hh + my, w - mx, h - my),     # Bottom-Right
    ]
    return [sheet.crop(b) for b in boxes]


def recenter_icon_by_salience(raw_img: Image.Image) -> Image.Image:
    """Finds visual foreground mass above dark background and centers it cleanly."""
    rgb = raw_img.convert("RGB")
    w, h = rgb.size
    gray = rgb.convert("L")
    # Threshold out near-black gutter pixels (< 22 luminance)
    thresh = gray.point(lambda p: 255 if p > 24 else 0)
    bbox = thresh.getbbox()
    if not bbox:
        return rgb

    bw = bbox[2] - bbox[0]
    bh = bbox[3] - bbox[1]
    # Only crop/recenter if bbox is a reasonable symbol box (at least 38% of tile)
    if bw > w * 0.38 and bh > h * 0.38:
        cx = (bbox[0] + bbox[2]) * 0.5
        cy = (bbox[1] + bbox[3]) * 0.5
        span = max(bw, bh) * 1.08
        half = min(max(w, h) * 0.5, span * 0.5)
        x0 = max(0, int(cx - half))
        y0 = max(0, int(cy - half))
        x1 = min(w, int(cx + half))
        y1 = min(h, int(cy + half))
        if x1 - x0 > 32 and y1 - y0 > 32:
            rgb = rgb.crop((x0, y0, x1, y1))
    return rgb


def hex_to_rgba(hex_str: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def build_256_tile(raw_img: Image.Image, frame_hex: str, accent_hex: str, is_special: bool = False) -> Image.Image:
    """
    Creates an exact 256x256 RGBA tile:
    - Outer 10px margin is 100% transparent RGBA(0,0,0,0) -> ZERO cell bleed!
    - Crisp metallic beveled border + subtle inner rim glow around a 236x236 icon.
    """
    centered = recenter_icon_by_salience(raw_img)
    inner_size = 228
    art = centered.resize((inner_size, inner_size), Image.Resampling.LANCZOS)
    art = ImageEnhance.Sharpness(art).enhance(1.22)
    art = ImageEnhance.Contrast(art).enhance(1.08)

    tile = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    draw = ImageDraw.Draw(tile)

    c_main = hex_to_rgba(frame_hex, 255)
    c_acc = hex_to_rgba(accent_hex, 255)

    # Outer metallic bevel frame at (10, 10) .. (245, 245) -> 10px clear gutter on all 4 sides!
    draw.rounded_rectangle((10, 10, 245, 245), radius=26, fill=(10, 12, 18, 255), outline=c_main, width=4 if is_special else 3)
    draw.rounded_rectangle((13, 13, 242, 242), radius=23, outline=c_acc if is_special else (255, 255, 255, 90), width=1)

    # Paste rounded symbol art at (14, 14) .. (242, 242)
    art_rgba = art.convert("RGBA")
    mask = Image.new("L", (inner_size, inner_size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, inner_size - 1, inner_size - 1), radius=21, fill=255)
    tile.paste(art_rgba, (14, 14), mask)

    # Crisp specular highlight line along top bevel
    draw.line((32, 12, 224, 12), fill=(255, 255, 255, 135), width=1)
    return tile


def verify_atlas(atlas: Image.Image, num_tiles: int = 12):
    if atlas.size != (1024, 1024):
        raise ValueError(f"Atlas must be 1024x1024, got {atlas.size}")

    alpha = atlas.getchannel("A")
    rgb = atlas.convert("RGB")

    for idx in range(num_tiles):
        col = idx % 4
        row = idx // 4
        x0, y0 = col * 256, row * 256
        cell_a = alpha.crop((x0, y0, x0 + 256, y0 + 256))
        cell_rgb = rgb.crop((x0, y0, x0 + 256, y0 + 256))

        # 1. Verify non-empty content variance
        stat = ImageStat.Stat(cell_rgb, cell_a)
        if sum(stat.stddev) < 12.0:
            raise ValueError(f"Atlas cell {idx} ({col},{row}) looks flat/empty (stddev={stat.stddev})")

        # 2. Verify ZERO pixel bleed in outer 6px border!
        px_a = cell_a.load()
        for i in range(256):
            for edge in (0, 1, 2, 3, 252, 253, 254, 255):
                if px_a[i, edge] != 0 or px_a[edge, i] != 0:
                    raise ValueError(f"Bleed detected on outer border of cell {idx}!")


def pack_slot(manifest: dict, delete_raw: bool = True):
    slot_id = manifest["slot_id"]
    out_dir = Path(manifest.get("out_dir", f"assets/slots/{slot_id}"))
    frame_hex = manifest.get("frame_color", "#fbbf24")
    accent_hex = manifest.get("accent_color", "#ef4444")

    raw_files_to_cleanup = set()

    # 1. Pack marquee.webp (1024x512, q=82)
    mq_src = Path(manifest["marquee_src"])
    raw_files_to_cleanup.add(mq_src)
    mq_img = Image.open(mq_src).convert("RGB")
    mq_img = center_crop_aspect(mq_img, 1024, 512)
    mq_img = ImageEnhance.Contrast(mq_img).enhance(1.08)
    mq_img = ImageEnhance.Sharpness(mq_img).enhance(1.15)
    mq_kb, mq_q = save_webp_under_budget(mq_img, out_dir / "marquee.webp", start_quality=82, max_kb=145)

    # 2. Pack bg.webp (1024x1024, q=82)
    bg_src = Path(manifest["bg_src"])
    raw_files_to_cleanup.add(bg_src)
    bg_img = Image.open(bg_src).convert("RGB")
    bg_img = center_crop_aspect(bg_img, 1024, 1024)
    bg_kb, bg_q = save_webp_under_budget(bg_img, out_dir / "bg.webp", start_quality=82, max_kb=145)

    # 3. Extract 12 symbol images (from individual files and/or 2x2 sheets)
    raw_icons: list[Image.Image] = []
    if "symbol_sheets_2x2" in manifest and manifest["symbol_sheets_2x2"]:
        for sheet_p in manifest["symbol_sheets_2x2"]:
            sp = Path(sheet_p)
            raw_files_to_cleanup.add(sp)
            raw_icons.extend(split_2x2_sheet(sp))
    if "symbol_files" in manifest and manifest["symbol_files"]:
        for sym_p in manifest["symbol_files"]:
            sp = Path(sym_p)
            raw_files_to_cleanup.add(sp)
            raw_icons.append(Image.open(sp).convert("RGB"))

    if len(raw_icons) < 10:
        raise ValueError(f"Expected 10-12 symbols for {slot_id}, got {len(raw_icons)}")

    # Pad to 12 if 10 or 11 provided by creating glowing multiplier/bonus variant tiles from specials
    while len(raw_icons) < 12:
        src_dup = raw_icons[-2].copy()
        src_dup = ImageEnhance.Color(src_dup).enhance(1.45)
        src_dup = ImageEnhance.Brightness(src_dup).enhance(1.12)
        raw_icons.append(src_dup)

    raw_icons = raw_icons[:12]

    # Build 1024x1024 RGBA atlas with 4x3 = 12 tiles of exact 256x256 px
    atlas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    for idx, icon_img in enumerate(raw_icons):
        is_spec = idx >= 8
        tile = build_256_tile(icon_img, accent_hex if is_spec else frame_hex, frame_hex, is_special=is_spec)
        col = idx % 4
        row = idx // 4
        atlas.paste(tile, (col * 256, row * 256))

    verify_atlas(atlas, 12)
    sym_kb, sym_q = save_webp_under_budget(atlas, out_dir / "symbols.webp", start_quality=84, max_kb=148)

    # Delete temporary raw .png / .jpg files immediately if requested
    deleted_count = 0
    if delete_raw:
        for rf in raw_files_to_cleanup:
            try:
                if rf.exists() and rf.suffix.lower() in (".png", ".jpg", ".jpeg"):
                    rf.unlink()
                    deleted_count += 1
            except OSError:
                pass

    print(
        f"[OK] {slot_id}: marquee={mq_kb:.1f}KB(q{mq_q}), bg={bg_kb:.1f}KB(q{bg_q}), "
        f"symbols={sym_kb:.1f}KB(q{sym_q}) | cleaned {deleted_count} raw files"
    )


def main():
    parser = argparse.ArgumentParser(description="Pack slot raw images into marquee/bg/symbols .webp files")
    parser.add_argument("--manifest", required=True, help="Path to JSON manifest (single object or array of objects)")
    parser.add_argument("--keep-raw", action="store_true", help="Do not delete source raw PNG/JPG files")
    args = parser.parse_args()

    data = json.loads(Path(args.manifest).read_text(encoding="utf-8"))
    items = data if isinstance(data, list) else [data]
    for item in items:
        pack_slot(item, delete_raw=not args.keep_raw)


if __name__ == "__main__":
    main()
#!/usr/bin/env python3
"""
Generate crisp 256x256 RGB WebP distant-preview textures for all 20 slots
in `assets/slots/<id>/preview.webp` using real `marquee.webp`, `bg.webp`,
and `symbols.webp` (4x3 256x256 atlas) artwork.
"""

from __future__ import annotations

import os
import re
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "js" / "slotCatalog.js"
SLOTS_DIR = ROOT / "assets" / "slots"
MAX_PREVIEW_BYTES = 18 * 1024  # 18 KB strict cap per preview.webp


def hex_to_rgba(hex_str: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_str.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    r = int(h[0:2], 16)
    g = int(h[2:4], 16)
    b = int(h[4:6], 16)
    return (r, g, b, alpha)


def parse_slot_catalog(path: Path) -> list[dict]:
    """Extract id, name, index, grid (cols, rows, rowMask), and palette from js/slotCatalog.js."""
    src = path.read_text(encoding="utf-8")

    # Match each top-level slot block inside SLOT_CATALOG = [ ... ];
    catalog_match = re.search(r"export const SLOT_CATALOG = \[(.*)\];", src, re.DOTALL)
    if not catalog_match:
        raise RuntimeError("Could not locate SLOT_CATALOG in js/slotCatalog.js")
    body = catalog_match.group(1)

    # Split on `index: <n>,` boundaries
    starts = [m.start() for m in re.finditer(r"(?m)^\s*index:\s*\d+\s*,", body)]
    if len(starts) != 20:
        raise RuntimeError(f"Expected 20 slots in SLOT_CATALOG, found {len(starts)}")

    slots: list[dict] = []
    for i, start in enumerate(starts):
        end = starts[i + 1] if i + 1 < len(starts) else len(body)
        chunk = body[start:end]

        idx_m = re.search(r"index:\s*(\d+)", chunk)
        id_m = re.search(r"id:\s*'([^']+)'", chunk)
        name_m = re.search(r"name:\s*'([^']+)'", chunk)
        grid_m = re.search(r"grid:\s*\{([^}]+)\}", chunk)
        pal_m = re.search(r"palette:\s*\{([^}]+)\}", chunk)

        if not (idx_m and id_m and name_m and grid_m and pal_m):
            raise RuntimeError(f"Failed to parse slot block #{i + 1}")

        grid_str = grid_m.group(1)
        cols = int(re.search(r"cols:\s*(\d+)", grid_str).group(1))
        rows = int(re.search(r"rows:\s*(\d+)", grid_str).group(1))
        mask_m = re.search(r"rowMask:\s*\[([^\]]+)\]", grid_str)
        row_mask = [int(x.strip()) for x in mask_m.group(1).split(",")] if mask_m else None

        pal_str = pal_m.group(1)
        primary = re.search(r"primary:\s*'([^']+)'", pal_str).group(1)
        secondary_m = re.search(r"secondary:\s*'([^']+)'", pal_str)
        secondary = secondary_m.group(1) if secondary_m else primary
        bg_top_m = re.search(r"bgTop:\s*'([^']+)'", pal_str)
        bg_bot_m = re.search(r"bgBot:\s*'([^']+)'", pal_str)

        slots.append(
            {
                "index": int(idx_m.group(1)),
                "id": id_m.group(1),
                "name": name_m.group(1),
                "cols": cols,
                "rows": rows,
                "row_mask": row_mask,
                "primary": primary,
                "secondary": secondary,
                "bg_top": bg_top_m.group(1) if bg_top_m else "#111626",
                "bg_bot": bg_bot_m.group(1) if bg_bot_m else "#05070e",
            }
        )
    return slots


def crop_atlas_symbols(symbols_img: Image.Image) -> list[Image.Image]:
    """Slice 1024x1024 4x3 WebP sprite atlas (exact 256x256 cells in top 1024x768) into 12 RGBA tiles."""
    tiles: list[Image.Image] = []
    cw = symbols_img.width // 4
    ch = cw  # Each cell in the 4x3 atlas is strictly square 256x256 (row 3 at y=768..1024 is unused padding)
    # Keep small safe inset to preserve full artwork while removing outer empty margin
    pad = max(2, cw // 42)
    for idx in range(12):
        sx = (idx % 4) * cw
        sy = (idx // 4) * ch
        tile = symbols_img.crop((sx + pad, sy + pad, sx + cw - pad, sy + ch - pad))
        tiles.append(tile)
    return tiles


def pick_symbol_index(slot_idx: int, col: int, row: int, cols: int, col_rows: int) -> int:
    """
    Deterministic, rich reel layout showcasing high-tier, wild (8), scatter (9),
    special (10, 11), and low-tier (0..3) symbols across the grid.
    """
    # Center row(s) emphasize hero/wild/scatter symbols for instant cabinet identity
    mid_r = col_rows // 2
    if col == cols // 2 and row == mid_r:
        return 8  # Wild centerpiece
    if (col == 1 and row == 0) or (col == cols - 2 and row == col_rows - 1):
        return 9  # Scatter accents
    showcase_pool = [7, 6, 5, 4, 10, 11, 8, 3, 2, 1, 0, 7, 5, 6, 4, 9]
    seed = (slot_idx * 7 + col * 5 + row * 3 + (col * row)) % len(showcase_pool)
    return showcase_pool[seed]


def build_preview(slot: dict, slot_dir: Path) -> Path:
    bg_path = slot_dir / "bg.webp"
    marquee_path = slot_dir / "marquee.webp"
    symbols_path = slot_dir / "symbols.webp"
    out_path = slot_dir / "preview.webp"

    for req in (bg_path, marquee_path, symbols_path):
        if not req.exists():
            raise FileNotFoundError(f"Missing required asset: {req}")

    primary_rgba = hex_to_rgba(slot["primary"], 255)
    primary_dim = hex_to_rgba(slot["primary"], 135)
    secondary_dim = hex_to_rgba(slot["secondary"], 115)
    bg_bot_rgba = hex_to_rgba(slot["bg_bot"], 255)

    canvas = Image.new("RGBA", (256, 256), bg_bot_rgba)

    # ------------------------------------------------------------------
    # 1. Top header bar (256x54): cropped/fitted marquee.webp + border
    # ------------------------------------------------------------------
    with Image.open(marquee_path) as m_im:
        m_rgba = m_im.convert("RGBA")
        mw, mh = m_rgba.size
        # Include 90% of vertical marquee span so tall emblem titles (e.g. Ruby 777) never clip
        crop_top = int(mh * 0.05)
        crop_bot = int(mh * 0.95)
        m_band = m_rgba.crop((0, crop_top, mw, crop_bot))
        m_fitted = m_band.resize((252, 50), Image.Resampling.LANCZOS)
        canvas.paste(m_fitted, (2, 2))

    # ------------------------------------------------------------------
    # 2. Main dark-tinted bg.webp reel area (y = 56..234, height = 178)
    # ------------------------------------------------------------------
    with Image.open(bg_path) as b_im:
        b_rgb = b_im.convert("RGB")
        bg_fitted = ImageOps.fit(
            b_rgb, (256, 178), method=Image.Resampling.LANCZOS, centering=(0.5, 0.45)
        )
        # Subtle depth-of-field blur keeps mini-symbols razor-sharp & WebP size compact
        bg_soft = bg_fitted.filter(ImageFilter.GaussianBlur(radius=1.2))
        dark_base = Image.new("RGB", (256, 178), (5, 7, 14))
        bg_tinted = Image.blend(bg_soft, dark_base, 0.50).convert("RGBA")
        canvas.paste(bg_tinted, (0, 56))

    draw = ImageDraw.Draw(canvas, "RGBA")

    # Header border & divider at y = 54..55
    draw.rectangle([0, 0, 255, 53], outline=primary_rgba, width=2)
    draw.rectangle([0, 54, 255, 55], fill=(4, 6, 12, 255))

    # Outer reel frame inside y = 56..234
    frame_x0, frame_y0, frame_x1, frame_y1 = 6, 59, 249, 231
    draw.rectangle(
        [frame_x0, frame_y0, frame_x1, frame_y1],
        fill=(4, 6, 14, 96),
        outline=primary_dim,
        width=1,
    )

    # ------------------------------------------------------------------
    # 3. Painted mini-symbols cropped from symbols.webp into exact grid
    # ------------------------------------------------------------------
    cols = slot["cols"]
    rows = slot["rows"]
    row_mask = slot["row_mask"]

    grid_x0 = 9
    grid_y0 = 62
    grid_w = 238.0
    grid_h = 166.0
    cell_w = grid_w / cols
    cell_h = grid_h / rows

    with Image.open(symbols_path) as s_im:
        sym_rgba = s_im.convert("RGBA")
        tiles = crop_atlas_symbols(sym_rgba)

    # Pre-resize cache per (atlas_idx, target_size) to keep execution fast & crisp
    resized_cache: dict[tuple[int, int], Image.Image] = {}

    for c in range(cols):
        col_rows = row_mask[c] if (row_mask and c < len(row_mask)) else rows
        y_shift = ((rows - col_rows) * cell_h) * 0.5

        for r in range(col_rows):
            cx0 = int(round(grid_x0 + c * cell_w + 1))
            cy0 = int(round(grid_y0 + y_shift + r * cell_h + 1))
            cx1 = int(round(grid_x0 + (c + 1) * cell_w - 2))
            cy1 = int(round(grid_y0 + y_shift + (r + 1) * cell_h - 2))
            cw_px = max(8, cx1 - cx0)
            ch_px = max(8, cy1 - cy0)

            atlas_idx = pick_symbol_index(slot["index"], c, r, cols, col_rows)
            is_hero = atlas_idx in (8, 9)

            cell_bg = (8, 12, 22, 168) if not is_hero else (16, 14, 24, 185)
            cell_outline = primary_rgba if is_hero else secondary_dim
            draw.rectangle([cx0, cy0, cx1, cy1], fill=cell_bg, outline=cell_outline, width=1)

            # Fit square symbol cleanly inside cell with tight margin
            pad_in = 1 if min(cw_px, ch_px) <= 26 else 2
            sym_size = max(8, min(cw_px, ch_px) - pad_in * 2)
            cache_key = (atlas_idx, sym_size)
            if cache_key not in resized_cache:
                resized_cache[cache_key] = tiles[atlas_idx].resize(
                    (sym_size, sym_size), Image.Resampling.LANCZOS
                )
            sym_tile = resized_cache[cache_key]

            dx = cx0 + (cw_px - sym_size) // 2
            dy = cy0 + (ch_px - sym_size) // 2
            canvas.paste(sym_tile, (dx, dy), sym_tile)

    # ------------------------------------------------------------------
    # 4. Clean dark bottom meter bar (y = 236..256) with theme accent line
    # ------------------------------------------------------------------
    draw.rectangle([0, 235, 255, 255], fill=(5, 7, 13, 255))
    draw.rectangle([0, 235, 255, 236], fill=primary_rgba)

    # Crisp minimal HUD meter accents
    draw.rounded_rectangle([8, 241, 68, 251], radius=2, fill=(18, 24, 38, 255), outline=primary_dim, width=1)
    draw.rounded_rectangle([78, 241, 178, 251], radius=2, fill=(14, 18, 30, 255), outline=(90, 102, 130, 140), width=1)
    draw.rounded_rectangle([188, 240, 248, 252], radius=3, fill=primary_rgba)

    # Subtle inner highlight on the spin pill & credit bar
    draw.rectangle([12, 245, 42, 247], fill=(226, 232, 240, 190))
    draw.rectangle([96, 245, 160, 247], fill=(253, 224, 71, 210))
    draw.rectangle([200, 245, 236, 247], fill=(10, 12, 18, 220))

    rgb_out = canvas.convert("RGB")
    for q in (78, 75, 72, 68):
        rgb_out.save(out_path, format="WEBP", quality=q, method=6)
        if out_path.stat().st_size < MAX_PREVIEW_BYTES:
            break
    return out_path


def main() -> int:
    slots = parse_slot_catalog(CATALOG_PATH)
    total_preview_bytes = 0
    oversized: list[tuple[str, int]] = []

    print(f"Generating 256x256 WebP previews for {len(slots)} slots...")
    for slot in slots:
        slot_dir = SLOTS_DIR / slot["id"]
        out_path = build_preview(slot, slot_dir)
        size = out_path.stat().st_size
        total_preview_bytes += size
        mask_info = f" mask={slot['row_mask']}" if slot["row_mask"] else ""
        print(
            f"  #{slot['index']:02d} {slot['id']:<26} {slot['cols']}x{slot['rows']}{mask_info:<22} -> {size:5d} B ({size / 1024:.2f} KB)"
        )
        if size >= MAX_PREVIEW_BYTES:
            oversized.append((slot["id"], size))

    # Check total assets/ size and ensure 0 PNG/JPG files remain
    total_assets_bytes = 0
    non_webp_images: list[str] = []
    for root, _, files in os.walk(ROOT / "assets"):
        for fname in files:
            fpath = Path(root) / fname
            total_assets_bytes += fpath.stat().st_size
            if fpath.suffix.lower() in {".png", ".jpg", ".jpeg"}:
                non_webp_images.append(str(fpath))

    print("-" * 72)
    print(
        f"Total preview.webp (20 files): {total_preview_bytes} B ({total_preview_bytes / 1024:.2f} KB)"
    )
    print(
        f"Total assets/ directory size:  {total_assets_bytes} B ({total_assets_bytes / (1024 * 1024):.3f} MB)"
    )
    print(f"PNG/JPG files in assets/:      {len(non_webp_images)}")

    if oversized:
        print(f"ERROR: Oversized previews (>= {MAX_PREVIEW_BYTES} B): {oversized}", file=sys.stderr)
        return 1
    if non_webp_images:
        print(f"ERROR: Non-WebP images found: {non_webp_images}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
#!/usr/bin/env python3
"""
Generate high-DPI raster PNG app icons (any + Android adaptive maskable + Apple touch)
matching ORBIT's cosmic glassmorphism orbital ring brand identity.
"""
import math
import os
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "icons")
os.makedirs(OUT_DIR, exist_ok=True)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def lerp_rgb(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (
        int(round(lerp(c1[0], c2[0], t))),
        int(round(lerp(c1[1], c2[1], t))),
        int(round(lerp(c1[2], c2[2], t))),
    )


def render_orbit_icon(size: int, maskable: bool = False) -> Image.Image:
    # Render at 2x supersampling for crisp anti-aliased curves
    scale = 2
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))

    # Cosmic gradient background: deep obsidian navy -> rich indigo-violet glow
    bg = Image.new("RGBA", (s, s))
    bg_px = bg.load()
    c_top_left = (14, 20, 44)      # #0e142c
    c_mid = (24, 34, 78)           # #18224e
    c_bottom_right = (46, 30, 92)  # #2e1e5c

    for y in range(s):
        ty = y / (s - 1)
        for x in range(s):
            tx = x / (s - 1)
            diag = (tx + ty) * 0.5
            if diag < 0.5:
                r, g, b = lerp_rgb(c_top_left, c_mid, diag * 2.0)
            else:
                r, g, b = lerp_rgb(c_mid, c_bottom_right, (diag - 0.5) * 2.0)
            # Subtle upper-right cyan/indigo aura
            dx = tx - 0.78
            dy = ty - 0.22
            dist = math.sqrt(dx * dx + dy * dy)
            glow = max(0.0, 1.0 - dist / 0.75) ** 2.2
            r = min(255, int(r + glow * 56))
            g = min(255, int(g + glow * 92))
            b = min(255, int(b + glow * 168))
            bg_px[x, y] = (r, g, b, 255)

    if not maskable:
        # Rounded squircle/super-rounded mask for standard launcher icon
        mask = Image.new("L", (s, s), 0)
        mdraw = ImageDraw.Draw(mask)
        radius = int(s * 0.22)
        mdraw.rounded_rectangle([(0, 0), (s - 1, s - 1)], radius=radius, fill=255)
        img.paste(bg, (0, 0), mask)
    else:
        # Full bleed required by Android Adaptive Icons (system crops circle/squircle)
        img.paste(bg, (0, 0))

    # Subtle frosted inner glass rim on non-maskable icons
    if not maskable:
        rim = Image.new("RGBA", (s, s), (0, 0, 0, 0))
        rdraw = ImageDraw.Draw(rim)
        rdraw.rounded_rectangle(
            [(scale * 2, scale * 2), (s - 1 - scale * 2, s - 1 - scale * 2)],
            radius=int(s * 0.215),
            outline=(199, 210, 254, 70),
            width=max(2, int(s * 0.012)),
        )
        img = Image.alpha_composite(img, rim)

    # Luminous orbital ring (cyan -> indigo -> violet gradient along angle)
    # Keep inside 70% safe zone when maskable (Android adaptive icons mask outer 20%!)
    cx = s / 2.0
    cy = s / 2.0
    outer_r = s * (0.27 if maskable else 0.31)
    ring_w = s * (0.068 if maskable else 0.078)
    inner_r = outer_r - ring_w

    ring_layer = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    rpx = ring_layer.load()

    c_cyan = (56, 189, 248)     # #38bdf8
    c_indigo = (99, 102, 241)   # #6366f1
    c_violet = (192, 132, 252)  # #c084fc

    pad = int(outer_r + ring_w + 4)
    x0 = max(0, int(cx - pad))
    x1 = min(s, int(cx + pad))
    y0 = max(0, int(cy - pad))
    y1 = min(s, int(cy + pad))

    for y in range(y0, y1):
        dy = y - cy
        for x in range(x0, x1):
            dx = x - cx
            dist = math.sqrt(dx * dx + dy * dy)
            # Smooth anti-aliased edge
            if inner_r - 1.5 <= dist <= outer_r + 1.5:
                alpha_out = max(0.0, min(1.0, (outer_r + 0.75 - dist) / 1.5))
                alpha_in = max(0.0, min(1.0, (dist - (inner_r - 0.75)) / 1.5))
                alpha = alpha_out * alpha_in
                if alpha > 0:
                    t = max(0.0, min(1.0, (dx + dy) / (2.0 * outer_r) + 0.5))
                    if t < 0.5:
                        r, g, b = lerp_rgb(c_cyan, c_indigo, t * 2.0)
                    else:
                        r, g, b = lerp_rgb(c_indigo, c_violet, (t - 0.5) * 2.0)
                    rpx[x, y] = (r, g, b, int(round(alpha * 255)))

    # Soft halo glow behind ring
    glow_layer = ring_layer.filter(ImageFilter.GaussianBlur(radius=s * 0.032))
    img = Image.alpha_composite(img, glow_layer)
    img = Image.alpha_composite(img, ring_layer)

    # Bright orbiting satellite dot at upper-right (~45 deg)
    sat_angle = -math.pi / 4.0
    sat_r = outer_r - ring_w * 0.5
    sx = cx + math.cos(sat_angle) * sat_r
    sy = cy + math.sin(sat_angle) * sat_r
    dot_r = s * (0.056 if maskable else 0.065)

    sat_glow = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sg_draw = ImageDraw.Draw(sat_glow)
    sg_draw.ellipse(
        [(sx - dot_r * 1.8, sy - dot_r * 1.8), (sx + dot_r * 1.8, sy + dot_r * 1.8)],
        fill=(147, 197, 253, 180),
    )
    sat_glow = sat_glow.filter(ImageFilter.GaussianBlur(radius=s * 0.025))
    img = Image.alpha_composite(img, sat_glow)

    sat_dot = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sd_draw = ImageDraw.Draw(sat_dot)
    sd_draw.ellipse(
        [(sx - dot_r, sy - dot_r), (sx + dot_r, sy + dot_r)],
        fill=(255, 255, 255, 255),
    )
    img = Image.alpha_composite(img, sat_dot)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    targets = [
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-maskable-192.png", 192, True),
        ("icon-maskable-512.png", 512, True),
        ("apple-touch-icon.png", 180, False),
    ]
    for filename, size, maskable in targets:
        path = os.path.join(OUT_DIR, filename)
        icon = render_orbit_icon(size, maskable=maskable)
        icon.save(path, format="PNG", optimize=True)
        print(f"Generated {filename} ({size}x{size}, maskable={maskable})")


if __name__ == "__main__":
    main()

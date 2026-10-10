import os
import math
from PIL import Image, ImageDraw, ImageFont, ImageFilter

def draw_soundwave_icon(size, is_round=False, is_foreground=False):
    # Render at 4x for extreme antialiasing sharpness
    scale = 4
    w = size * scale
    h = size * scale
    
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    if not is_foreground:
        # Draw background squircle or circle
        pad = int(w * 0.04)
        if is_round:
            draw.ellipse([pad, pad, w - pad, h - pad], fill=(11, 19, 41, 255))
            # Subtle border
            draw.ellipse([pad, pad, w - pad, h - pad], outline=(56, 189, 248, 60), width=max(2, int(w * 0.015)))
        else:
            radius = int(w * 0.22)
            draw.rounded_rectangle([pad, pad, w - pad, h - pad], radius=radius, fill=(11, 19, 41, 255))
            # Subtle border
            draw.rounded_rectangle([pad, pad, w - pad, h - pad], radius=radius, outline=(56, 189, 248, 60), width=max(2, int(w * 0.015)))
            
        # Subtle central radial glow
        glow_radius = int(w * 0.35)
        cx, cy = w // 2, h // 2
        for r in range(glow_radius, 0, -4):
            alpha = int(25 * (1 - r / glow_radius))
            draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(56, 189, 248, alpha))
    
    # Wave bars geometry
    # 5 bars centered: positions and heights relative to w
    # Foreground adaptive icon requires content to be inside 66% safe zone
    zone_factor = 0.55 if is_foreground else 0.65
    content_w = w * zone_factor
    content_h = h * zone_factor
    
    cx = w / 2
    cy = h / 2
    
    bar_width = content_w * 0.12
    bar_spacing = content_w * 0.22
    
    # 5 bars relative heights: 0.35, 0.65, 1.0, 0.65, 0.35
    height_ratios = [0.36, 0.68, 1.0, 0.68, 0.36]
    
    # Top color: (2, 132, 199) -> Bottom color: (56, 189, 248) -> cyan (6, 182, 212)
    for i, ratio in enumerate(height_ratios):
        bx = cx + (i - 2) * bar_spacing
        bh = content_h * ratio
        by_top = cy - bh / 2
        by_bot = cy + bh / 2
        
        # Draw gradient vertical line by drawing slices or rounded rectangle
        rad = bar_width / 2
        draw.rounded_rectangle(
            [bx - rad, by_top, bx + rad, by_bot],
            radius=rad,
            fill=(56, 189, 248, 255)
        )
        
        # Subtle highlight on top half of each bar
        draw.rounded_rectangle(
            [bx - rad, by_top, bx + rad, cy],
            radius=rad,
            fill=(2, 132, 199, 240)
        )
    
    # Downsample with high-quality Lanczos filter
    final_img = img.resize((size, size), Image.Resampling.LANCZOS)
    return final_img

def draw_splash_screen(width, height):
    # Splash screen with dark gradient background and centered Katahanda logo
    img = Image.new("RGBA", (width, height), (11, 19, 41, 255))
    draw = ImageDraw.Draw(img)
    
    # Central glow
    cx, cy = width // 2, height // 2 - int(height * 0.05)
    max_glow = min(width, height) // 2
    for r in range(max_glow, 0, -8):
        alpha = int(22 * (1 - r / max_glow))
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(56, 189, 248, alpha))
        
    # Draw central soundwave
    icon_size = int(min(width, height) * 0.32)
    icon = draw_soundwave_icon(icon_size, is_round=True)
    img.paste(icon, (cx - icon_size // 2, cy - icon_size // 2), icon)
    
    return img

def main():
    print("Generating Katahanda icons and assets...")
    
    # 1. PWA & Web icons
    pwa_192 = draw_soundwave_icon(192)
    pwa_192.save("frontend/public/pwa-192x192.png")
    print("Saved frontend/public/pwa-192x192.png")
    
    pwa_512 = draw_soundwave_icon(512)
    pwa_512.save("frontend/public/pwa-512x512.png")
    print("Saved frontend/public/pwa-512x512.png")
    
    apple_icon = draw_soundwave_icon(180)
    apple_icon.save("frontend/public/apple-touch-icon.png")
    print("Saved frontend/public/apple-touch-icon.png")
    
    # 2. Android mipmap densities
    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    
    base_res = "frontend/android/app/src/main/res"
    for folder, size in densities.items():
        folder_path = os.path.join(base_res, folder)
        os.makedirs(folder_path, exist_ok=True)
        
        # Standard launcher icon
        std_icon = draw_soundwave_icon(size)
        std_icon.save(os.path.join(folder_path, "ic_launcher.png"))
        
        # Round launcher icon
        rnd_icon = draw_soundwave_icon(size, is_round=True)
        rnd_icon.save(os.path.join(folder_path, "ic_launcher_round.png"))
        
        # Foreground adaptive icon (larger canvas)
        fg_size = int(size * 2.25)
        fg_icon = draw_soundwave_icon(fg_size, is_foreground=True)
        fg_icon.save(os.path.join(folder_path, "ic_launcher_foreground.png"))
        
        print(f"Saved {folder} icons (size {size}px, fg {fg_size}px)")
        
    # 3. Android Splash Screens
    splash_portrait = {
        "drawable": (480, 800),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
    }
    splash_landscape = {
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    
    for folder, (sw, sh) in splash_portrait.items():
        fpath = os.path.join(base_res, folder)
        os.makedirs(fpath, exist_ok=True)
        sp = draw_splash_screen(sw, sh)
        sp.save(os.path.join(fpath, "splash.png"))
        print(f"Saved {folder}/splash.png ({sw}x{sh})")
        
    for folder, (sw, sh) in splash_landscape.items():
        fpath = os.path.join(base_res, folder)
        os.makedirs(fpath, exist_ok=True)
        sp = draw_splash_screen(sw, sh)
        sp.save(os.path.join(fpath, "splash.png"))
        print(f"Saved {folder}/splash.png ({sw}x{sh})")
        
    print("All Katahanda icons and splash assets successfully generated!")

if __name__ == "__main__":
    main()

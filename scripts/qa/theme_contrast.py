"""
Проверка контраста текста в общих палитрах. Запуск: python3 scripts/qa/theme_contrast.py
Нужен Playwright с Chromium (или PW_CHROMIUM). Сервер и сборка приложения не нужны.
"""
import os
from itertools import product
from pathlib import Path

from playwright.sync_api import sync_playwright


CSS = Path(__file__).resolve().parents[2] / "src/design/themes.css"
SURFACES = ("bg", "bg-2", "surface", "surface-2", "surface-3", "glass", "header-glass")
TONES = ("accent", "gold", "success", "danger", "warning", "info")
SOFT = tuple(f"{tone}-soft" for tone in TONES)
PAIRS = [
    *product(("ink", "ink-2", "ink-3"), SURFACES + SOFT),
    *product(("accent",), SURFACES + ("gold-soft",)),
    ("on-accent", "accent"), ("on-accent", "accent-2"),
    *(("gold-ink" if tone == "gold" else tone, f"{tone}-soft") for tone in TONES),
]
NAMES = sorted({name for pair in PAIRS for name in pair})


def luminance(rgb):
    def linear(channel):
        c = channel / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = map(linear, rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def palette(page, theme, winter, accent):
    # Учитываем реальный каскад. Под полупрозрачную панель подставляем самый невыгодный фон.
    return page.evaluate("""({ theme, winter, accent, names }) => {
        const root = document.documentElement;
        root.dataset.theme = theme;
        if (winter) root.dataset.winter = winter; else delete root.dataset.winter;
        if (accent) root.dataset.accent = accent; else delete root.dataset.accent;
        const style = getComputedStyle(root);
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        return Object.fromEntries(names.map(name => {
            const color = style.getPropertyValue('--' + name).trim();
            if (!CSS.supports('color', color)) throw new Error('Нет цвета --' + name);
            ctx.fillStyle = theme === 'light' ? 'black' : 'white';
            ctx.fillRect(0, 0, 1, 1);
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            return [name, [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3)];
        }));
    }""", dict(theme=theme, winter=winter, accent=accent, names=NAMES))


def main():
    variants = list(product(("light", "dark"), ("", "gzhel", "khokhloma"),
                            ("", "malachite", "cobalt", "gold")))
    fails = []
    seasonal = {}
    minimum = float("inf")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("PW_CHROMIUM") or None)
        page = browser.new_page()
        page.add_style_tag(path=CSS)
        for theme, winter, accent in variants:
            colors = palette(page, theme, winter, accent)
            if winter and seasonal.setdefault((theme, winter), colors) != colors:
                fails.append(f"{theme}/{winter}: сохранённый акцент {accent} меняет зимнюю палитру")
            levels = {name: luminance(value) for name, value in colors.items()}
            for fg, bg in PAIRS:
                lo, hi = sorted((levels[fg], levels[bg]))
                contrast = (hi + 0.05) / (lo + 0.05)
                minimum = min(minimum, contrast)
                if contrast < 4.5:
                    fails.append(f"{theme}/{winter or 'off'}/{accent or 'crimson'}: {fg} на {bg} = {contrast:.3f}")
        browser.close()
    if fails:
        raise SystemExit("\n".join(fails))
    print(f"{len(variants)} вариантов × {len(PAIRS)} пар; минимум {minimum:.3f}:1")


if __name__ == "__main__":
    main()

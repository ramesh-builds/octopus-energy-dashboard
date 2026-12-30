"""
WCAG 2.2 AA Automated Accessibility & Contrast Audit Tests.
Checks color contrast ratios for both Light & Dark themes in globals.css,
semantic landmarks, dialog accessibility, and ARIA labels across components.
Run with: python3 -m unittest discover -s tests -v
"""

from __future__ import annotations

import re
import unittest
from pathlib import Path
from typing import Dict, Tuple

ROOT_DIR = Path(__file__).resolve().parent.parent
CSS_PATH = ROOT_DIR / "src" / "app" / "globals.css"
COMPONENTS_DIR = ROOT_DIR / "src" / "components"
LAYOUT_PATH = ROOT_DIR / "src" / "app" / "layout.tsx"
BUILT_HTML = ROOT_DIR / "out" / "MyEnergyDashboard.html"


def hex_to_rgb(hex_color: str) -> Tuple[float, float, float]:
    h = hex_color.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore[return-value]


def relative_luminance(hex_color: str) -> float:
    """WCAG 2.2 relative luminance formula."""
    r, g, b = hex_to_rgb(hex_color)

    def linear(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)


def contrast_ratio(fg: str, bg: str) -> float:
    l1 = relative_luminance(fg)
    l2 = relative_luminance(bg)
    lighter, darker = max(l1, l2), min(l1, l2)
    return (lighter + 0.05) / (darker + 0.05)


def parse_css_tokens(css_text: str, selector: str) -> Dict[str, str]:
    pattern = re.escape(selector) + r"\s*\{([^}]*)\}"
    match = re.search(pattern, css_text, re.DOTALL)
    if not match:
        return {}
    block = match.group(1)
    return dict(re.findall(r"(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{3,6})\s*;", block))


class TestWcag22ColorContrast(unittest.TestCase):
    """WCAG 2.2 SC 1.4.3 Contrast (Minimum): >= 4.5:1 for normal text."""

    @classmethod
    def setUpClass(cls) -> None:
        css = CSS_PATH.read_text(encoding="utf-8")
        cls.light = parse_css_tokens(css, ":root")
        cls.dark = parse_css_tokens(css, 'html[data-theme="dark"]')

    def _assert_aa(self, theme_name: str, tokens: Dict[str, str], fg_var: str, bg_var: str, minimum: float = 4.5) -> None:
        self.assertIn(fg_var, tokens, f"{theme_name} missing {fg_var}")
        self.assertIn(bg_var, tokens, f"{theme_name} missing {bg_var}")
        ratio = contrast_ratio(tokens[fg_var], tokens[bg_var])
        self.assertGreaterEqual(
            ratio,
            minimum,
            f"{theme_name} contrast {fg_var} ({tokens[fg_var]}) on {bg_var} ({tokens[bg_var]}) "
            f"is {ratio:.2f}:1 (requires >= {minimum}:1 for WCAG 2.2 AA)",
        )

    def test_light_mode_text_contrast(self) -> None:
        for bg in ("--bg-surface", "--bg-canvas"):
            self._assert_aa("light", self.light, "--ink-primary", bg)
            self._assert_aa("light", self.light, "--ink-secondary", bg)
            self._assert_aa("light", self.light, "--ink-muted", bg)
        # Semantic accents on card surface and their tinted badges
        self._assert_aa("light", self.light, "--offpeak", "--bg-surface")
        self._assert_aa("light", self.light, "--offpeak", "--offpeak-bg")
        self._assert_aa("light", self.light, "--gas", "--bg-surface")
        self._assert_aa("light", self.light, "--gas", "--gas-bg")
        self._assert_aa("light", self.light, "--btn-active-fg", "--btn-active-bg")

    def test_dark_mode_text_contrast(self) -> None:
        for bg in ("--bg-surface", "--bg-canvas"):
            self._assert_aa("dark", self.dark, "--ink-primary", bg)
            self._assert_aa("dark", self.dark, "--ink-secondary", bg)
            self._assert_aa("dark", self.dark, "--ink-muted", bg)
        self._assert_aa("dark", self.dark, "--offpeak", "--bg-surface")
        self._assert_aa("dark", self.dark, "--offpeak", "--offpeak-bg")
        self._assert_aa("dark", self.dark, "--peak", "--bg-surface")
        self._assert_aa("dark", self.dark, "--peak", "--peak-bg")
        self._assert_aa("dark", self.dark, "--gas", "--bg-surface")
        self._assert_aa("dark", self.dark, "--gas", "--gas-bg")
        self._assert_aa("dark", self.dark, "--btn-active-fg", "--btn-active-bg")


class TestWcag22SemanticsAndAria(unittest.TestCase):
    """WCAG 2.2 SC 1.3.1, 2.4.1, 2.4.2, 3.1.1, 4.1.2 checks."""

    def test_document_language_and_landmarks(self) -> None:
        layout = LAYOUT_PATH.read_text(encoding="utf-8")
        self.assertIn('lang="en"', layout, "WCAG 3.1.1 requires lang attribute on <html>")

        dashboard = (COMPONENTS_DIR / "EnergyDashboard.tsx").read_text(encoding="utf-8")
        for tag in ("<header", "<nav", "<main", "<footer", "<h1"):
            self.assertIn(tag, dashboard, f"Missing landmark/heading {tag} in EnergyDashboard.tsx")
        self.assertIn('aria-label="Dashboard sections"', dashboard)

    def test_dialogs_have_accessible_names_and_light_dismiss(self) -> None:
        for dialog_file in ("ConnectOctopusDialog.tsx", "ScoreExplainerDialog.tsx"):
            src = (COMPONENTS_DIR / dialog_file).read_text(encoding="utf-8")
            self.assertIn("<dialog", src)
            self.assertIn("aria-labelledby=", src, f"{dialog_file} missing aria-labelledby")
            self.assertIn('closedby: "any"', src, f"{dialog_file} missing closedby='any'")
            self.assertIn('aria-label="Close dialog"', src, f"{dialog_file} missing visible close button label")

    def test_all_svgs_have_accessible_roles_or_labels(self) -> None:
        for tsx in COMPONENTS_DIR.glob("*.tsx"):
            text = tsx.read_text(encoding="utf-8")
            for match in re.finditer(r"<svg\b[^>]*>", text, re.DOTALL):
                tag = match.group(0)
                has_a11y = ("aria-label=" in tag) or ('aria-hidden="true"' in tag)
                self.assertTrue(has_a11y, f"Unlabelled <svg> in {tsx.name}: {tag[:80]}")

    def test_built_html_has_no_zoom_lock(self) -> None:
        if not BUILT_HTML.is_file():
            self.skipTest("out/MyEnergyDashboard.html not built")
        html = BUILT_HTML.read_text(encoding="utf-8")
        self.assertIn('lang="en"', html)
        self.assertNotIn("user-scalable=no", html.lower(), "WCAG 1.4.4 prohibits disabling pinch-zoom")
        self.assertNotIn("maximum-scale=1", html.lower(), "WCAG 1.4.4 prohibits locking max viewport scale")


if __name__ == "__main__":
    unittest.main()

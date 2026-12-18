#!/usr/bin/env python3
"""Static guardrails for mobile touch targets and keyboard-safe modal CSS."""
from pathlib import Path
import re
import sys

css = Path("src/index.css").read_text(encoding="utf-8")
download_button = Path("src/components/DownloadButton.tsx").read_text(encoding="utf-8")

required = {
    "icon controls": r"\.harmonia-icon-button\s*,\s*\.harmonia-mini-player-action\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px",
    "track row actions": r"\.harmonia-track-row button\s*,\s*\.harmonia-track-row \[role='button'\]\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px",
    "mobile navigation": r"\.musick-mobile-nav button\s*\{[^}]*min-height:\s*44px",
    "modal keyboard scrolling": r"\.musick-modal-panel\s*\{[^}]*overflow-y:\s*auto[^}]*overscroll-behavior-y:\s*contain",
    "small-screen chip height": r"\.harmonia-chip\s*\{[^}]*min-height:\s*40px",
    "header and expanded-player controls": r"\.harmonia-header button,\s*\.musick-expanded-player button,\s*\.musick-modal-panel button\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px",
}
errors = [label for label, pattern in required.items() if not re.search(pattern, css, re.S)]
if "musick-touch-target" not in download_button:
    errors.append("download button hit area")
if errors:
    print("Mobile interaction CSS checks failed: " + ", ".join(errors), file=sys.stderr)
    raise SystemExit(1)
print(f"Mobile interaction CSS checks passed ({len(required)} guardrails).")

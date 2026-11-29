# OneByOne portable toolkit

The downloadable artifacts are generated for the Persian OneByOne/Hades site.

## Outputs

- `public/downloads/OneByOne-Print-Planner.pdf`: six pages, five portrait A4 pages and one landscape A4 weekly planner.
- `public/downloads/OneByOne-Obsidian.zip`: a new, self-contained Obsidian vault with ordinary Markdown templates, native plugin settings and optional branded CSS. No community plugins or executable scripts.
- `templates/obsidian/`: readable, editable source of the vault.

The PDF contains an undated daily planner, Saturday-to-Friday week, weekly review, WOOP/if-then card, two four-week habit trackers and a short usage/source guide. The writing space and paper background are intentional: the planner should remain usable in monochrome and use little ink.

## Rebuild

Install `reportlab` and `pymupdf` in a suitable Python environment, and provide Mikhak-Regular.ttf and Mikhak-Medium.ttf under `public/assets/fonts/`, or point `ONEBYONE_FONT_DIR` at their directory. Font license: SIL Open Font License.

```sh
ONEBYONE_FONT_DIR=/path/to/mikhak-fonts python scripts/build-print-kit.py
```

ReportLab creates the page canvas. MuPDF's HTML text engine provides native Persian shaping and right-to-left layout. There is no hand-reversed Persian text. The generator rejects text blocks that do not fit their assigned bounds.

The source vault is zipped under the `OneByOne-Obsidian/` root folder. Existing-vault import instructions avoid replacing the recipient's settings.

## Evidence and product boundaries

These tools implement planning cues, progress monitoring and deliberate time allocation. Three sample task rows, four weeks of tracking, session lengths and buffer amounts are layout or user choices, not scientifically optimal prescriptions. Source links are included in the PDF and the vault's Methods.md. Task state is not synchronized between PDF, Obsidian and the web app.

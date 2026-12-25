# joa.ai

The source of a hand-built portfolio site.

## About

Static HTML, CSS and JavaScript with no framework, no dependencies and no build step.

| path | what it holds |
|---|---|
| `index.html` | the portfolio: work and craft tabs |
| `citrus-jelly/` | a soft-body orange slice in WebGPU |
| `week-resolved/` | an engineering write-up |
| `functions/hit.js` | passes each page view to the visit counter; no cookie. Figures: `node scripts/stats.mjs` in the shippersstudio repo |
| `assets/` | images and video; `manifest.json` lists which optional pieces to show |
| `HANDOFF.md` | design constraints and notes on open work |

## Setup

You need a browser and Python 3 (only to serve the files). There is nothing to install.

```bash
git clone https://github.com/mrshippers/portfolio.git
cd portfolio
```

## Running

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765.

The jelly scene needs a browser with WebGPU; without it the page shows a fallback message. Fonts load from Google Fonts.

There is no lint or test suite. Before merging a change, check both tabs at desktop and phone widths with a clean console.

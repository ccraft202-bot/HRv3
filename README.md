# Strength Allocation Performance Reviews — MVP (v3)

This is a single-page static prototype (HTML/CSS/JS) you can host on GitHub Pages.

## What this MVP implements

**New strength allocation system:**
- Max **5 strengths** can receive points (max 5 non-zero skills)
- Max **5 points** per skill
- Rating → budget mapping (small numbers):
  - Does not meet: **8**
  - Meets some: **10**
  - Meets: **12**
  - Exceeds: **15**
  - Significantly exceeds: **18**
- Meets+ requires **≥1 skill at 4+**
- Exceeds+ requires **≥2 skills at 4+**
- Max **2** skills can be a **5**
- Evidence required for top strengths (default: top 2, tie-expanded)
- Growth focus required (1–2 items)

**Manager UX includes prior cycle context (read-only)** + delta comparison.

**Org Insights** includes an executive dashboard with:
- Strength capital by skill (totals)
- Coverage (% selecting skill)
- Elite density (% with a 5)
- Gaps/clusters vs baseline
- Team heatmap
- Drill-down modal by skill

## Hosting on GitHub Pages

Upload these files to the root of your repo:
- `index.html`
- `styles.css`
- `app.js`
- `README.md`

Then enable GitHub Pages:
- Settings → Pages → Deploy from branch → `main` → `/ (root)`

## Local testing

```bash
python3 -m http.server 8000
```

Open: http://localhost:8000

## GitHub Pages hosting (recommended)

**Fastest setup**

1. Create a new GitHub repo
2. Upload **index.html**, **styles.css**, **app.js** to the repo root
3. Repo → Settings → Pages → Deploy from branch → `main` → `/(root)`

**If you see a white/blank page**

- Confirm these load (no 404):
  - `/Revised-HR/index.html`
  - `/Revised-HR/app.js`
  - `/Revised-HR/styles.css`
- Ensure `index.html` references `./app.js` and `./styles.css` (no leading `/`)
- Hard refresh: Cmd/Ctrl + Shift + R

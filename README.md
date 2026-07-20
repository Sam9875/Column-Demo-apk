# Column Recommender — Interactive Prototype

Working **news feed prototype** for the Column thesis project.

- Cold-start onboarding (survey-style preferences)
- Personalized feed with open / save / skip
- Warm demo users
- Explainability (“Why?”)
- Debug panel (v4 re-rank: freshness, MMR, caps)
- Offline rich article catalog (no backend required)

> Demo scope: offline catalog + thesis ranking rules. Warm scores stand in for the trained two-tower model; not live production data.

---

## Try the web demo

### Option 1 — GitHub Pages (after you enable it)

Once Pages is on for this repo:

**https://YOUR_GITHUB_USERNAME.github.io/column-recommender-demo/**

### Option 2 — Run locally

```bash
# from this folder
python -m http.server 8790
```

Open: http://127.0.0.1:8790/

---

## Android APK

Download from this repo:

- [`release/Column_Prototype.apk`](./release/Column_Prototype.apk)

Or from **Releases** (if published).

**Install on Android**

1. Download the APK  
2. Open it on the phone  
3. Allow “Install unknown apps” if asked  
4. Install → open **Column Prototype**

iPhone cannot install APKs — use the web demo instead.

---

## 5-minute walkthrough

1. **Start as new reader** → enter name → pick topics/places → **Build my feed**  
2. Confirm **cold** path → open a story (**Open article** / cover / title)  
3. **Save** / **Why?** / back to feed  
4. **Refresh feed** → headlines change  
5. **Debug** → change λ MMR → **Re-rank feed** → back to feed  
6. **Demos** → Giulia (warm path)  
7. Open 5 different articles as a new user → path becomes **warm**

More detail: [COMPANY_DEMO_GUIDE.md](./COMPANY_DEMO_GUIDE.md)

---

## What is “real” vs demo

| Included (real logic) | Demo stand-in |
|------------------------|---------------|
| Survey cold-slot order | Not live Column production traffic |
| v4 freshness / MMR / publisher caps | Warm scores ≠ trained SageMaker v3 weights |
| Offline explainable ranking | Fixed article catalog (not full CMS) |

---

## Tech

- Static HTML/CSS/JS (works offline after load)
- Capacitor Android shell for the APK
- No server required for ranking

---

## License / use

Internal demo for company review of the thesis recommender work. Not an official Column production app.

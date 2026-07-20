# Column Recommender Prototype

Interactive **news feed demo** for the Column thesis recommender.

Works offline in the browser. No backend. No Expo.

---

## Try it in the browser

1. Open this folder on your computer  
2. In a terminal:

```bash
python -m http.server 8790
```

3. Open: **http://127.0.0.1:8790/**

Or use the live site (if GitHub Pages is enabled):

**https://sam9875.github.io/Column-Demo-apk/**

---

## Install on Android

1. Download the APK:  
   **[release/Column_Prototype.apk](./release/Column_Prototype.apk)**  
   (or [direct download](https://github.com/Sam9875/Column-Demo-apk/raw/main/release/Column_Prototype.apk))
2. Open the file on an Android phone  
3. Allow **Install unknown apps** if asked  
4. Install → open **Column Prototype**

iPhone cannot install APKs — use the browser version instead.

---

## How to use (5 minutes)

1. Tap **Start as new reader**  
2. Type your name → pick topics / places → **Build my feed**  
3. You should see a **cold** feed (new-user path)  
4. Open a story with **Open article** (or tap the cover / title)  
5. Try **Save**, **Skip**, **Why?**  
6. Tap **Refresh feed** — headlines should change  
7. Tap **Debug** — change λ MMR or freshness → **Re-rank feed** → back to feed  
8. Tap **Demos** → open **Giulia** (warm-user path)  
9. As a new user, open **5 different** articles → path becomes **warm**

**New** / logo resets the session.

---

## What you’re looking at

| Feature | What it is |
|--------|------------|
| Cold path | New users (history &lt; 5) — survey-style slots: popular → theme → place → publisher → surprise |
| Warm path | Users with more history / demo users — preference scores + v4 re-rank |
| v4 re-rank | Freshness boost, MMR diversity, publisher/theme caps |
| Why? | Why that card was ranked for you |
| Debug | Inspect path, slots, final ranking; tweak re-rank knobs |

---

## Demo scope (please read)

- **Real:** cold-start rules, v4 re-rank logic, explainable feed, offline catalog  
- **Demo stand-in:** warm scores are not the trained SageMaker model weights  
- **Not production:** not live Column data / not the real Column app  

This is a thesis prototype for company review.

---

## Repo contents

```
index.html, app.js, data.js, engine.js, styles…
assets/          logo
release/         Column_Prototype.apk
```

# Column Recommender Prototype

Interactive **news feed demo** for the Column thesis recommender (cold rules + **real v3** warm scores + **v4** re-rank).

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

Hard-refresh (**Ctrl+F5**) if you still see an old version.

---

## Install on Android

1. Download the APK:  
   **[release/Column_Prototype.apk](./release/Column_Prototype.apk)**  
   (or [direct download](https://github.com/Sam9875/Column-Demo-apk/raw/main/release/Column_Prototype.apk))
2. Open the file on an Android phone  
3. Allow **Install unknown apps** if asked  
4. Install → open **Column Prototype**

iPhone cannot install APKs — use the browser version instead.

> **Note:** The browser package includes **real v3** precomputed scores (`v3_bundle.js`). Rebuild the APK from this folder if the Android build should match the latest browser demo.

---

## How to use (5 minutes)

1. On the home screen, check the green **v3 ranking status** card — it should say **Real v3 loaded**  
2. Tap **Open real v3 demo readers** (or **Browse demo warm readers** / **Demos**)  
3. Open a user with the green **v3 real** badge (Giulia / Marco / Sofia first)  
4. Top pill should show **`warm · v3 real`** · Debug shows `v3Mode: real`  
5. Also try **Start as new reader** → cold survey feed → open **5 different** articles → warm path  
6. **Refresh feed**, **Save**, **Skip**, **Why?**, **Debug** (MMR / freshness knobs)

**New** / logo resets the session.

---

## What you’re looking at

| Feature | What it is |
|--------|------------|
| Cold path | New users (history &lt; 5) — survey production slots: popular → theme → place → publisher → surprise |
| Warm **v3 real** | Trained **TwoTowerV3** scores (precomputed in `v3_bundle.js`) + v4 re-rank |
| Warm **v3 proxy** | Preference stand-in (older demo users / new-reader warm without the neural net) |
| v4 re-rank | Freshness boost, MMR diversity, publisher/theme caps |
| Why? / Debug | Explainability + pipeline knobs |

---

## Demo scope (please read)

- **Real v3 (this version):** warm demo users marked **v3 real** use scores from the trained thesis checkpoint (`column_v3_real_best.pt`, val AUC ≈ 0.67), exported offline into `v3_bundle.js`  
- **Real:** cold-start survey rule, v4 re-rank logic, explainable feed  
- **Still demo content:** article titles for v3-real cards are lightweight wrappers around production item ids (not full CMS copy)  
- **Not production:** not the live Column consumer app / not live S3 ranking  

This is a thesis prototype for company review.

---

## Repo contents

```
index.html, app.js, data.js, engine.js, styles…
v3_bundle.js     real TwoTowerV3 precomputed feeds
v3_client.js     loads bundle / optional live API
assets/          logo
release/         Column_Prototype.apk
```

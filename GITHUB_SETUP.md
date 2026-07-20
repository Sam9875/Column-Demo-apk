# Push this demo to GitHub (you only do this once)

`gh` is installed but **not logged in** on this machine. Run these steps in PowerShell.

## 1) Log in to GitHub

```powershell
gh auth login
```

Choose:

- GitHub.com  
- HTTPS  
- Login with browser (easiest)

## 2) Create repo + push

```powershell
cd "C:\Users\Asus F15\OneDrive\Desktop\Thesis\Notebooks\Column_Dataset\column-recommender-demo"

git init
git add .
git commit -m "Column recommender interactive prototype for company demo"

# create public repo and push (change visibility if you want private)
gh repo create column-recommender-demo --public --source=. --remote=origin --push
```

For a **private** repo (only people you invite):

```powershell
gh repo create column-recommender-demo --private --source=. --remote=origin --push
```

## 3) Enable free live website (GitHub Pages)

```powershell
gh api -X POST repos/:owner/:repo/pages -f build_type=workflow 2>$null
# Or in browser:
# Repo → Settings → Pages → Deploy from branch → main → / (root) → Save
```

In the browser:

1. Open the repo on GitHub  
2. **Settings → Pages**  
3. **Source:** Deploy from a branch  
4. **Branch:** `main` → folder `/ (root)` → **Save**  

After 1–2 minutes the live link is:

`https://YOUR_USERNAME.github.io/column-recommender-demo/`

## 4) Optional: APK as a Release (nice download button)

```powershell
gh release create v1.0.0 "./release/Column_Prototype.apk" --title "Column Prototype v1.0" --notes "Interactive recommender demo (APK + web)."
```

## 5) Message to send the company

```
Hi,

Here’s the Column recommender prototype:

• Live web demo: https://YOUR_USERNAME.github.io/column-recommender-demo/
• Android APK: https://github.com/YOUR_USERNAME/column-recommender-demo/releases
  (or the release/Column_Prototype.apk file in the repo)

5-minute guide is in the README / COMPANY_DEMO_GUIDE.md.

This is a thesis demo (offline catalog + ranking rules), not production Column.
Happy to walk through it live.
```

Replace `YOUR_USERNAME` with your GitHub username.

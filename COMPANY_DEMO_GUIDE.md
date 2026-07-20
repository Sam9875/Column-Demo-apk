# Column Prototype — Company Demo Guide

## What to share

| Deliverable | Path |
|-------------|------|
| **Android APK** | `D:\ColumnBuild\apk\Column_Prototype.apk` |
| **Web demo** | Run local server (below) or zip `phone_demo/` |
| **This guide** | `phone_demo/COMPANY_DEMO_GUIDE.md` |

Also copied: `Column_Dataset\Column_Prototype.apk`

---

## Run web demo

```powershell
cd "C:\Users\Asus F15\OneDrive\Desktop\Thesis\Notebooks\Column_Dataset\phone_demo"
python -m http.server 8790
```

Open: **http://127.0.0.1:8790/**  
Hard refresh if needed: **Ctrl+F5**

---

## Install APK on phone

1. Copy `Column_Prototype.apk` to the phone (USB / Drive / email)
2. Open the file → allow **Install unknown apps** if asked
3. Install → open **Column Prototype**

No Expo / no internet required for ranking (offline catalog).

---

## 5-minute company script

1. **Welcome** — Column branding, personal press review  
2. **Start as new reader** — type name, pick 2 topics + place, **Build my feed**  
3. Confirm name stays when picking topics; top bar shows the name  
4. **Cold path** pill; open a story via **Open article** (or cover/title)  
5. **Save**, **Why?**, back to feed  
6. **Refresh feed** — headlines change  
7. **Debug** — show path, cold slot log, change **λ MMR** to 0.3, **Re-rank**, back to feed  
8. **Demos** → Giulia (warm path)  
9. Open 5 different articles as a new user → path becomes **warm**

---

## What works (verified)

- Boot / no crash  
- Onboarding + **name persistence**  
- Cold feed + warm demo feeds  
- Open article (button, cover, title)  
- Multi-paragraph articles + covers  
- Save / Skip / Explain  
- Refresh feed (new mix)  
- Debug panel + re-rank knobs  
- Cold → warm after **5 different** open/save signals  
- Logo home / New session  

---

## Honest scope (say this once)

| Real | Demo |
|------|------|
| Survey cold-slot rules | Not live Column production data |
| v4 freshness / MMR / caps | Warm scores stand in for trained two-tower (v3) |
| Offline catalog (48 rich articles) | Not SageMaker / S3 live ranking |
| Full phone UI + explainability | Debug is for transparency, not ops tooling |

---

## Rebuild APK (local, D: drive, no EAS)

```powershell
$env:ANDROID_HOME = "D:\ColumnBuild\android-sdk"
$env:GRADLE_USER_HOME = "D:\ColumnBuild\gradle"
$env:JAVA_HOME = "C:\Program Files\Amazon Corretto\jdk21.0.11_10"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"

# after editing phone_demo/, copy to D:\ColumnBuild\column_apk\www then:
cd D:\ColumnBuild\column_apk
npx cap copy android
cd android
.\gradlew.bat assembleDebug
Copy-Item app\build\outputs\apk\debug\app-debug.apk D:\ColumnBuild\apk\Column_Prototype.apk -Force
```

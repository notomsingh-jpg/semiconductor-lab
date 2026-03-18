 # Virtual Semiconductor Physics Lab.
### TechKnow 2025–2026 | Dept. of Physics & Nanotechnology | SRM IST

---

## YOUR PROJECT FILES

```
semiconductor-lab/
├── app.py                 ← Python Flask server (all physics math lives here)
├── requirements.txt       ← Python packages to install
├── .env                   ← YOUR API KEY goes here (create this yourself)
├── templates/
│   └── index.html         ← HTML page structure
└── static/
    ├── css/
    │   └── style.css      ← All styling
    └── js/
        └── main.js        ← Charts + API calls + Claude AI
```

---

## STEP 1 — INSTALL PYTHON

1. Go to **python.org/downloads**
2. Download Python 3.11 or newer
3. During install, **tick the checkbox "Add Python to PATH"** (very important)
4. Click Install

To verify: open Command Prompt (Windows) or Terminal (Mac), type:
```
python --version
```
You should see something like `Python 3.11.5`

---

## STEP 2 — INSTALL VS CODE

1. Go to **code.visualstudio.com**
2. Download and install it like any normal app

---

## STEP 3 — OPEN THE PROJECT

1. Copy the entire `semiconductor-lab` folder to your Desktop
2. Open VS Code
3. Click **File → Open Folder** → select `semiconductor-lab`
4. You'll see all 5 files in the left panel

---

## STEP 4 — OPEN TERMINAL IN VS CODE

In VS Code, press **Ctrl + `** (backtick key, top-left of keyboard)
A terminal opens at the bottom. All the next commands go here.

---

## STEP 5 — INSTALL PYTHON PACKAGES

In the VS Code terminal, type exactly:
```
pip install -r requirements.txt
```
Wait for it to finish. This installs Flask, NumPy, and the Anthropic library.

---

## STEP 6 — ADD YOUR ANTHROPIC API KEY

The AI explanation panel needs your API key from Anthropic.

1. Go to **console.anthropic.com** → sign up for free
2. Click **API Keys** → **Create Key** → copy it

3. In VS Code, create a new file called `.env` in the `semiconductor-lab` folder
4. Paste this inside it (replace with your actual key):
```
ANTHROPIC_API_KEY=sk-ant-your-key-here
```
5. Save it.

Then in `app.py`, add these 2 lines at the very top (after the imports):
```python
from dotenv import load_dotenv
load_dotenv()
```
And add `python-dotenv` to requirements.txt, then run `pip install python-dotenv`

**OR** the simple way — just set it in your terminal before running:
```
# Windows:
set ANTHROPIC_API_KEY=sk-ant-your-key-here

# Mac/Linux:
export ANTHROPIC_API_KEY=sk-ant-your-key-here
```

---

## STEP 7 — RUN THE APP

In the VS Code terminal:
```
python app.py
```

You'll see:
```
============================================================
  Virtual Semiconductor Physics Lab
  SRM Institute of Science and Technology
============================================================
  Open your browser at:  http://127.0.0.1:5000
============================================================
```

Open your browser and go to: **http://127.0.0.1:5000**

Your lab is running! 🎉

---

## STEP 8 — HOST IT ONLINE (FREE)

### Option A: Railway (easiest, 5 minutes)

1. Create a free account at **railway.app**
2. Add one more file to your project called `Procfile` (no extension):
```
web: python app.py
```
3. And add this to the end of `app.py` (replace the last 2 lines):
```python
if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port)
```
4. Upload your folder to **github.com** (create a free account, new repository)
5. On Railway: **New Project → Deploy from GitHub** → select your repo
6. Add your `ANTHROPIC_API_KEY` in Railway's **Variables** tab
7. Railway gives you a live URL like `https://semiconductor-lab.up.railway.app`

### Option B: PythonAnywhere (also free)

1. Create account at **pythonanywhere.com**
2. Upload all your files
3. Set up a Web App with Flask
4. Your URL: `yourusername.pythonanywhere.com`

---

## WHAT TO SHOW JUDGES

| Experiment | Best demo move |
|---|---|
| **PN Junction** | Drag temperature from 300K → 580K. Watch the curve flatten as nᵢ explodes. Say: "At 580K, intrinsic carriers wash out the doping — the device loses rectification." |
| **Hall Effect** | Switch n-type to p-type. The slope of V_H vs B flips. Say: "This sign change is literally how semiconductor wafer fabs identify whether a wafer is n or p type." |
| **Kronig-Penney** | Drag P from 1 → 14. Watch forbidden gaps widen. Say: "This proves mathematically why silicon is a semiconductor and copper is a metal." |
| **Band Diagram** | Drag temperature to 10K. Say: "At 10K we're in freeze-out — even donor atoms can't ionize. At 580K we're intrinsic — the Fermi level collapses to midgap." |

---

## VIVA PREPARATION — Key Questions

**Q: Why does the I-V curve change with temperature?**
A: Because saturation current I₀ depends on intrinsic carrier concentration nᵢ, which grows exponentially with temperature via nᵢ = √(Nc·Nv)·exp(−Eg/2kT).

**Q: What does the Hall coefficient tell you?**
A: Its magnitude gives carrier concentration (n = 1/RH·q), and its sign tells you carrier type (positive = p-type holes, negative = n-type electrons).

**Q: What does P represent in Kronig-Penney?**
A: It's a dimensionless measure of the periodic potential barrier strength. High P means stronger crystal potential, wider band gaps.

**Q: Why does the Fermi level move with temperature?**
A: Because nᵢ increases with T. When nᵢ approaches the doping concentration, the semiconductor becomes near-intrinsic and Ef drifts to midgap.

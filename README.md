# 🏎️ PitWall AI – Formula 1 Race Analytics Dashboard
### Flask + FastF1 + Chart.js

A professional F1 telemetry dashboard with Python Flask backend and pure HTML/CSS/JS frontend.

---

## 📁 Project Structure

```
pitwall-ai/
├── app.py                    # Flask API backend
├── requirements.txt
├── README.md
├── cache/                    # FastF1 data cache (auto-created)
├── templates/
│   └── index.html            # Main dashboard HTML
└── static/
    ├── css/
    │   └── style.css         # Complete dashboard styles
    └── js/
        └── dashboard.js      # All chart + UI logic
```

---

## ⚡ Quick Start

### 1. Install dependencies
```bash
pip install -r requirements.txt
```

### 2. Run the server
```bash
python app.py
```

### 3. Open your browser
```
http://localhost:5000
```

---

## 🎛️ Features

| Feature | Details |
|---|---|
| **Race Selection** | Year, Grand Prix, Race/Qualifying |
| **Lap Time Chart** | Multi-driver comparison with smooth lines |
| **Delta Chart** | Lap-by-lap gap vs reference driver |
| **Position Timeline** | Race position changes per lap |
| **Tyre Strategy** | Horizontal stint chart with compound colors |
| **AI Commentary** | Template-driven race narrative with filters |
| **Demo Mode** | Instant fallback data if FastF1 unavailable |

---

## 🔌 API Endpoints

| Route | Description |
|---|---|
| `GET /` | Dashboard HTML |
| `GET /api/meta` | Years, GP list, colors |
| `GET /api/session?year=&gp=&type=` | Full session data |

---

## 🎨 Design System

| Element | Value |
|---|---|
| Background | `#0B0B0B` |
| Panels | `#141414` |
| Accent Red | `#E10600` |
| Font (headings) | Orbitron |
| Font (UI) | Barlow Condensed |
| Background FX | CSS racing stripes + grid + speed lines |

---

## 📦 Requirements

```
flask>=3.0.0
fastf1>=3.3.0
pandas>=2.0.0
numpy>=1.24.0
requests>=2.31.0
```

---

## ⚠️ Notes

- First FastF1 load takes 30–90s (downloads race data)
- Subsequent loads are instant (cached in `./cache/`)
- Falls back to demo data if FastF1 is offline or session not found
- Works fully offline with demo data

---

*PitWall AI is a fan project, not affiliated with Formula 1 or FIA.*
"# PITWALL-AI" 

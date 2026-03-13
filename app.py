"""
PitWall AI – Flask Backend
Formula 1 Race Analytics API
"""

import os
import json
import random
import warnings
import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")

from flask import Flask, render_template, jsonify, request

# ── FastF1 setup ──────────────────────────────────────────────────────────────
try:
    import fastf1
    CACHE_DIR = os.path.join(os.path.dirname(__file__), "cache")
    os.makedirs(CACHE_DIR, exist_ok=True)
    fastf1.Cache.enable_cache(CACHE_DIR)
    FF1_AVAILABLE = True
except Exception:
    FF1_AVAILABLE = False

app = Flask(__name__)

# ── Constants ─────────────────────────────────────────────────────────────────
GRAND_PRIX_LIST = [
    "Bahrain", "Saudi Arabia", "Australia", "Japan", "China",
    "Miami", "Emilia Romagna", "Monaco", "Canada", "Spain",
    "Austria", "Great Britain", "Hungary", "Belgium", "Netherlands",
    "Italy", "Azerbaijan", "Singapore", "United States", "Mexico",
    "São Paulo", "Las Vegas", "Qatar", "Abu Dhabi",
]

YEARS = list(range(2024, 2019, -1))

DRIVER_COLORS = {
    "VER": "#3671C6", "PER": "#3671C6",
    "HAM": "#27F4D2", "RUS": "#27F4D2",
    "LEC": "#E8002D", "SAI": "#E8002D",
    "NOR": "#FF8000", "PIA": "#FF8000",
    "ALO": "#358C75", "STR": "#358C75",
    "GAS": "#0093CC", "OCO": "#0093CC",
    "ALB": "#64C4FF", "SAR": "#64C4FF",
    "TSU": "#5E8FAA", "RIC": "#5E8FAA",
    "HUL": "#B6BABD", "MAG": "#B6BABD",
    "BOT": "#C92D4B", "ZHO": "#C92D4B",
}

TYRE_COLORS = {
    "SOFT": "#E8002D",
    "MEDIUM": "#FFF200",
    "HARD": "#FFFFFF",
    "INTERMEDIATE": "#39B54A",
    "WET": "#0067FF",
    "UNKNOWN": "#888888",
}

TEAM_MAP = {
    "VER": "Red Bull",   "PER": "Red Bull",
    "HAM": "Mercedes",   "RUS": "Mercedes",
    "LEC": "Ferrari",    "SAI": "Ferrari",
    "NOR": "McLaren",    "PIA": "McLaren",
    "ALO": "Aston Martin","STR": "Aston Martin",
    "GAS": "Alpine",     "OCO": "Alpine",
    "ALB": "Williams",   "SAR": "Williams",
    "TSU": "RB",         "RIC": "RB",
    "HUL": "Haas",       "MAG": "Haas",
    "BOT": "Sauber",     "ZHO": "Sauber",
}

DEMO_DRIVERS = ["VER", "HAM", "LEC", "NOR", "ALO", "RUS", "SAI", "PIA"]
DEMO_TOTAL_LAPS = 50


# ═════════════════════════════════════════════════════════════════════════════
#  DEMO DATA GENERATORS
# ═════════════════════════════════════════════════════════════════════════════

def _gen_lap_times():
    bases = {"VER": 91.5, "HAM": 91.8, "LEC": 91.9, "NOR": 92.0,
             "ALO": 92.2, "RUS": 92.1, "SAI": 92.3, "PIA": 92.4}
    np.random.seed(42)
    result = {}
    for driver, base in bases.items():
        times, deg = [], 0.0
        for lap in range(1, DEMO_TOTAL_LAPS + 1):
            t = round(base + deg + np.random.normal(0, 0.35), 3)
            t = max(base - 0.5, t)
            deg += 0.025
            times.append({"lap": lap, "time": t})
        result[driver] = times
    return result


def _gen_positions():
    np.random.seed(7)
    start = {"VER": 1, "LEC": 2, "NOR": 3, "HAM": 4,
             "ALO": 5, "SAI": 6, "RUS": 7, "PIA": 8}
    current = dict(start)
    result = {d: [] for d in DEMO_DRIVERS}
    swap_laps = {5, 12, 21, 30, 38, 44}
    for lap in range(1, DEMO_TOTAL_LAPS + 1):
        for drv in DEMO_DRIVERS:
            result[drv].append({"lap": lap, "pos": current[drv]})
        if lap in swap_laps:
            sorted_d = sorted(current, key=current.get)
            idx = np.random.randint(0, len(sorted_d) - 1)
            d1, d2 = sorted_d[idx], sorted_d[idx + 1]
            current[d1], current[d2] = current[d2], current[d1]
    return result


def _gen_stints():
    plans = {
        "VER": [("MEDIUM", 1, 20), ("HARD", 21, 50)],
        "HAM": [("SOFT", 1, 15), ("MEDIUM", 16, 35), ("HARD", 36, 50)],
        "LEC": [("MEDIUM", 1, 22), ("SOFT", 23, 50)],
        "NOR": [("HARD", 1, 28), ("MEDIUM", 29, 50)],
        "ALO": [("MEDIUM", 1, 18), ("HARD", 19, 40), ("SOFT", 41, 50)],
        "RUS": [("SOFT", 1, 12), ("HARD", 13, 50)],
        "SAI": [("MEDIUM", 1, 25), ("SOFT", 26, 50)],
        "PIA": [("HARD", 1, 30), ("SOFT", 31, 50)],
    }
    result = {}
    for driver, stints in plans.items():
        result[driver] = [
            {"compound": c, "start": s, "end": e, "laps": e - s + 1}
            for c, s, e in stints
        ]
    return result


# ═════════════════════════════════════════════════════════════════════════════
#  COMMENTARY ENGINE
# ═════════════════════════════════════════════════════════════════════════════

def generate_commentary(lap_data, pos_data, stint_data, drivers, race_name, total_laps):
    random.seed(99)
    events = []

    # Race start
    if pos_data:
        leader = min(drivers, key=lambda d: pos_data[d][0]["pos"] if pos_data.get(d) else 99)
        events.append({
            "lap": 0, "type": "start",
            "text": f"🚦 LIGHTS OUT AND AWAY WE GO! {leader} leads into Turn 1 as the {race_name} gets underway. The grid explodes off the line."
        })

    # Fastest lap
    best_time, best_driver, best_lap = 999, None, 0
    for drv in drivers:
        if drv not in lap_data:
            continue
        for entry in lap_data[drv]:
            if entry["time"] < best_time:
                best_time, best_driver, best_lap = entry["time"], drv, entry["lap"]
    if best_driver:
        team = TEAM_MAP.get(best_driver, "the team")
        events.append({
            "lap": best_lap, "type": "fastest_lap",
            "text": f"⚡ LAP {best_lap} | PURPLE SECTOR! {best_driver} sets the fastest lap of the race — {best_time:.3f}s. The {team} engineers erupt on the radio."
        })

    # Pit stops
    for drv in drivers:
        if drv not in stint_data:
            continue
        for stint in stint_data[drv][1:]:
            compound = stint["compound"].capitalize()
            pit_lap = stint["start"]
            pos_at = next((e["pos"] for e in pos_data.get(drv, []) if e["lap"] == pit_lap), "?")
            templates = [
                f"🔧 LAP {pit_lap} | {drv} ducks into the pit lane from P{pos_at}. New {compound} rubber goes on. The clock is running.",
                f"🛠️ LAP {pit_lap} | INTO THE PITS — {drv} calls it in. Switching to {compound} tyres. Strategy play from the wall.",
                f"⚙️ LAP {pit_lap} | {drv} pits for {compound} tyres. Clean stop. Back out P{pos_at}. The undercut game begins.",
            ]
            events.append({"lap": pit_lap, "type": "pit_stop", "text": random.choice(templates)})

    # Position changes
    for drv in drivers:
        if drv not in pos_data:
            continue
        laps = pos_data[drv]
        for i in range(1, len(laps)):
            prev_pos = laps[i - 1]["pos"]
            cur_pos = laps[i]["pos"]
            lap_n = laps[i]["lap"]
            if cur_pos < prev_pos - 1:
                victim = next((d for d in drivers if d != drv and
                               pos_data.get(d) and
                               any(e["lap"] == lap_n and e["pos"] == cur_pos + 1
                                   for e in pos_data[d])), "the car ahead")
                events.append({
                    "lap": lap_n, "type": "overtake",
                    "text": f"🚀 LAP {lap_n} | {drv} OVERTAKES {victim}! Moves to P{cur_pos}. That is a move of sheer racecraft under braking."
                })
            elif cur_pos > prev_pos + 1:
                events.append({
                    "lap": lap_n, "type": "position_loss",
                    "text": f"📉 LAP {lap_n} | {drv} drops to P{cur_pos}. The tyres are fading — the team will be watching closely."
                })

    # Mid-race update
    mid = total_laps // 2
    top3 = sorted(drivers, key=lambda d: next(
        (e["pos"] for e in pos_data.get(d, []) if e["lap"] == mid), 99))[:3]
    if len(top3) >= 3:
        events.append({
            "lap": mid, "type": "standings",
            "text": f"📊 HALFWAY STANDINGS | Lap {mid}/{total_laps} — P1: {top3[0]} | P2: {top3[1]} | P3: {top3[2]}. The gap at the front is closing."
        })

    # Incidents
    incident_laps = random.sample(range(8, total_laps - 8), 3)
    incident_texts = [
        f"🟡 LAP {{lap}} | YELLOW FLAG — debris on track. Drivers easing through the sector.",
        f"📻 LAP {{lap}} | {random.choice(drivers)} on the radio: 'The front tyres are gone. I'm managing.' Engineer: 'Understood, four more laps.'",
        f"🌡️ LAP {{lap}} | Tyre temperature warnings on the {random.choice(drivers)} car. Graining developing on the front-left.",
    ]
    for i, lap in enumerate(incident_laps):
        events.append({
            "lap": lap, "type": "incident",
            "text": incident_texts[i % len(incident_texts)].replace("{lap}", str(lap))
        })

    # Finish
    final_leader = sorted(drivers, key=lambda d: next(
        (e["pos"] for e in pos_data.get(d, []) if e["lap"] == total_laps), 99))[0]
    events.append({
        "lap": total_laps, "type": "finish",
        "text": f"🏁 CHEQUERED FLAG! {final_leader} takes the victory in {race_name}! An extraordinary drive from start to finish. The podium takes shape."
    })

    events.sort(key=lambda e: e["lap"])
    return events


# ═════════════════════════════════════════════════════════════════════════════
#  FASTF1 LOADER
# ═════════════════════════════════════════════════════════════════════════════

def load_real_session(year, gp, session_type):
    session = fastf1.get_session(year, gp, session_type)
    session.load(telemetry=False, weather=False, messages=False)

    laps_raw = session.laps
    laps_raw = laps_raw.dropna(subset=["LapTime", "LapNumber", "Driver"])
    laps_raw["LapTimeS"] = laps_raw["LapTime"].dt.total_seconds()
    laps_raw = laps_raw[(laps_raw["LapTimeS"] > 60) & (laps_raw["LapTimeS"] < 200)]
    laps_raw["LapNumber"] = laps_raw["LapNumber"].astype(int)

    drivers = sorted(laps_raw["Driver"].unique().tolist())
    total_laps = int(laps_raw["LapNumber"].max())

    # Lap times
    lap_data = {}
    for drv in drivers:
        d = laps_raw[laps_raw["Driver"] == drv].sort_values("LapNumber")
        lap_data[drv] = [{"lap": int(r["LapNumber"]), "time": round(r["LapTimeS"], 3)}
                         for _, r in d.iterrows()]

    # Positions
    pos_raw = laps_raw[["Driver", "LapNumber", "Position"]].dropna()
    pos_raw["Position"] = pos_raw["Position"].astype(int)
    pos_data = {}
    for drv in drivers:
        d = pos_raw[pos_raw["Driver"] == drv].sort_values("LapNumber")
        pos_data[drv] = [{"lap": int(r["LapNumber"]), "pos": int(r["Position"])}
                         for _, r in d.iterrows()]

    # Stints
    stint_raw = laps_raw[["Driver", "LapNumber", "Compound", "Stint"]].dropna()
    stint_data = {}
    for drv in drivers:
        d = stint_raw[stint_raw["Driver"] == drv].sort_values("LapNumber")
        stints = []
        for stint_num in sorted(d["Stint"].unique()):
            s = d[d["Stint"] == stint_num]
            compound = str(s["Compound"].iloc[0]).upper()
            stints.append({
                "compound": compound,
                "start": int(s["LapNumber"].min()),
                "end": int(s["LapNumber"].max()),
                "laps": int(s["LapNumber"].max()) - int(s["LapNumber"].min()) + 1,
            })
        stint_data[drv] = stints

    return drivers, total_laps, lap_data, pos_data, stint_data


# ═════════════════════════════════════════════════════════════════════════════
#  FLASK ROUTES
# ═════════════════════════════════════════════════════════════════════════════

@app.route("/")
def index():
    return render_template("index.html",
                           years=YEARS,
                           gp_list=GRAND_PRIX_LIST)


@app.route("/api/meta")
def api_meta():
    return jsonify({
        "years": YEARS,
        "gp_list": GRAND_PRIX_LIST,
        "driver_colors": DRIVER_COLORS,
        "tyre_colors": TYRE_COLORS,
    })


@app.route("/api/session")
def api_session():
    year = request.args.get("year", type=int, default=2024)
    gp = request.args.get("gp", default="Bahrain")
    session_type = request.args.get("type", default="R")
    use_demo = True
    error_msg = None

    if FF1_AVAILABLE:
        try:
            drivers, total_laps, lap_data, pos_data, stint_data = \
                load_real_session(year, gp, session_type)
            use_demo = False
            race_name = f"{year} {gp} Grand Prix"
        except Exception as e:
            error_msg = str(e)
            use_demo = True

    if use_demo:
        drivers = DEMO_DRIVERS
        total_laps = DEMO_TOTAL_LAPS
        lap_data = _gen_lap_times()
        pos_data = _gen_positions()
        stint_data = _gen_stints()
        race_name = f"{year} {gp} Grand Prix (Demo)"

    commentary = generate_commentary(
        lap_data, pos_data, stint_data, drivers, race_name, total_laps
    )

    # Best lap stats
    best_laps = {}
    for drv in drivers:
        if drv in lap_data and lap_data[drv]:
            best = min(lap_data[drv], key=lambda x: x["time"])
            avg = round(sum(e["time"] for e in lap_data[drv]) / len(lap_data[drv]), 3)
            best_laps[drv] = {"best": best["time"], "lap": best["lap"], "avg": avg}

    return jsonify({
        "race_name": race_name,
        "drivers": drivers,
        "total_laps": total_laps,
        "lap_data": lap_data,
        "pos_data": pos_data,
        "stint_data": stint_data,
        "commentary": commentary,
        "best_laps": best_laps,
        "driver_colors": DRIVER_COLORS,
        "tyre_colors": TYRE_COLORS,
        "is_demo": use_demo,
        "error": error_msg,
    })


if __name__ == "__main__":
    app.run(debug=True, port=5000)

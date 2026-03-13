/**
 * PitWall AI – dashboard.js
 * All chart rendering and UI logic
 */

"use strict";

// ── Global state ──────────────────────────────────────────────────────────────
const STATE = {
  data: null,
  activeDrivers: new Set(),
  charts: {},
};

// ── Color helpers ─────────────────────────────────────────────────────────────
const DRIVER_FALLBACK = "#AAAAAA";
const TYRE_TEXT = { SOFT: "#fff", MEDIUM: "#000", HARD: "#000", INTERMEDIATE: "#fff", WET: "#fff" };

function driverColor(abbr, data) {
  return (data?.driver_colors?.[abbr]) || DRIVER_FALLBACK;
}
function tyreColor(compound, data) {
  const c = (compound || "UNKNOWN").toUpperCase();
  return (data?.tyre_colors?.[c]) || "#888";
}

// Event type display config
const EVENT_CFG = {
  start:         { color: "#00D2BE", label: "START" },
  fastest_lap:   { color: "#E10600", label: "FAST LAP" },
  pit_stop:      { color: "#FF8C00", label: "PIT STOP" },
  overtake:      { color: "#00A651", label: "OVERTAKE" },
  position_loss: { color: "#CC2200", label: "POS LOSS" },
  standings:     { color: "#3671C6", label: "STANDINGS" },
  incident:      { color: "#FFD700", label: "INCIDENT" },
  finish:        { color: "#E10600", label: "FINISH" },
};

// ── Chart.js global defaults ──────────────────────────────────────────────────
Chart.defaults.color = "#AAAAAA";
Chart.defaults.font.family = "'Barlow Condensed', 'Rajdhani', sans-serif";
Chart.defaults.font.size = 11;

const GRID_COLOR = "rgba(255,255,255,0.07)";
const TICK_COLOR = "#555";

function baseScales(xLabel, yLabel, reverseY = false) {
  return {
    x: {
      title: { display: true, text: xLabel, color: "#555", font: { size: 10, letterSpacing: "2px" } },
      grid: { color: GRID_COLOR },
      ticks: { color: TICK_COLOR },
    },
    y: {
      title: { display: true, text: yLabel, color: "#555", font: { size: 10 } },
      grid: { color: GRID_COLOR },
      ticks: { color: TICK_COLOR },
      reverse: reverseY,
    },
  };
}

function baseLegend() {
  return {
    position: "top",
    labels: { boxWidth: 12, padding: 16, font: { size: 11 }, color: "#AAAAAA" },
  };
}

function baseTooltip(cb) {
  return {
    backgroundColor: "#1A1A1A",
    borderColor: "#E10600",
    borderWidth: 1,
    titleFont: { family: "'Orbitron', monospace", size: 11 },
    bodyFont: { family: "'Barlow Condensed', sans-serif", size: 12 },
    callbacks: cb || {},
  };
}

function destroyChart(id) {
  if (STATE.charts[id]) { STATE.charts[id].destroy(); delete STATE.charts[id]; }
}

// ── Lap Time Chart ────────────────────────────────────────────────────────────
function renderLapTimes() {
  const data = STATE.data;
  if (!data) return;
  destroyChart("laptimes");

  const drivers = [...STATE.activeDrivers];
  const allLaps = Array.from({ length: data.total_laps }, (_, i) => i + 1);

  const datasets = drivers.map(drv => {
    const color = driverColor(drv, data);
    const lapsMap = {};
    (data.lap_data[drv] || []).forEach(e => { lapsMap[e.lap] = e.time; });
    return {
      label: drv,
      data: allLaps.map(l => lapsMap[l] ?? null),
      borderColor: color,
      backgroundColor: color + "22",
      borderWidth: 2,
      pointRadius: 2.5,
      pointHoverRadius: 5,
      tension: 0.2,
      spanGaps: false,
    };
  });

  const ctx = document.getElementById("chart-laptimes").getContext("2d");
  STATE.charts.laptimes = new Chart(ctx, {
    type: "line",
    data: { labels: allLaps, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: baseScales("LAP", "LAP TIME (s)"),
      plugins: {
        legend: baseLegend(),
        tooltip: baseTooltip({
          title: items => `LAP ${items[0].label}`,
          label: item => ` ${item.dataset.label}: ${item.raw?.toFixed(3)}s`,
        }),
      },
      animation: { duration: 600 },
    },
  });
}

// ── Delta Chart ───────────────────────────────────────────────────────────────
function renderDelta(refDriver) {
  const data = STATE.data;
  if (!data || !refDriver) return;
  destroyChart("delta");

  const drivers = [...STATE.activeDrivers].filter(d => d !== refDriver);
  const refMap = {};
  (data.lap_data[refDriver] || []).forEach(e => { refMap[e.lap] = e.time; });
  const allLaps = Array.from({ length: data.total_laps }, (_, i) => i + 1);

  const datasets = drivers.map(drv => {
    const color = driverColor(drv, data);
    const lapsMap = {};
    (data.lap_data[drv] || []).forEach(e => { lapsMap[e.lap] = e.time; });
    return {
      label: `${drv} vs ${refDriver}`,
      data: allLaps.map(l => {
        if (lapsMap[l] == null || refMap[l] == null) return null;
        return +(lapsMap[l] - refMap[l]).toFixed(3);
      }),
      borderColor: color,
      backgroundColor: color + "33",
      borderWidth: 2,
      pointRadius: 2,
      tension: 0.2,
      spanGaps: false,
      fill: false,
    };
  });

  const ctx = document.getElementById("chart-delta").getContext("2d");
  STATE.charts.delta = new Chart(ctx, {
    type: "line",
    data: { labels: allLaps, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        ...baseScales("LAP", `DELTA vs ${refDriver} (s)`),
        y: {
          ...baseScales("", "").y,
          grid: {
            color: ctx2 => ctx2.tick.value === 0 ? "rgba(255,255,255,0.2)" : GRID_COLOR,
          },
        },
      },
      plugins: {
        legend: baseLegend(),
        tooltip: baseTooltip({
          title: items => `LAP ${items[0].label}`,
          label: item => ` ${item.dataset.label}: ${item.raw != null ? (item.raw > 0 ? "+" : "") + item.raw.toFixed(3) + "s" : "—"}`,
        }),
      },
      animation: { duration: 600 },
    },
  });
}

// ── Position Chart ────────────────────────────────────────────────────────────
function renderPositions() {
  const data = STATE.data;
  if (!data) return;
  destroyChart("positions");

  const drivers = [...STATE.activeDrivers];
  const allLaps = Array.from({ length: data.total_laps }, (_, i) => i + 1);
  const maxPos = data.drivers.length || 20;

  const datasets = drivers.map(drv => {
    const color = driverColor(drv, data);
    const posMap = {};
    (data.pos_data[drv] || []).forEach(e => { posMap[e.lap] = e.pos; });
    return {
      label: drv,
      data: allLaps.map(l => posMap[l] ?? null),
      borderColor: color,
      backgroundColor: "transparent",
      borderWidth: 2.5,
      pointRadius: 1.5,
      pointHoverRadius: 5,
      tension: 0.1,
      spanGaps: true,
    };
  });

  const ctx = document.getElementById("chart-positions").getContext("2d");
  STATE.charts.positions = new Chart(ctx, {
    type: "line",
    data: { labels: allLaps, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { ...baseScales("LAP", "").x },
        y: {
          reverse: true,
          min: 1, max: maxPos,
          title: { display: true, text: "POSITION", color: "#555", font: { size: 10 } },
          grid: { color: GRID_COLOR },
          ticks: {
            color: TICK_COLOR,
            stepSize: 1,
            callback: v => `P${v}`,
          },
        },
      },
      plugins: {
        legend: baseLegend(),
        tooltip: baseTooltip({
          title: items => `LAP ${items[0].label}`,
          label: item => ` ${item.dataset.label}: P${item.raw}`,
        }),
      },
      animation: { duration: 600 },
    },
  });
}

// ── Tyre Strategy Chart ───────────────────────────────────────────────────────
function renderTyres() {
  const data = STATE.data;
  if (!data) return;
  destroyChart("tyres");

  const drivers = [...STATE.activeDrivers].filter(d => data.stint_data[d]);
  if (!drivers.length) return;

  // Build compound datasets (one dataset per compound type so legend works)
  const compoundsSeen = new Set();
  drivers.forEach(drv => (data.stint_data[drv] || []).forEach(s => compoundsSeen.add(s.compound)));

  // We'll use a bar chart in horizontal mode with stacked bars
  // Each driver is a category; each stint is a floating bar [start, end]
  const allCompounds = [...compoundsSeen];

  // Build per-compound dataset
  const datasetMap = {};
  allCompounds.forEach(c => {
    datasetMap[c] = {
      label: c,
      data: Array(drivers.length).fill(null),
      backgroundColor: [],
      borderColor: [],
      borderWidth: 1,
      borderSkipped: false,
      barPercentage: 0.65,
      categoryPercentage: 1.0,
    };
  });

  // Actually we need floating bars per stint, not per compound aggregate.
  // Use individual datasets per stint (but group by compound in legend).
  const datasets = [];
  const compoundLegendAdded = new Set();

  drivers.forEach((drv, drvIdx) => {
    const stints = data.stint_data[drv] || [];
    stints.forEach(stint => {
      const c = (stint.compound || "UNKNOWN").toUpperCase();
      const color = tyreColor(c, data);
      const txtColor = TYRE_TEXT[c] || "#fff";
      datasets.push({
        label: compoundLegendAdded.has(c) ? null : c,
        data: drivers.map((_, i) => i === drvIdx ? [stint.start - 0.4, stint.end + 0.4] : null),
        backgroundColor: color,
        borderColor: "#0B0B0B",
        borderWidth: 1.5,
        borderSkipped: false,
        barPercentage: 0.7,
        categoryPercentage: 1.0,
        _compound: c,
        _color: color,
      });
      if (!compoundLegendAdded.has(c)) compoundLegendAdded.add(c);
    });
  });

  const ctx = document.getElementById("chart-tyres").getContext("2d");
  STATE.charts.tyres = new Chart(ctx, {
    type: "bar",
    data: { labels: drivers, datasets },
    options: {
      indexAxis: "y",
      responsive: true, maintainAspectRatio: false,
      scales: {
        x: {
          min: 0, max: data.total_laps + 2,
          title: { display: true, text: "LAP", color: "#555", font: { size: 10 } },
          grid: { color: GRID_COLOR },
          ticks: { color: TICK_COLOR, stepSize: 5 },
          stacked: false,
        },
        y: {
          grid: { display: false },
          ticks: { color: "#CCC", font: { size: 12, weight: "bold" } },
          stacked: false,
        },
      },
      plugins: {
        legend: {
          position: "top",
          labels: {
            filter: item => item.text !== null && item.text !== "null",
            boxWidth: 14, padding: 14,
            color: "#AAAAAA", font: { size: 11 },
            generateLabels: chart => {
              const seen = new Set();
              return chart.data.datasets
                .filter(ds => ds.label && !seen.has(ds.label) && seen.add(ds.label))
                .map(ds => ({
                  text: ds.label,
                  fillStyle: ds.backgroundColor,
                  strokeStyle: ds.backgroundColor,
                  lineWidth: 0,
                }));
            },
          },
        },
        tooltip: {
          backgroundColor: "#1A1A1A",
          borderColor: "#E10600", borderWidth: 1,
          callbacks: {
            title: items => drivers[items[0].dataIndex] || "",
            label: item => {
              const v = item.raw;
              if (!v) return "";
              const ds = item.dataset;
              return ` ${ds._compound || ""}: Laps ${Math.round(v[0]+0.4)}–${Math.round(v[1]-0.4)}`;
            },
          },
        },
      },
      animation: { duration: 600 },
    },
  });
}

// ── Commentary ─────────────────────────────────────────────────────────────────
let _activeFilters = new Set(Object.keys(EVENT_CFG));

function renderCommentary() {
  const feed = document.getElementById("commentary-feed");
  const data = STATE.data;
  if (!data || !data.commentary?.length) return;

  // Build filter chips once
  const filterGroup = document.getElementById("commentary-filters");
  if (!filterGroup.hasChildNodes()) {
    Object.entries(EVENT_CFG).forEach(([type, cfg]) => {
      const btn = document.createElement("button");
      btn.className = "filter-chip active";
      btn.dataset.type = type;
      btn.textContent = cfg.label;
      btn.addEventListener("click", () => {
        btn.classList.toggle("active");
        if (_activeFilters.has(type)) _activeFilters.delete(type);
        else _activeFilters.add(type);
        renderCommentaryCards();
      });
      filterGroup.appendChild(btn);
    });
  }

  renderCommentaryCards();
}

function renderCommentaryCards() {
  const feed = document.getElementById("commentary-feed");
  const data = STATE.data;
  if (!data?.commentary) return;

  feed.innerHTML = "";
  const filtered = data.commentary.filter(e => _activeFilters.has(e.type));

  if (!filtered.length) {
    feed.innerHTML = `<div class="empty-state"><div class="es-icon">📻</div><div class="es-sub">No events match the active filters</div></div>`;
    return;
  }

  filtered.forEach((event, i) => {
    const cfg = EVENT_CFG[event.type] || { color: "#E10600", label: "EVENT" };
    const card = document.createElement("div");
    card.className = "commentary-card";
    card.style.setProperty("--event-color", cfg.color);
    card.style.animationDelay = `${i * 30}ms`;

    const lapText = event.lap === 0 ? "START" : `LAP ${event.lap}`;
    const text = event.text.replace(
      /\b(VER|HAM|LEC|NOR|ALO|RUS|SAI|PIA|PER|STR|GAS|OCO|ALB|TSU|HUL|MAG|BOT|ZHO)\b/g,
      "<strong>$1</strong>"
    );

    card.innerHTML = `
      <div class="cc-lap" style="background:${cfg.color}">${lapText}</div>
      <div class="cc-text">${text}</div>
      <div class="cc-type">${cfg.label}</div>
    `;
    feed.appendChild(card);
  });
}

// ── Driver chips ──────────────────────────────────────────────────────────────
function buildDriverChips() {
  const data = STATE.data;
  const wrap = document.getElementById("driver-chips");
  wrap.innerHTML = "";

  data.drivers.forEach(drv => {
    const color = driverColor(drv, data);
    const chip = document.createElement("div");
    chip.className = "driver-chip";
    chip.dataset.drv = drv;
    chip.textContent = drv;
    chip.style.backgroundColor = color + "33";
    chip.style.borderColor = color;
    chip.style.color = color;

    chip.addEventListener("click", () => {
      if (STATE.activeDrivers.has(drv)) {
        STATE.activeDrivers.delete(drv);
        chip.classList.add("inactive");
      } else {
        STATE.activeDrivers.add(drv);
        chip.classList.remove("inactive");
      }
      updateAllCharts();
    });
    wrap.appendChild(chip);
  });
}

function setAllDrivers(active) {
  const chips = document.querySelectorAll(".driver-chip");
  STATE.activeDrivers.clear();
  if (active) STATE.data.drivers.forEach(d => STATE.activeDrivers.add(d));
  chips.forEach(chip => {
    if (active) chip.classList.remove("inactive");
    else chip.classList.add("inactive");
  });
  updateAllCharts();
}

// ── Best laps table ───────────────────────────────────────────────────────────
function buildBestLapTable() {
  const data = STATE.data;
  const table = document.getElementById("best-lap-table");
  table.innerHTML = "";

  const sorted = Object.entries(data.best_laps || {})
    .sort((a, b) => a[1].best - b[1].best);

  const fastestTime = sorted[0]?.[1]?.best;

  sorted.forEach(([drv, info]) => {
    const color = driverColor(drv, data);
    const isFastest = info.best === fastestTime;
    const tr = document.createElement("tr");
    if (isFastest) tr.classList.add("fl-row");
    tr.innerHTML = `
      <td class="td-drv" style="color:${color}">${drv}</td>
      <td class="td-time">${info.best?.toFixed(3)}s</td>
      <td style="color:#555;font-size:10px">L${info.lap}</td>
    `;
    table.appendChild(tr);
  });
}

// ── Delta ref selector ─────────────────────────────────────────────────────────
function buildDeltaRef() {
  const sel = document.getElementById("delta-ref");
  const current = sel.value;
  sel.innerHTML = "";
  STATE.data.drivers.forEach(d => {
    const opt = document.createElement("option");
    opt.value = d; opt.textContent = d;
    if (d === current) opt.selected = true;
    sel.appendChild(opt);
  });
}

// ── Update nav bar ────────────────────────────────────────────────────────────
function updateNavBar() {
  const data = STATE.data;
  document.getElementById("badge-race-name").textContent = data.race_name;
  document.getElementById("nav-laps-val").textContent = data.total_laps;

  const bl = data.best_laps;
  const fastest = bl ? Object.values(bl).reduce(
    (best, v) => v.best < best.best ? v : best, { best: 999 }
  ) : null;
  if (fastest && fastest.best < 999) {
    document.getElementById("nav-fl-val").textContent = fastest.best.toFixed(3) + "s";
  }

  const demoBadge = document.getElementById("demo-badge");
  demoBadge.style.display = data.is_demo ? "inline-block" : "none";
}

// ── Update all charts ─────────────────────────────────────────────────────────
function updateAllCharts() {
  renderLapTimes();
  renderPositions();
  renderTyres();
  const currentTab = document.querySelector("[data-chart].active")?.dataset.chart;
  if (currentTab === "delta") renderDelta(document.getElementById("delta-ref").value);
}

// ── Loading overlay ───────────────────────────────────────────────────────────
function showLoading(msg) {
  document.getElementById("loading-overlay").style.display = "flex";
  document.getElementById("loading-sub").textContent = msg || "Loading...";
}
function hideLoading() {
  document.getElementById("loading-overlay").style.display = "none";
}

// ── Session loader ────────────────────────────────────────────────────────────
async function loadSession() {
  const year = document.getElementById("sel-year").value;
  const gp = document.getElementById("sel-gp").value;
  const sessionType = document.querySelector("input[name='session']:checked")?.value || "R";

  showLoading(`Loading ${year} ${gp} data...`);

  try {
    const resp = await fetch(`/api/session?year=${year}&gp=${encodeURIComponent(gp)}&type=${sessionType}`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();

    STATE.data = data;
    STATE.activeDrivers = new Set(data.drivers.slice(0, 8));
    _activeFilters = new Set(Object.keys(EVENT_CFG));

    // Rebuild filter chips
    document.getElementById("commentary-filters").innerHTML = "";

    updateNavBar();
    buildDriverChips();
    buildBestLapTable();
    buildDeltaRef();

    document.getElementById("driver-section").style.display = "block";
    document.getElementById("bestlap-section").style.display = "block";

    updateAllCharts();
    renderCommentary();

    if (data.error) {
      console.warn("FastF1 fallback:", data.error);
    }
  } catch (err) {
    console.error("Load failed:", err);
    alert(`Failed to load session data: ${err.message}`);
  } finally {
    hideLoading();
  }
}

// ── Tab switching ─────────────────────────────────────────────────────────────
function initTabs() {
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const chart = btn.dataset.chart;
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");

      document.getElementById("chart-laptimes-wrap").style.display =
        chart === "laptimes" ? "block" : "none";
      document.getElementById("chart-delta-wrap").style.display =
        chart === "delta" ? "block" : "none";

      if (chart === "delta") renderDelta(document.getElementById("delta-ref").value);
    });
  });
}

// ── Radio buttons ─────────────────────────────────────────────────────────────
function initRadios() {
  document.querySelectorAll("input[name='session']").forEach(radio => {
    radio.addEventListener("change", () => {
      document.querySelectorAll(".radio-btn").forEach(rb => rb.classList.remove("active"));
      radio.closest(".radio-btn").classList.add("active");
    });
  });
}

// ── Commentary regen ──────────────────────────────────────────────────────────
function initRegen() {
  document.getElementById("btn-regen").addEventListener("click", () => {
    if (!STATE.data) return;
    document.getElementById("commentary-filters").innerHTML = "";
    _activeFilters = new Set(Object.keys(EVENT_CFG));
    renderCommentary();
  });
}

// ── Delta ref change ──────────────────────────────────────────────────────────
function initDeltaRef() {
  document.getElementById("delta-ref").addEventListener("change", e => {
    renderDelta(e.target.value);
  });
}

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  initTabs();
  initRadios();
  initRegen();
  initDeltaRef();

  document.getElementById("load-btn").addEventListener("click", loadSession);

  document.getElementById("btn-all").addEventListener("click", () => setAllDrivers(true));
  document.getElementById("btn-none").addEventListener("click", () => setAllDrivers(false));

  // Auto-load demo on first visit
  loadSession();
});

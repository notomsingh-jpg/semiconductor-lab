// =============================================================================
//  main.js  —  Virtual Semiconductor Physics Lab
//  Frontend: calls Flask API, renders Plotly charts, triggers Claude AI
// =============================================================================


// =============================================================================
//  APPLICATION STATE
//  Single object that holds every slider/control value
// =============================================================================

const STATE = {
  material:    "Si",
  temperature: 300,
  experiment:  "pn",

  // PN junction
  na_exp: 16,
  nd_exp: 16,

  // Hall effect
  hn_exp:       16,
  hb:           1.0,
  hi_mA:        10,
  carrier_type: "n",

  // Kronig-Penney
  kp_P: 3.0,

  // Band diagram
  bn_exp:      16,
  doping_type: "n",
};


// =============================================================================
//  BASE PLOTLY LAYOUT
//  Shared dark-theme settings applied to every chart
// =============================================================================

const BASE_LAYOUT = {
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor:  "rgba(15,26,46,0.95)",
  font:   { color: "#5a7a9f", family: "DM Sans, sans-serif", size: 11 },
  xaxis: {
    gridcolor:     "#1a2d47",
    zerolinecolor: "#243858",
    linecolor:     "#1a2d47",
    titlefont:     { size: 12, color: "#7d9bbf" },
  },
  yaxis: {
    gridcolor:     "#1a2d47",
    zerolinecolor: "#243858",
    linecolor:     "#1a2d47",
    titlefont:     { size: 12, color: "#7d9bbf" },
  },
  margin:     { l: 65, r: 28, t: 46, b: 56 },
  autosize:   true,
  showlegend: true,
  legend: {
    bgcolor:      "rgba(10,16,32,0.92)",
    bordercolor:  "#1e3050",
    borderwidth:  1,
    x: 0.01, y: 0.99,
    font: { size: 10.5 },
  },
};

const PLOTLY_CONFIG = {
  responsive:     true,
  displayModeBar: false,
};


// =============================================================================
//  API HELPERS
// =============================================================================

// Debounce timer: waits 120ms after last slider move before calling API
let debounceTimer = null;
let explainTimer  = null;

/**
 * Generic POST to Flask API.
 * Returns parsed JSON or null on error.
 */
async function apiPost(endpoint, body) {
  try {
    const resp = await fetch(endpoint, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } catch (err) {
    console.error(`API error [${endpoint}]:`, err);
    return null;
  }
}


// =============================================================================
//  TEMPERATURE BADGE LOGIC
// =============================================================================

function updateTempBadge(T) {
  const badge = document.getElementById("temp-badge");
  let label, color;

  if      (T < 80)  { label = "❄ FREEZE-OUT";     color = "#00d4ff"; }
  else if (T < 200) { label = "🌡 COLD";           color = "#3b82f6"; }
  else if (T < 380) { label = "✅ ROOM TEMP";      color = "#00e5a0"; }
  else if (T < 500) { label = "🔥 ELEVATED";      color = "#ffb700"; }
  else              { label = "⚠ NEAR-INTRINSIC"; color = "#ff4757"; }

  badge.textContent         = label;
  badge.style.background    = color + "18";
  badge.style.color         = color;
  badge.style.borderColor   = color + "55";
}


// =============================================================================
//  AI EXPLANATION — calls Flask /api/explain which calls Claude
// =============================================================================

function setAIStatus(state, text) {
  const el = document.getElementById("ai-status");
  el.className  = "ai-status " + state;
  el.textContent = text;
}

/**
 * Sends current experiment state to Flask /api/explain,
 * which proxies to Claude for a dynamic physics explanation.
 * Uses a 600ms debounce so we don't spam Claude on every slider tick.
 */
function triggerAIExplain(experimentName, params, chips) {
  // Show chips immediately (these come from Python, not Claude)
  renderChips(chips);

  // Debounce the Claude call
  clearTimeout(explainTimer);
  setAIStatus("thinking", "⟳ Claude is thinking...");
  document.getElementById("explain-body").classList.add("loading");
  document.getElementById("explain-title").textContent = experimentName;

  explainTimer = setTimeout(async () => {
    const data = await apiPost("/api/explain", {
      experiment: experimentName,
      params:     params,
    });

    document.getElementById("explain-body").classList.remove("loading");

    if (data && !data.error) {
      document.getElementById("explain-body").innerHTML = data.explanation;
      setAIStatus("done", "✓ Claude");
    } else if (data) {
      document.getElementById("explain-body").innerHTML = data.explanation;
      setAIStatus("error", "✗ Error");
    } else {
      document.getElementById("explain-body").innerHTML =
        "Could not reach the server. Is <strong>app.py</strong> running?";
      setAIStatus("error", "✗ Offline");
    }
  }, 650);
}

function renderChips(chips) {
  document.getElementById("kv-row").innerHTML =
    chips.map(c => `<span class="kv">${c}</span>`).join("");
}


// =============================================================================
//  EXPERIMENT 1: PN JUNCTION I-V
// =============================================================================

async function renderPN() {
  const data = await apiPost("/api/pn", {
    material:    STATE.material,
    temperature: STATE.temperature,
    na_exp:      STATE.na_exp,
    nd_exp:      STATE.nd_exp,
  });
  if (!data) return;

  const traces = [
    // Zero-current reference line
    {
      x: [-1.5, 1.5], y: [0, 0],
      mode: "lines",
      line: { color: "#243858", dash: "dot", width: 1 },
      showlegend: false,
      hoverinfo: "skip",
    },
    // I-V curve
    {
      x: data.voltages,
      y: data.currents,
      mode: "lines",
      name: `${data.material_sym} @ ${STATE.temperature}K`,
      line: { color: data.material_color, width: 2.8 },
      hovertemplate: "<b>V = %{x:.3f} V</b><extra></extra>",
    },
  ];

  const layout = {
    ...BASE_LAYOUT,
    title: {
      text: `PN Junction I-V Characteristics — ${data.material_name}`,
      font: { color: "#dde6f5", size: 13 },
    },
    xaxis: { ...BASE_LAYOUT.xaxis, title: "Applied Voltage (V)", range: [-1.5, 1.5] },
    yaxis: { ...BASE_LAYOUT.yaxis, title: "Current (normalized)" },
  };

  Plotly.react("plot", traces, layout, PLOTLY_CONFIG);

  triggerAIExplain(
    `PN Junction I-V: ${data.material_name} at ${STATE.temperature}K`,
    {
      "Material":         data.material_name,
      "Temperature":      `${STATE.temperature} K`,
      "NA (acceptor)":    `10^${STATE.na_exp.toFixed(2)} cm⁻³`,
      "ND (donor)":       `10^${STATE.nd_exp.toFixed(2)} cm⁻³`,
      "Built-in voltage": `${data.Vbi} V`,
      "Depletion width":  `${data.W_um} μm`,
      "Saturation I0":    data.I0,
      "Band gap Eg":      `${data.Eg} eV`,
      "Thermal voltage":  `${data.Vt_mV} mV`,
      "Intrinsic ni":     data.ni,
    },
    [
      `Vbi = ${data.Vbi} V`,
      `W = ${data.W_um} μm`,
      `I₀ = ${data.I0}`,
      `nᵢ = ${data.ni} cm⁻³`,
      `Eg = ${data.Eg} eV`,
      `Vt = ${data.Vt_mV} mV`,
    ]
  );
}


// =============================================================================
//  EXPERIMENT 2: HALL EFFECT
// =============================================================================

async function renderHall() {
  const data = await apiPost("/api/hall", {
    material:     STATE.material,
    temperature:  STATE.temperature,
    n_exp:        STATE.hn_exp,
    B:            STATE.hb,
    I_mA:         STATE.hi_mA,
    carrier_type: STATE.carrier_type,
  });
  if (!data) return;

  const traces = [
    {
      x: [-5, 5], y: [0, 0],
      mode: "lines",
      line: { color: "#243858", dash: "dot", width: 1 },
      showlegend: false,
      hoverinfo: "skip",
    },
    {
      x: data.B_arr,
      y: data.VH_arr,
      mode: "lines",
      name: `${data.carrier_type}-type ${data.material_sym}`,
      line: { color: data.color, width: 2.8 },
    },
    // Highlight the selected B point
    {
      x: [data.B_selected],
      y: [data.VH],
      mode: "markers",
      name: `B = ${data.B_selected.toFixed(1)} T`,
      marker: {
        color: "#ffb700",
        size:  14,
        symbol: "circle",
        line: { color: "#ffffff", width: 2 },
      },
      hovertemplate: `<b>VH = ${data.VH.toExponential(3)} V</b><extra></extra>`,
    },
  ];

  const layout = {
    ...BASE_LAYOUT,
    title: {
      text: `Hall Effect — ${data.carrier_type}-type ${data.material_name} at ${STATE.temperature}K`,
      font: { color: "#dde6f5", size: 13 },
    },
    xaxis: { ...BASE_LAYOUT.xaxis, title: "Magnetic Field B (T)", range: [-5, 5] },
    yaxis: { ...BASE_LAYOUT.yaxis, title: "Hall Voltage V_H (V)" },
  };

  Plotly.react("plot", traces, layout, PLOTLY_CONFIG);

  triggerAIExplain(
    `Hall Effect: ${data.carrier_type}-type ${data.material_name}`,
    {
      "Material":         data.material_name,
      "Carrier type":     data.carrier_type === "n" ? "n-type (electrons)" : "p-type (holes)",
      "Temperature":      `${STATE.temperature} K`,
      "Concentration n":  `10^${STATE.hn_exp.toFixed(2)} cm⁻³`,
      "Magnetic field B": `${STATE.hb.toFixed(1)} T`,
      "Current I":        `${STATE.hi_mA} mA`,
      "Hall voltage VH":  `${data.VH.toExponential(3)} V`,
      "Hall coefficient": `${data.RH_sign}${data.RH} m³/C`,
      "Hall angle":       `${data.angle}°`,
      "Mobility μ":       `${data.mu_cm2} cm²/V·s`,
      "Resistivity ρ":    `${data.rho} Ω·m`,
    },
    [
      `VH = ${data.VH.toExponential(3)} V`,
      `RH = ${data.RH_sign}${data.RH} m³/C`,
      `μ = ${data.mu_cm2} cm²/V·s`,
      `θH = ${data.angle}°`,
      `ρ = ${data.rho} Ω·m`,
    ]
  );
}


// =============================================================================
//  EXPERIMENT 3: KRONIG-PENNEY MODEL
// =============================================================================

async function renderKP() {
  const data = await apiPost("/api/kp", {
    material:    STATE.material,
    temperature: STATE.temperature,
    P:           STATE.kp_P,
  });
  if (!data) return;

  const traces = [
    {
      x: data.aa,
      y: data.f,
      mode: "lines",
      name: `f(αa), P = ${data.P}`,
      line: { color: data.material_color, width: 2.5 },
    },
    {
      x: [0, 4], y: [1, 1],
      mode: "lines",
      name: "Upper limit +1",
      line: { color: "#ff4757", dash: "dash", width: 1.5 },
    },
    {
      x: [0, 4], y: [-1, -1],
      mode: "lines",
      name: "Lower limit −1",
      line: { color: "#ff4757", dash: "dash", width: 1.5 },
    },
  ];

  const layout = {
    ...BASE_LAYOUT,
    title: {
      text: `Kronig-Penney Model (P = ${data.P}) — Allowed bands where |f(αa)| ≤ 1`,
      font: { color: "#dde6f5", size: 13 },
    },
    xaxis: { ...BASE_LAYOUT.xaxis, title: "αa / π  (reduced wavevector)", range: [0, 4] },
    yaxis: { ...BASE_LAYOUT.yaxis, title: "f(αa) = P·sin(αa)/αa + cos(αa)", range: [-3.2, 3.2] },
    shapes: [{
      type: "rect",
      x0: 0, x1: 4, y0: -1, y1: 1,
      fillcolor: "rgba(0,212,255,0.06)",
      line: { width: 0 },
      layer: "below",
    }],
    annotations: [{
      x: 3.8, y: 0,
      text: "ALLOWED",
      showarrow: false,
      font: { color: "rgba(0,212,255,0.45)", size: 11, family: "Space Mono" },
    }],
  };

  Plotly.react("plot", traces, layout, PLOTLY_CONFIG);

  triggerAIExplain(
    `Kronig-Penney Model: Band Structure of ${data.material_name}`,
    {
      "Material":       data.material_name,
      "Temperature":    `${STATE.temperature} K`,
      "Barrier P":      data.P,
      "Band gap Eg":    `${data.Eg} eV`,
      "Model":          "Regions where |f(αa)| > 1 are forbidden band gaps. Regions where |f(αa)| ≤ 1 are allowed energy bands.",
    },
    [
      `P = ${data.P}`,
      `Eg(${data.material_sym}) = ${data.Eg} eV`,
      `T = ${STATE.temperature}K`,
    ]
  );
}


// =============================================================================
//  EXPERIMENT 4: ENERGY BAND DIAGRAM
// =============================================================================

async function renderBand() {
  const data = await apiPost("/api/band", {
    material:    STATE.material,
    temperature: STATE.temperature,
    n_exp:       STATE.bn_exp,
    doping_type: STATE.doping_type,
  });
  if (!data) return;

  const x = [0, 6];

  const traces = [
    {
      x, y: [data.Ec, data.Ec],
      mode: "lines",
      name: "Conduction Band (Ec)",
      line: { color: "#3b82f6", width: 3.5 },
    },
    {
      x, y: [data.Ev, data.Ev],
      mode: "lines",
      name: "Valence Band (Ev)",
      line: { color: "#00e5a0", width: 3.5 },
    },
    {
      x, y: [data.Ei, data.Ei],
      mode: "lines",
      name: "Intrinsic Level (Ei)",
      line: { color: "#5a7a9f", width: 1.2, dash: "dot" },
    },
    {
      x, y: [data.Ef, data.Ef],
      mode: "lines",
      name: "Fermi Level (Ef)",
      line: { color: "#ffb700", width: 2.5, dash: "dash" },
    },
  ];

  const layout = {
    ...BASE_LAYOUT,
    title: {
      text: `Energy Band Diagram — ${data.doping_type}-type ${data.material_name} at ${STATE.temperature}K`,
      font: { color: "#dde6f5", size: 13 },
    },
    xaxis: {
      ...BASE_LAYOUT.xaxis,
      title:            "Position in crystal  →",
      showticklabels:   false,
      range:            [0, 7.5],
    },
    yaxis: {
      ...BASE_LAYOUT.yaxis,
      title: "Energy (eV)",
      range: [data.Ev - 0.7, data.Ec + 0.7],
    },
    shapes: [
      // Conduction band fill
      {
        type: "rect",
        x0: 0, x1: 6,
        y0: data.Ec, y1: data.Ec + 0.55,
        fillcolor: "rgba(59,130,246,0.13)",
        line: { width: 0 },
        layer: "below",
      },
      // Valence band fill
      {
        type: "rect",
        x0: 0, x1: 6,
        y0: data.Ev - 0.55, y1: data.Ev,
        fillcolor: "rgba(0,229,160,0.13)",
        line: { width: 0 },
        layer: "below",
      },
    ],
    annotations: [
      { x: 6.1, y: data.Ec, xanchor: "left", showarrow: false,
        text: `Ec = +${data.Ec.toFixed(3)} eV`,
        font: { color: "#3b82f6", size: 11 } },
      { x: 6.1, y: data.Ev, xanchor: "left", showarrow: false,
        text: `Ev = ${data.Ev.toFixed(3)} eV`,
        font: { color: "#00e5a0", size: 11 } },
      { x: 6.1, y: data.Ef, xanchor: "left", showarrow: false,
        text: `Ef = ${data.Ef.toFixed(3)} eV`,
        font: { color: "#ffb700", size: 11 } },
      { x: 3, y: (data.Ec + data.Ev) / 2, showarrow: false,
        text: `↕ Eg = ${data.Eg.toFixed(3)} eV`,
        font: { color: "#dde6f5", size: 12 } },
    ],
  };

  Plotly.react("plot", traces, layout, PLOTLY_CONFIG);

  triggerAIExplain(
    `Band Diagram: ${data.doping_type}-type ${data.material_name} at ${STATE.temperature}K`,
    {
      "Material":        data.material_name,
      "Doping type":     data.doping_type === "n" ? "n-type (donors)" : "p-type (acceptors)",
      "Concentration":   `10^${STATE.bn_exp.toFixed(2)} cm⁻³`,
      "Temperature":     `${STATE.temperature} K`,
      "Band gap Eg":     `${data.Eg} eV`,
      "Fermi level Ef":  `${data.Ef} eV`,
      "Ec − Ef":         `${data.Ef_from_Ec} eV`,
      "Ef − Ev":         `${data.Ef_from_Ev} eV`,
      "Intrinsic ni":    data.ni,
      "Thermal voltage": `${data.Vt_mV} mV`,
    },
    [
      `Eg = ${data.Eg} eV`,
      `Ef = ${data.Ef} eV`,
      `Ec−Ef = ${data.Ef_from_Ec} eV`,
      `nᵢ = ${data.ni} cm⁻³`,
      `T = ${STATE.temperature}K`,
    ]
  );
}


// =============================================================================
//  MATERIAL INFO SIDEBAR
// =============================================================================

async function updateMaterialInfo() {
  const data = await apiPost("/api/material", {
    material:    STATE.material,
    temperature: STATE.temperature,
  });
  if (!data) return;

  document.getElementById("mat-info").innerHTML = `
    <div class="mat-chip">
      <strong style="color:${data.color}">${data.Eg} eV</strong>
      Band gap
    </div>
    <div class="mat-chip">
      <strong>${data.ni}</strong>
      nᵢ cm⁻³
    </div>
    <div class="mat-chip">
      <strong>${data.mu_n}</strong>
      μₙ cm²/V·s
    </div>
    <div class="mat-chip">
      <strong>${data.mu_p}</strong>
      μₚ cm²/V·s
    </div>
  `;
}


// =============================================================================
//  MASTER RENDER — called whenever any state changes
// =============================================================================

function render() {
  updateTempBadge(STATE.temperature);
  updateMaterialInfo();

  if (STATE.experiment === "pn")   renderPN();
  if (STATE.experiment === "hall") renderHall();
  if (STATE.experiment === "kp")   renderKP();
  if (STATE.experiment === "band") renderBand();
}

// Debounced version for sliders (avoids rapid re-renders)
function debouncedRender() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(render, 90);
}


// =============================================================================
//  EVENT LISTENERS — wires up every control to STATE + render
// =============================================================================

function setupEvents() {

  // --- Temperature slider ---
  document.getElementById("temp-slider").addEventListener("input", function () {
    STATE.temperature = parseInt(this.value);
    document.getElementById("temp-val").textContent = STATE.temperature + " K";
    debouncedRender();
  });

  // --- Material selector ---
  document.getElementById("mat-select").addEventListener("change", function () {
    STATE.material = this.value;
    render();
  });

  // --- Experiment tab buttons ---
  document.querySelectorAll(".exp-btn").forEach(btn => {
    btn.addEventListener("click", function () {
      // Deactivate all buttons and hide all control panels
      document.querySelectorAll(".exp-btn").forEach(b => b.classList.remove("active"));
      ["pn", "hall", "kp", "band"].forEach(id => {
        document.getElementById("ctrl-" + id).classList.add("hidden");
      });

      // Activate clicked button and show its panel
      this.classList.add("active");
      STATE.experiment = this.dataset.exp;
      document.getElementById("ctrl-" + STATE.experiment).classList.remove("hidden");

      render();
    });
  });

  // --- PN Junction sliders ---
  document.getElementById("na-sl").addEventListener("input", function () {
    STATE.na_exp = parseFloat(this.value);
    document.getElementById("na-v").textContent =
      "10^" + STATE.na_exp.toFixed(2) + " cm⁻³";
    debouncedRender();
  });

  document.getElementById("nd-sl").addEventListener("input", function () {
    STATE.nd_exp = parseFloat(this.value);
    document.getElementById("nd-v").textContent =
      "10^" + STATE.nd_exp.toFixed(2) + " cm⁻³";
    debouncedRender();
  });

  // --- Hall Effect controls ---
  document.getElementById("hn-sl").addEventListener("input", function () {
    STATE.hn_exp = parseFloat(this.value);
    document.getElementById("hn-v").textContent =
      "10^" + STATE.hn_exp.toFixed(2) + " cm⁻³";
    debouncedRender();
  });

  document.getElementById("hb-sl").addEventListener("input", function () {
    STATE.hb = parseFloat(this.value);
    document.getElementById("hb-v").textContent = STATE.hb.toFixed(1) + " T";
    debouncedRender();
  });

  document.getElementById("hi-sl").addEventListener("input", function () {
    STATE.hi_mA = parseFloat(this.value);
    document.getElementById("hi-v").textContent = STATE.hi_mA.toFixed(0) + " mA";
    debouncedRender();
  });

  document.querySelectorAll("input[name='htype']").forEach(r => {
    r.addEventListener("change", function () {
      STATE.carrier_type = this.value;
      render();
    });
  });

  // --- Kronig-Penney slider ---
  document.getElementById("kp-sl").addEventListener("input", function () {
    STATE.kp_P = parseFloat(this.value);
    document.getElementById("kp-v").textContent = STATE.kp_P.toFixed(1);
    debouncedRender();
  });

  // --- Band diagram controls ---
  document.getElementById("bn-sl").addEventListener("input", function () {
    STATE.bn_exp = parseFloat(this.value);
    document.getElementById("bn-v").textContent =
      "10^" + STATE.bn_exp.toFixed(2) + " cm⁻³";
    debouncedRender();
  });

  document.querySelectorAll("input[name='btype']").forEach(r => {
    r.addEventListener("change", function () {
      STATE.doping_type = this.value;
      render();
    });
  });

  // --- Window resize → keep Plotly responsive ---
  window.addEventListener("resize", () => Plotly.Plots.resize("plot"));

  // =============================================================================
  //  QUICK CALCULATORS LOGIC
  // =============================================================================

  // --- View Toggle (Experiments vs Calculators) ---
  document.querySelectorAll(".view-btn").forEach(btn => {
    btn.addEventListener("click", function() {
      document.querySelectorAll(".view-btn").forEach(b => b.classList.remove("active"));
      this.classList.add("active");

      const view = this.dataset.view;
      if (view === "experiments") {
        document.getElementById("view-experiments").classList.remove("hidden");
        document.getElementById("view-calculators").classList.add("hidden");
        // Force resize plot to fix layout if it was hidden
        setTimeout(() => Plotly.Plots.resize("plot"), 50);
      } else {
        document.getElementById("view-experiments").classList.add("hidden");
        document.getElementById("view-calculators").classList.remove("hidden");
      }
    });
  });

  // --- Calculator Sub-Tabs ---
  document.querySelectorAll(".calc-tab-btn").forEach(btn => {
    btn.addEventListener("click", function() {
      document.querySelectorAll(".calc-tab-btn").forEach(b => b.classList.remove("active"));
      this.classList.add("active");

      // Hide all panels
      document.querySelectorAll(".calc-panel").forEach(p => p.classList.add("hidden"));
      
      // Show selected
      const calcId = this.dataset.calc;
      document.getElementById("cp-" + calcId).classList.remove("hidden");
    });
  });

  // --- Calculator Form: Parameters ---
  document.getElementById("form-params").addEventListener("submit", async function(e) {
    e.preventDefault();
    const btn = this.querySelector(".calc-submit");
    btn.textContent = "Calculating...";
    
    const data = await apiPost("/api/calc/params", {
      material: document.getElementById("cp-mat-params").value,
      temperature: parseFloat(document.getElementById("cp-t-params").value)
    });
    
    btn.textContent = "Calculate";
    if (data) {
      document.getElementById("res-params-eg").textContent = `${data.Eg} eV`;
      document.getElementById("res-params-ni").textContent = `${data.ni} cm⁻³`;
      document.getElementById("res-params-nc").textContent = `${data.Nc} cm⁻³`;
      document.getElementById("res-params-nv").textContent = `${data.Nv} cm⁻³`;
      document.getElementById("res-params").classList.remove("hidden");
    }
  });

  // --- Calculator Form: PN Junction ---
  document.getElementById("form-pn").addEventListener("submit", async function(e) {
    e.preventDefault();
    const btn = this.querySelector(".calc-submit");
    btn.textContent = "Calculating...";
    
    const data = await apiPost("/api/calc/pn", {
      material: document.getElementById("cp-mat-pn").value,
      temperature: parseFloat(document.getElementById("cp-t-pn").value),
      na: parseFloat(document.getElementById("cp-na").value),
      nd: parseFloat(document.getElementById("cp-nd").value)
    });
    
    btn.textContent = "Calculate";
    if (data) {
      document.getElementById("res-pn-vbi").textContent = `${data.Vbi} V`;
      document.getElementById("res-pn-w").textContent = `${data.W_um} μm`;
      document.getElementById("res-pn-i0").textContent = `${data.I0} A`;
      document.getElementById("res-pn").classList.remove("hidden");
    }
  });

  // --- Calculator Form: Hall Effect ---
  document.getElementById("form-hall").addEventListener("submit", async function(e) {
    e.preventDefault();
    const btn = this.querySelector(".calc-submit");
    btn.textContent = "Calculating...";
    
    const htype = document.querySelector('input[name="cp-htype"]:checked').value;

    const data = await apiPost("/api/calc/hall", {
      material: document.getElementById("cp-mat-hall").value,
      n: parseFloat(document.getElementById("cp-n").value),
      B: parseFloat(document.getElementById("cp-b").value),
      I_mA: parseFloat(document.getElementById("cp-i").value),
      carrier_type: htype
    });
    
    btn.textContent = "Calculate";
    if (data) {
      document.getElementById("res-hall-vh").textContent = `${data.VH_sign}${data.VH} V`;
      document.getElementById("res-hall-rh").textContent = `${data.RH_sign}${data.RH} m³/C`;
      document.getElementById("res-hall-mu").textContent = `${data.mu_cm2} cm²/V·s`;
      document.getElementById("res-hall").classList.remove("hidden");
    }
  });
}


// =============================================================================
//  BOOT — runs when page finishes loading
// =============================================================================

window.addEventListener("DOMContentLoaded", () => {
  setupEvents();
  render();
});

# =============================================================================
#  app.py  —  Virtual Semiconductor Physics Lab
#  Flask backend: physics calculations + built-in smart explanations
#  No external AI API needed — works completely offline
#  Department of Physics & Nanotechnology, SRM IST
# =============================================================================

import os
import math
import numpy as np
from flask import Flask, request, jsonify, render_template

app = Flask(__name__)

# =============================================================================
#  PHYSICAL CONSTANTS
# =============================================================================

kB = 1.381e-23    # Boltzmann constant  (J/K)
q  = 1.602e-19    # Electron charge     (C)
h  = 6.626e-34    # Planck constant     (J·s)
m0 = 9.109e-31    # Electron rest mass  (kg)
e0 = 8.854e-12    # Permittivity of free space (F/m)

# =============================================================================
#  MATERIAL DATABASE
#  Source: Sze & Ng, "Physics of Semiconductor Devices", 3rd Ed.
# =============================================================================

MATERIALS = {
    "Si": {
        "name": "Silicon",
        "Eg0": 1.170,
        "alpha": 4.73e-4,
        "beta":  636.0,
        "me":    1.08,
        "mh":    0.81,
        "mu_n":  1400,
        "mu_p":  450,
        "er":    11.7,
        "color": "#3b82f6",
    },
    "Ge": {
        "name": "Germanium",
        "Eg0": 0.742,
        "alpha": 4.77e-4,
        "beta":  235.0,
        "me":    0.55,
        "mh":    0.37,
        "mu_n":  3900,
        "mu_p":  1900,
        "er":    16.2,
        "color": "#00e5a0",
    },
    "GaAs": {
        "name": "Gallium Arsenide",
        "Eg0": 1.519,
        "alpha": 5.41e-4,
        "beta":  204.0,
        "me":    0.067,
        "mh":    0.50,
        "mu_n":  8500,
        "mu_p":  400,
        "er":    12.9,
        "color": "#ffb700",
    },
    "SiC": {
        "name": "Silicon Carbide",
        "Eg0": 3.260,
        "alpha": 3.3e-4,
        "beta":  1.0,
        "me":    0.35,
        "mh":    1.00,
        "mu_n":  900,
        "mu_p":  100,
        "er":    9.7,
        "color": "#b388ff",
    },
    "GaN": {
        "name": "Gallium Nitride",
        "Eg0": 3.400,
        "alpha": 9.09e-4,
        "beta":  830.0,
        "me":    0.20,
        "mh":    0.80,
        "mu_n":  1200,
        "mu_p":  30,
        "er":    9.0,
        "color": "#ff4757",
    },
}

# =============================================================================
#  CORE PHYSICS FUNCTIONS
# =============================================================================

def band_gap(mat, T):
    T  = max(T, 10.0)
    m  = MATERIALS[mat]
    eg = m["Eg0"] - (m["alpha"] * T * T) / (T + m["beta"])
    return max(eg, 0.01)


def thermal_voltage(T):
    return (kB * max(T, 10.0)) / q


def density_of_states_Nc(mat, T):
    T   = max(T, 10.0)
    me  = MATERIALS[mat]["me"]
    val = 2.0 * ((2.0 * math.pi * me * m0 * kB * T) / (h * h)) ** 1.5
    return val * 1e-6


def density_of_states_Nv(mat, T):
    T   = max(T, 10.0)
    mh  = MATERIALS[mat]["mh"]
    val = 2.0 * ((2.0 * math.pi * mh * m0 * kB * T) / (h * h)) ** 1.5
    return val * 1e-6


def intrinsic_carrier_concentration(mat, T):
    T   = max(T, 10.0)
    eg  = band_gap(mat, T)
    vt  = thermal_voltage(T)
    Nc  = density_of_states_Nc(mat, T)
    Nv  = density_of_states_Nv(mat, T)
    try:
        exponent = -eg / (2.0 * vt)
        ni = math.sqrt(Nc * Nv) * math.exp(exponent)
        return max(ni, 1e-100) if math.isfinite(ni) else 1e-100
    except (OverflowError, ValueError):
        return 1e-100


def format_sci(v):
    if v is None or v <= 0 or not math.isfinite(v) or v < 1e-99:
        return "< 10⁻⁹⁹"
    exp  = math.floor(math.log10(abs(v)))
    coef = v / (10 ** exp)
    return f"{coef:.2f}×10^{int(exp)}"


# =============================================================================
#  EXPERIMENT 1: PN JUNCTION I-V CHARACTERISTICS
# =============================================================================

@app.route("/api/pn", methods=["POST"])
def api_pn():
    data = request.json
    mat  = data.get("material", "Si")
    T    = float(data.get("temperature", 300))
    NA   = 10 ** float(data.get("na_exp", 16))
    ND   = 10 ** float(data.get("nd_exp", 16))

    m    = MATERIALS[mat]
    ni   = intrinsic_carrier_concentration(mat, T)
    vt   = thermal_voltage(T)
    eg   = band_gap(mat, T)
    eps  = m["er"] * e0

    pn0 = max((ni * ni) / ND, 1e-30)
    np0 = max((ni * ni) / NA, 1e-30)

    if ni > 1e-50 and NA > ni and ND > ni:
        Vbi = min(eg, max(0.001, vt * math.log((NA * ND) / (ni * ni))))
    else:
        Vbi = eg * 0.5

    NA_m = NA * 1e6
    ND_m = ND * 1e6
    W    = math.sqrt((2 * eps * Vbi / q) * (NA_m + ND_m) / (NA_m * ND_m))

    Dp = (m["mu_p"] * 1e-4) * vt
    Dn = (m["mu_n"] * 1e-4) * vt
    Lp = 10e-6
    Ln = 100e-6

    A   = 1e-4
    I0  = max(A * q * (Dp * (pn0 * 1e6) / Lp + Dn * (np0 * 1e6) / Ln), 1e-30)
    I_max = I0 * 5e12

    voltages = np.arange(-1.5, 1.502, 0.025).tolist()
    currents = []
    for v in voltages:
        ex = v / vt
        if ex > 500:
            I = I_max
        else:
            I = min(I0 * (math.exp(min(ex, 500)) - 1), I_max)
        currents.append(I)

    max_abs       = max(abs(x) for x in currents)
    scale         = 1.0 / max_abs if max_abs > 0 else 1.0
    currents_norm = [x * scale for x in currents]

    return jsonify({
        "voltages":       voltages,
        "currents":       currents_norm,
        "Vbi":            round(Vbi, 4),
        "W_um":           round(W * 1e6, 4),
        "I0":             format_sci(I0),
        "ni":             format_sci(ni),
        "Eg":             round(eg, 4),
        "Vt_mV":          round(vt * 1000, 2),
        "material_color": m["color"],
        "material_name":  m["name"],
        "material_sym":   mat,
    })


# =============================================================================
#  EXPERIMENT 2: HALL EFFECT
# =============================================================================

@app.route("/api/hall", methods=["POST"])
def api_hall():
    data   = request.json
    mat    = data.get("material", "Si")
    T      = float(data.get("temperature", 300))
    n_exp  = float(data.get("n_exp", 16))
    B      = float(data.get("B", 1.0))
    I_mA   = float(data.get("I_mA", 10))
    htype  = data.get("carrier_type", "n")

    m      = MATERIALS[mat]
    n_cm3  = 10 ** n_exp
    n_m3   = n_cm3 * 1e6
    I_A    = I_mA * 1e-3
    t      = 1e-3
    mu     = (m["mu_n"] if htype == "n" else m["mu_p"]) * 1e-4

    RH     = (1.0 if htype == "n" else -1.0) / (n_m3 * q)
    VH     = RH * I_A * B / t
    angle  = math.atan(mu * B) * 180.0 / math.pi
    rho    = 1.0 / (n_m3 * q * mu)

    B_arr  = np.arange(-5.0, 5.01, 0.1).tolist()
    VH_arr = [(1.0 if htype == "n" else -1.0) * I_A * b / (n_m3 * q * t) for b in B_arr]

    return jsonify({
        "B_arr":          B_arr,
        "VH_arr":         VH_arr,
        "VH":             VH,
        "B_selected":     B,
        "RH":             format_sci(abs(RH)),
        "RH_sign":        "+" if htype == "n" else "−",
        "angle":          round(angle, 3),
        "rho":            format_sci(rho),
        "mu_cm2":         m["mu_n"] if htype == "n" else m["mu_p"],
        "carrier_type":   htype,
        "material_name":  m["name"],
        "material_sym":   mat,
        "color":          "#3b82f6" if htype == "n" else "#ff4757",
    })


# =============================================================================
#  EXPERIMENT 3: KRONIG-PENNEY MODEL
# =============================================================================

@app.route("/api/kp", methods=["POST"])
def api_kp():
    data = request.json
    mat  = data.get("material", "Si")
    T    = float(data.get("temperature", 300))
    P    = float(data.get("P", 3.0))

    eg   = band_gap(mat, T)
    m    = MATERIALS[mat]

    aa_arr = np.linspace(0.001, 4.0 * math.pi, 1200)
    f_arr  = []
    for aa in aa_arr:
        f = (P / aa) * math.sin(aa) + math.cos(aa)
        f = max(min(f, 2.8), -2.8)
        f_arr.append(round(f, 5))

    aa_plot = (aa_arr / math.pi).tolist()

    return jsonify({
        "aa":             aa_plot,
        "f":              f_arr,
        "P":              P,
        "Eg":             round(eg, 4),
        "material_name":  m["name"],
        "material_sym":   mat,
        "material_color": m["color"],
    })


# =============================================================================
#  EXPERIMENT 4: ENERGY BAND DIAGRAM
# =============================================================================

@app.route("/api/band", methods=["POST"])
def api_band():
    data  = request.json
    mat   = data.get("material", "Si")
    T     = float(data.get("temperature", 300))
    n_exp = float(data.get("n_exp", 16))
    dtype = data.get("doping_type", "n")

    m     = MATERIALS[mat]
    N     = 10 ** n_exp
    eg    = band_gap(mat, T)
    vt    = thermal_voltage(T)
    ni    = intrinsic_carrier_concentration(mat, T)

    Ec =  eg / 2.0
    Ev = -eg / 2.0

    if ni > 1e-50 and N > 0 and math.isfinite(ni):
        try:
            raw = vt * math.log(N / ni) if dtype == "n" else -vt * math.log(N / ni)
            if math.isfinite(raw):
                Ef = max(min(raw, Ec - 0.005), Ev + 0.005)
            else:
                Ef = Ec * 0.9 if dtype == "n" else Ev * 0.9
        except (ValueError, OverflowError):
            Ef = Ec * 0.9 if dtype == "n" else Ev * 0.9
    else:
        Ef = Ec * 0.9 if dtype == "n" else Ev * 0.9

    return jsonify({
        "Ec":             round(Ec, 4),
        "Ev":             round(Ev, 4),
        "Ef":             round(Ef, 4),
        "Ei":             0.0,
        "Eg":             round(eg, 4),
        "Ef_from_Ec":     round(Ec - Ef, 4),
        "Ef_from_Ev":     round(Ef - Ev, 4),
        "ni":             format_sci(ni),
        "Vt_mV":          round(vt * 1000, 2),
        "doping_type":    dtype,
        "material_name":  m["name"],
        "material_sym":   mat,
        "material_color": m["color"],
    })


# =============================================================================
#  MATERIAL INFO
# =============================================================================

@app.route("/api/material", methods=["POST"])
def api_material():
    data = request.json
    mat  = data.get("material", "Si")
    T    = float(data.get("temperature", 300))
    m    = MATERIALS[mat]
    eg   = band_gap(mat, T)
    ni   = intrinsic_carrier_concentration(mat, T)

    return jsonify({
        "name":  m["name"],
        "Eg":    round(eg, 4),
        "ni":    format_sci(ni),
        "mu_n":  m["mu_n"],
        "mu_p":  m["mu_p"],
        "er":    m["er"],
        "color": m["color"],
    })


# =============================================================================
#  QUICK CALCULATORS API
# =============================================================================

@app.route("/api/calc/params", methods=["POST"])
def api_calc_params():
    data = request.json
    mat  = data.get("material", "Si")
    T    = float(data.get("temperature", 300))
    
    eg = band_gap(mat, T)
    ni = intrinsic_carrier_concentration(mat, T)
    Nc = density_of_states_Nc(mat, T) * 1e6  # convert from m^-3 back to cm^-3 roughly if needed, wait Nc function returns cm^-3?
    # Let's check: density_of_states_Nc returns value * 1e-6, so it's returning cm^-3
    # Actually m^-3 * 1e-6 = cm^-3. Yes, it's returning cm^-3.
    Nc = density_of_states_Nc(mat, T)
    Nv = density_of_states_Nv(mat, T)
    
    return jsonify({
        "Eg": round(eg, 4),
        "ni": format_sci(ni),
        "Nc": format_sci(Nc),
        "Nv": format_sci(Nv)
    })

@app.route("/api/calc/pn", methods=["POST"])
def api_calc_pn():
    data = request.json
    mat  = data.get("material", "Si")
    T    = float(data.get("temperature", 300))
    NA   = float(data.get("na", 1e16))
    ND   = float(data.get("nd", 1e16))
    
    m    = MATERIALS[mat]
    ni   = intrinsic_carrier_concentration(mat, T)
    vt   = thermal_voltage(T)
    eg   = band_gap(mat, T)
    eps  = m["er"] * e0
    
    pn0 = max((ni * ni) / ND, 1e-30)
    np0 = max((ni * ni) / NA, 1e-30)

    if ni > 1e-50 and NA > ni and ND > ni:
        Vbi = min(eg, max(0.001, vt * math.log((NA * ND) / (ni * ni))))
    else:
        # Avoid math domain error if freeze-out or weird numbers
        Vbi = min(eg, vt * 20) if ni <= 1e-50 else vt * math.log((NA * ND) / (ni * ni))

    NA_m = NA * 1e6
    ND_m = ND * 1e6
    W    = math.sqrt((2 * eps * Vbi / q) * (NA_m + ND_m) / (NA_m * ND_m))

    Dp = (m["mu_p"] * 1e-4) * vt
    Dn = (m["mu_n"] * 1e-4) * vt
    Lp = 10e-6
    Ln = 100e-6
    A  = 1e-4
    I0 = max(A * q * (Dp * (pn0 * 1e6) / Lp + Dn * (np0 * 1e6) / Ln), 1e-30)

    return jsonify({
        "Vbi": round(Vbi, 4),
        "W_um": format_sci(W * 1e6), # in micrometers
        "I0": format_sci(I0)
    })

@app.route("/api/calc/hall", methods=["POST"])
def api_calc_hall():
    data   = request.json
    mat    = data.get("material", "Si")
    n_cm3  = float(data.get("n", 1e16))
    B      = float(data.get("B", 1.0))
    I_mA   = float(data.get("I_mA", 10))
    htype  = data.get("carrier_type", "n")
    
    m      = MATERIALS[mat]
    n_m3   = n_cm3 * 1e6
    I_A    = I_mA * 1e-3
    t      = 1e-3
    mu     = (m["mu_n"] if htype == "n" else m["mu_p"]) * 1e-4

    RH     = (1.0 if htype == "n" else -1.0) / (n_m3 * q)
    VH     = RH * I_A * B / t
    
    return jsonify({
        "VH": format_sci(abs(VH)),
        "VH_sign": "-" if VH < 0 else "+",
        "RH": format_sci(abs(RH)),
        "RH_sign": "-" if RH < 0 else "+",
        "mu_cm2": m["mu_n"] if htype == "n" else m["mu_p"]
    })


# =============================================================================
#  SMART EXPLANATION ENGINE
#  No external API needed — explanations are generated from actual
#  calculated physics values. Dynamic, specific, works offline.
# =============================================================================

@app.route("/api/explain", methods=["POST"])
def api_explain():
    data       = request.json
    experiment = data.get("experiment", "")
    params     = data.get("params", {})

    # ----------------------------------------------------------------
    # Helper to safely extract numbers from params
    # ----------------------------------------------------------------
    def get_val(key, default=0.0):
        raw = params.get(key, str(default))
        try:
            return float(str(raw).split(" ")[0].replace("K","").replace("V","").replace("T","").replace("°",""))
        except:
            return default

    T   = get_val("Temperature", 300)
    mat = params.get("Material", "Silicon")

    # ----------------------------------------------------------------
    # PN JUNCTION EXPLANATION
    # ----------------------------------------------------------------
    if "PN Junction" in experiment:
        Vbi = params.get("Built-in voltage", "N/A")
        W   = params.get("Depletion width",  "N/A")
        I0  = params.get("Saturation I0",    "N/A")
        ni  = params.get("Intrinsic ni",     "N/A")
        Eg  = params.get("Band gap Eg",      "N/A")
        Vt  = params.get("Thermal voltage",  "N/A")

        if T < 80:
            regime  = "cryogenic freeze-out"
            t_note  = (
                f"At <strong>{T}K</strong>, the device is in <em>cryogenic freeze-out</em> — "
                f"thermal energy is so low that even donor/acceptor atoms cannot ionize. "
                f"The I-V curve is nearly flat because almost no free carriers exist. "
                f"This is why semiconductor devices fail in extreme cold environments like outer space."
            )
        elif T < 200:
            regime  = "cold operation"
            t_note  = (
                f"At <strong>{T}K</strong>, the junction is in <em>cold operation</em> — "
                f"fewer thermally generated carriers than at room temperature. "
                f"The built-in voltage is <strong>{Vbi}</strong> and the depletion width is <strong>{W}</strong>. "
                f"Notice the curve is steeper than at room temperature — lower temperature means less thermal noise."
            )
        elif T < 380:
            t_note  = (
                f"The <strong>{mat}</strong> junction is operating at <em>standard room temperature ({T}K)</em>. "
                f"The built-in potential <strong>{Vbi}</strong> acts as a barrier — "
                f"forward bias reduces this barrier, allowing exponential current flow per the Shockley equation <strong>I = I₀(e^(V/Vt) − 1)</strong>. "
                f"Depletion width = <strong>{W}</strong>. "
                f"<em>Saturation current I₀ = {I0} — this tiny value doubles every ~10°C rise, which is why the curve shape is so temperature sensitive.</em>"
            )
        elif T < 500:
            t_note  = (
                f"At <strong>{T}K</strong>, the junction is in <em>elevated temperature</em> regime. "
                f"Intrinsic carrier concentration nᵢ = <strong>{ni} cm⁻³</strong> is rising rapidly — "
                f"the band gap has shrunk to <strong>{Eg} eV</strong> via Varshni's equation. "
                f"The I-V curve is softening because thermally generated carriers are adding to the current even in reverse bias. "
                f"<em>Notice how the curve changes shape — this is why electronics overheat and malfunction.</em>"
            )
        else:
            t_note  = (
                f"At <strong>{T}K</strong>, the junction is in <em>near-intrinsic regime</em> — "
                f"thermally generated carriers nᵢ = <strong>{ni} cm⁻³</strong> are overwhelming the intentional doping. "
                f"The band gap has dropped to <strong>{Eg} eV</strong>. "
                f"Rectification is almost completely lost — the device behaves more like a resistor than a diode. "
                f"<em>This is the fundamental reason silicon chips have a maximum operating temperature of ~150°C.</em>"
            )
        text = t_note

    # ----------------------------------------------------------------
    # HALL EFFECT EXPLANATION
    # ----------------------------------------------------------------
    elif "Hall Effect" in experiment:
        VH      = params.get("Hall voltage VH",  "N/A")
        RH      = params.get("Hall coefficient",  "N/A")
        angle   = params.get("Hall angle",        "N/A")
        mu      = params.get("Mobility μ",        "N/A")
        rho     = params.get("Resistivity ρ",     "N/A")
        ctype   = params.get("Carrier type",      "n-type (electrons)")
        B       = params.get("Magnetic field B",  "N/A")
        I       = params.get("Current I",         "N/A")
        carrier = "electrons" if "n" in str(ctype) else "holes"
        direction = "downward (negative)" if "n" in str(ctype) else "upward (positive)"

        text = (
            f"In this <strong>{ctype} {mat}</strong> sample, <strong>{carrier}</strong> carry the current. "
            f"With magnetic field <strong>B = {B}</strong> perpendicular to current <strong>I = {I}</strong>, "
            f"the Lorentz force <strong>F = qv × B</strong> deflects {carrier} {direction}, "
            f"building up Hall voltage <strong>VH = {VH}</strong> across the sample width. "
            f"Hall coefficient = <strong>{RH} m³/C</strong>, Hall angle = <strong>{angle}</strong>, mobility = <strong>{mu}</strong>. "
            f"<em>Switch between n-type and p-type — the slope of the line flips sign. "
            f"This sign reversal is exactly how semiconductor wafer factories identify carrier type in real silicon wafers without destroying them.</em>"
        )

    # ----------------------------------------------------------------
    # KRONIG-PENNEY EXPLANATION
    # ----------------------------------------------------------------
    elif "Kronig-Penney" in experiment:
        P  = params.get("Barrier P", "N/A")
        Eg = params.get("Band gap Eg", "N/A")

        try:
            p_val = float(str(P))
        except:
            p_val = 3.0

        if p_val < 2:
            p_desc   = "very weak"
            p_effect = "electrons behave almost freely — tiny forbidden gaps, material behaves like a metal"
        elif p_val < 5:
            p_desc   = "moderate"
            p_effect = "clear allowed and forbidden bands form — this is the semiconductor regime"
        elif p_val < 10:
            p_desc   = "strong"
            p_effect = "wide forbidden band gaps — material is approaching insulator behavior"
        else:
            p_desc   = "very strong"
            p_effect = "electrons are nearly localized at atomic sites — material behaves like an insulator"

        text = (
            f"The Kronig-Penney model solves <strong>Schrödinger's equation</strong> for an electron "
            f"moving through a <strong>periodic crystal potential</strong> — the mathematical proof of why band gaps exist at all. "
            f"With barrier strength <strong>P = {P}</strong>, the potential is {p_desc}: {p_effect}. "
            f"The <em>blue shaded region</em> where |f(αa)| ≤ 1 represents allowed energy bands — "
            f"outside this, no electron state can exist anywhere in the crystal. "
            f"<em>Drag P from 1 to 15 and watch the gaps widen — this single parameter explains why "
            f"{mat} (Eg = {Eg} eV) is a semiconductor, copper is a metal, and diamond is an insulator.</em>"
        )

    # ----------------------------------------------------------------
    # BAND DIAGRAM EXPLANATION
    # ----------------------------------------------------------------
    elif "Band Diagram" in experiment:
        Ef      = params.get("Fermi level Ef", "N/A")
        Eg      = params.get("Band gap Eg",    "N/A")
        dtype   = params.get("Doping type",    "n-type (donors)")
        ni      = params.get("Intrinsic ni",   "N/A")
        Ec_Ef   = params.get("Ec − Ef",        "N/A")
        Vt      = params.get("Thermal voltage","N/A")

        direction = "upward toward the conduction band" if "n" in str(dtype) else "downward toward the valence band"
        carrier   = "electrons" if "n" in str(dtype) else "holes"

        if T < 80:
            temp_note = (
                f"<em>At {T}K we are in freeze-out — the Fermi level has shifted dramatically "
                f"because donors/acceptors cannot ionize at this cryogenic temperature. "
                f"Almost zero free carriers exist despite the doping.</em>"
            )
        elif T > 500:
            temp_note = (
                f"<em>At {T}K we are near-intrinsic — nᵢ = {ni} cm⁻³ is approaching the doping level, "
                f"which is why the Fermi level is drifting back toward the middle of the gap. "
                f"The intentional doping effect is being washed out by thermal energy.</em>"
            )
        else:
            temp_note = (
                f"<em>The Fermi level sits {Ec_Ef} eV from the band edge — "
                f"drag temperature to 10K to see freeze-out, or 580K to see near-intrinsic behavior. "
                f"These are the two fundamental failure modes of all semiconductor devices.</em>"
            )

        text = (
            f"This diagram shows the <strong>quantum energy landscape</strong> of <strong>{mat}</strong> at <strong>{T}K</strong>. "
            f"The <strong>band gap Eg = {Eg} eV</strong> is a forbidden zone — no electron state exists here in a perfect crystal. "
            f"Adding <strong>{dtype}</strong> dopants shifts the Fermi level (orange dashed line) {direction}, "
            f"increasing free <strong>{carrier}</strong> concentration and making the material conductive. "
            f"Fermi level position = <strong>{Ef} eV</strong>. "
            f"{temp_note}"
        )

    # ----------------------------------------------------------------
    # FALLBACK
    # ----------------------------------------------------------------
    else:
        text = (
            "Select any experiment from the left panel and adjust the sliders. "
            "The explanation here will update in real time based on the actual calculated physics values."
        )

    return jsonify({"explanation": text, "error": False})


# =============================================================================
#  SERVE FRONTEND
# =============================================================================

@app.route("/")
def index():
    return render_template("index.html")


# =============================================================================
#  RUN
# =============================================================================

if __name__ == "__main__":
    print("\n" + "="*60)
    print("  Virtual Semiconductor Physics Lab")
    print("  SRM Institute of Science and Technology")
    print("="*60)
    print("  Open your browser at:  http://127.0.0.1:5000")
    print("  Press Ctrl+C to stop the server")
    print("="*60 + "\n")
    app.run(debug=True, port=5000)
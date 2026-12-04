/*!
 * Simple Battery Card
 * Lightweight Lovelace card for battery banks (Zendure SolarFlow / Hyper / Hub…).
 * Forked from zendure-dashboard-card v1.5.3 by zarzak12 (MIT):
 * https://github.com/zarzak12/zendure-dashboard-card
 *
 * Keeps only what a compact dashboard needs: animated battery vessel, name +
 * status pill stacked vertically, big SoC, live IN/OUT power, 24 h graph and a
 * light alerts line. Controls, stats, savings and packs were dropped on purpose.
 *
 * License: MIT
 */
(() => {
  "use strict";

  const CARD_VERSION = "1.0.0";
  const CARD_TAG = "simple-battery-card";
  const EDITOR_TAG = "simple-battery-card-editor";

  if (customElements.get(CARD_TAG)) return;

  /* ------------------------------------------------------------------ *
   *  Localization (FR / EN)                                            *
   * ------------------------------------------------------------------ */
  const LANGS = {
    en: {
      battery: "Battery",
      charging: "Charging",
      discharging: "Discharging",
      idle: "Standby",
      unavailable: "Unavailable",
      power_in: "IN",
      power_out: "OUT",
      history_24h: "Last 24 h",
      alert_low: "Low battery",
      alert_offline: "Device offline",
      alert_hot: "High temperature",
      alert_cold: "Charging below 0 °C",
      alert_fault: "Fault reported",
      not_configured: "Set soc_entity (and charge_entity) in the card config.",
    },
    fr: {
      battery: "Batterie",
      charging: "Charge",
      discharging: "Décharge",
      idle: "Veille",
      unavailable: "Indisponible",
      power_in: "ENTRÉE",
      power_out: "SORTIE",
      history_24h: "Dernières 24 h",
      alert_low: "Batterie faible",
      alert_offline: "Appareil hors ligne",
      alert_hot: "Température élevée",
      alert_cold: "Charge sous 0 °C",
      alert_fault: "Défaut signalé",
      not_configured: "Renseigne soc_entity (et charge_entity) dans la carte.",
    },
  };

  const langOf = (hass) =>
    ((hass && (hass.locale?.language || hass.language)) || "en").slice(0, 2).toLowerCase();

  const t = (hass, key) => (LANGS[langOf(hass)] || LANGS.en)[key] || LANGS.en[key] || key;

  /* ------------------------------------------------------------------ *
   *  Inline MDI icons (24x24 path data)                                *
   * ------------------------------------------------------------------ */
  const ICONS = {
    battery:
      "M16.67,4H15V2H9V4H7.33A1.33,1.33 0 0,0 6,5.33V20.67C6,21.4 6.6,22 7.33,22H16.67A1.33,1.33 0 0,0 18,20.67V5.33C18,4.6 17.4,4 16.67,4Z",
    thermo:
      "M15,13V5A3,3 0 0,0 9,5V13A5,5 0 1,0 15,13M12,4A1,1 0 0,1 13,5V8H11V5A1,1 0 0,1 12,4Z",
    down: "M11,4H13V16L18.5,10.5L19.92,11.92L12,19.84L4.08,11.92L5.5,10.5L11,16V4Z",
    up: "M13,20H11V8L5.5,13.5L4.08,12.08L12,4.16L19.92,12.08L18.5,13.5L13,8V20Z",
    alert: "M13,14H11V9H13M13,18H11V16H13M1,21H23L12,2L1,21Z",
  };

  const svgIcon = (name, cls = "") =>
    `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

  /* ------------------------------------------------------------------ *
   *  Helpers                                                           *
   * ------------------------------------------------------------------ */
  const num = (hass, eid) => {
    if (!eid || !hass.states[eid]) return null;
    const v = parseFloat(hass.states[eid].state);
    return Number.isFinite(v) ? v : null;
  };

  function fmtPower(hass, watts) {
    if (watts === null || watts === undefined) return "—";
    const lang = langOf(hass) === "fr" ? "fr-FR" : "en-US";
    const abs = Math.abs(watts);
    if (abs >= 1000) {
      return `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(watts / 1000)} kW`;
    }
    return `${new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(watts)} W`;
  }

  const DEFAULTS = {
    name: "",
    soc_entity: "",
    charge_entity: "",
    discharge_entity: "",
    invert_battery: false,
    power_label: "",
    show_history: true,
    history_hours: 24,
    show_alerts: true,
    connectivity_entity: "",
    temp_entity: "",
    fault_entity: "",
    alert_temp_max: 50,
    low_soc: 15,
    flow_threshold: 10,
    compact: false,
  };

  /* ------------------------------------------------------------------ *
   *  Card element                                                      *
   * ------------------------------------------------------------------ */
  class SimpleBatteryCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._built = false;
      this._els = {};
      this._lastSig = "";
    }

    static getConfigElement() {
      return document.createElement(EDITOR_TAG);
    }

    static getPreviewTemplate() {
      return {
        type: `custom:${CARD_TAG}`,
        name: "Battery",
        soc_entity: "sensor.example_soc",
        charge_entity: "sensor.example_power",
      };
    }

    setConfig(config) {
      if (!config || !config.soc_entity) {
        throw new Error(`${CARD_TAG}: "soc_entity" is required.`);
      }
      this._config = { ...DEFAULTS, ...config };
    }

    set hass(hass) {
      if (!this._config) return;
      this._hass = hass;
      // Rebuild only when the set of rendered entities changes; otherwise just
      // refresh the values so the wave animation is never interrupted.
      const sig = `${this._config.soc_entity}|${this._config.charge_entity}|${
        this._config.discharge_entity
      }|${this._config.show_history}|${this._config.show_alerts}|${this._config.compact}`;
      if (!this._built || sig !== this._lastSig) {
        this._build();
        this._lastSig = sig;
      } else {
        this._update();
      }
    }

    getCardSize() {
      return this._config && this._config.compact ? 3 : 5;
    }

    /* ------------------------------ layout ------------------------------ */
    _build() {
      const c = this._config;
      const h = this._hass;
      this.toggleAttribute("dark", !!(h && h.themes && h.themes.darkMode));

      this.shadowRoot.innerHTML = `
        <style>${this._styles()}</style>
        <ha-card>
          <div class="card ${c.compact ? "compact" : ""}">
            ${this._headerHtml()}
            ${this._heroHtml()}
            ${c.show_alerts ? `<div class="alerts" id="alerts"></div>` : ""}
            ${c.show_history && !c.compact ? this._historyHtml() : ""}
          </div>
        </ha-card>
      `;

      const $ = (sel) => this.shadowRoot.querySelector(sel);
      this._els = {
        title: $("#title"),
        status: $("#status"),
        statusTxt: $("#status .pill-txt"),
        soc: $("#soc"),
        power: $("#power"),
        alerts: $("#alerts"),
        svg: $("#v-svg"),
        wv: [$("#v-wv-0"), $("#v-wv-1"), $("#v-wv-2")],
        histArea: $("#hist-area"),
        histLine: $("#hist-line"),
        histNow: $("#hist-now"),
      };

      this._built = true;
      this._update();
      this._startHistory();
      this._startWaves();
    }

    _headerHtml() {
      // Name on its own line, status pill underneath: on narrow cards the pill
      // never squeezes the name, and the name is never truncated.
      return `
        <header>
          <div class="title" id="title"></div>
          <div class="pill" id="status" role="status">
            <span class="dot"></span><span class="pill-txt"></span>
          </div>
        </header>`;
    }

    _heroHtml() {
      return `
        <section class="hero">
          <div class="vessel" aria-hidden="true">
            <div class="v-cap"></div>
            <div class="v-cell">
              <svg class="v-svg" id="v-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                <path class="v-wv v-wv-c" id="v-wv-2"/>
                <path class="v-wv v-wv-b" id="v-wv-1"/>
                <path class="v-wv v-wv-a" id="v-wv-0"/>
              </svg>
              <div class="v-shine"></div>
            </div>
          </div>
          <div class="hero-info">
            <div class="soc" id="soc">—</div>
            <div class="power" id="power"></div>
          </div>
        </section>`;
    }

    _historyHtml() {
      const h = this._hass;
      return `
        <section class="history" id="history">
          <div class="hist-head">
            <span>${t(h, "history_24h")}</span>
            <span class="hist-now" id="hist-now"></span>
          </div>
          <svg class="hist-svg" viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true">
            <path class="hist-area" id="hist-area"/>
            <path class="hist-line" id="hist-line"/>
          </svg>
        </section>`;
    }

    /* ------------------------------ values ------------------------------ */
    _update() {
      const c = this._config;
      const h = this._hass;
      if (!h) return;

      const soc = num(h, c.soc_entity);
      const charge = num(h, c.charge_entity);
      const discharge = num(h, c.discharge_entity);

      // Net battery power: + charging / − discharging
      let net = null;
      if (charge !== null && discharge !== null) net = charge - discharge;
      else if (charge !== null) net = c.invert_battery ? -charge : charge;
      else if (discharge !== null) net = c.invert_battery ? discharge : -discharge;

      const thr = c.flow_threshold;
      const socState = h.states[c.soc_entity];
      const socAvailable = socState && !["unavailable", "unknown"].includes(socState.state);

      // Status pill
      let statusKey = "idle";
      if (!socAvailable) statusKey = "unavailable";
      else if (net !== null && net > thr) statusKey = "charging";
      else if (net !== null && net < -thr) statusKey = "discharging";
      if (this._els.status) {
        this._els.status.className = `pill s-${statusKey}`;
        this._els.statusTxt.textContent = t(h, statusKey);
      }

      // Title
      if (this._els.title) {
        this._els.title.textContent =
          c.name ||
          (h.states[c.soc_entity] && h.states[c.soc_entity].attributes.friendly_name) ||
          t(h, "battery");
      }

      const low = soc !== null && soc <= c.low_soc;
      const warn = soc !== null && soc <= c.low_soc * 2 && !low;
      const level = low ? "crit" : warn ? "warn" : "ok";

      // Big SoC number
      if (this._els.soc) {
        this._els.soc.innerHTML =
          soc === null
            ? "—"
            : `${low ? svgIcon("alert", "warn-ic") : ""}${Math.round(soc)}<i>%</i>`;
        this._els.soc.className = `soc l-${level}`;
      }

      // Live IN / OUT power
      if (this._els.power) {
        if (net !== null && Math.abs(net) > thr) {
          const up = net > 0;
          const label = c.power_label || (up ? t(h, "power_in") : t(h, "power_out"));
          this._els.power.innerHTML =
            `${svgIcon(up ? "down" : "up")}<span class="p-lab">${label}</span>` +
            `<span class="p-val">${fmtPower(h, Math.abs(net))}</span>`;
          this._els.power.className = `power show ${up ? "p-in" : "p-out"}`;
        } else {
          this._els.power.innerHTML = "";
          this._els.power.className = "power";
        }
      }

      // Vessel (liquid)
      if (this._els.svg) this._updateVessel(soc, net, level);

      // Alerts
      if (c.show_alerts && this._els.alerts) this._updateAlerts(soc, socAvailable);
    }

    _updateAlerts(soc, socAvailable) {
      const c = this._config;
      const h = this._hass;
      const box = this._els.alerts;
      const alerts = [];

      if (c.connectivity_entity) {
        const st = h.states[c.connectivity_entity];
        if (st && ["off", "unavailable", "unknown"].includes(st.state)) {
          alerts.push({ icon: "alert", key: "alert_offline", sev: "crit" });
        }
      }
      if (c.fault_entity) {
        const st = h.states[c.fault_entity];
        if (st && !["off", "ok", "none", "unavailable", "unknown"].includes(st.state)) {
          alerts.push({ icon: "alert", key: "alert_fault", sev: "crit" });
        }
      }
      const temp = num(h, c.temp_entity);
      if (temp !== null && temp >= c.alert_temp_max) {
        alerts.push({ icon: "thermo", key: "alert_hot", sev: "warn" });
      } else if (temp !== null && temp <= 0 && soc !== null && soc < 100) {
        alerts.push({ icon: "thermo", key: "alert_cold", sev: "warn" });
      }
      if (soc !== null && soc <= c.low_soc) {
        alerts.push({ icon: "alert", key: "alert_low", sev: "warn" });
      }
      if (!socAvailable) alerts.push({ icon: "alert", key: "alert_offline", sev: "crit" });

      const order = { crit: 0, warn: 1 };
      alerts.sort((a, b) => order[a.sev] - order[b.sev]);
      box.innerHTML = alerts
        .slice(0, 2)
        .map((a) => `<div class="alert a-${a.sev}">${svgIcon(a.icon)}<span>${t(h, a.key)}</span></div>`)
        .join("");
    }

    /* ------------------------------ history ------------------------------ */
    _startHistory() {
      this._stopHistory();
      const c = this._config;
      if (c.compact || !c.show_history || !this._els.histLine) return;
      this._fetchHistory();
      this._histTimer = setInterval(() => this._fetchHistory(), 5 * 60 * 1000);
    }

    _stopHistory() {
      if (this._histTimer) {
        clearInterval(this._histTimer);
        this._histTimer = null;
      }
    }

    async _fetchHistory() {
      const c = this._config;
      const h = this._hass;
      if (!h || !this._els.histLine) return;
      try {
        const end = new Date();
        const start = new Date(end.getTime() - (c.history_hours || 24) * 3600 * 1000);
        const res = await h.callWS({
          type: "history/history_during_period",
          start_time: start.toISOString(),
          end_time: end.toISOString(),
          entity_ids: [c.soc_entity],
          minimal_response: true,
          no_attributes: true,
        });
        const arr = res && res[c.soc_entity];
        if (!arr || !arr.length) return;
        const pts = arr
          .map((p) => {
            const ts =
              p.lu != null
                ? p.lu * 1000
                : p.last_changed
                  ? Date.parse(p.last_changed)
                  : p.last_updated
                    ? Date.parse(p.last_updated)
                    : 0;
            const v = parseFloat(p.s != null ? p.s : p.state);
            return { t: ts, v };
          })
          .filter((p) => Number.isFinite(p.v) && p.t);
        if (!pts.length) return;
        this._histData = { start: start.getTime(), end: end.getTime(), pts };
        this._drawHistory();
      } catch (_e) {
        const sec = this.shadowRoot.querySelector(".history");
        if (sec) sec.style.display = "none";
      }
    }

    _drawHistory() {
      const d = this._histData;
      const e = this._els;
      if (!d || !d.pts.length || !e.histLine) return;
      const W = 100,
        H = 32,
        pad = 1.5;
      const span = Math.max(1, d.end - d.start);
      const x = (ts) => ((ts - d.start) / span) * W;
      const y = (v) => H - pad - (Math.max(0, Math.min(100, v)) / 100) * (H - 2 * pad);
      // Step line: SoC holds its value between samples
      let line = "";
      d.pts.forEach((p, i) => {
        const px = x(p.t).toFixed(2);
        const py = y(p.v).toFixed(2);
        line += i === 0 ? `M ${px} ${py}` : ` H ${px} V ${py}`;
      });
      const last = d.pts[d.pts.length - 1];
      const firstX = x(d.pts[0].t).toFixed(2);
      const endX = x(d.end).toFixed(2);
      line += ` H ${endX}`;
      e.histLine.setAttribute("d", line);
      if (e.histArea) e.histArea.setAttribute("d", `${line} L ${endX} ${H} L ${firstX} ${H} Z`);
      if (e.histNow) e.histNow.textContent = `${Math.round(last.v)} %`;
    }

    /* ------------------------------ vessel ------------------------------ */
    _updateVessel(soc, net, level) {
      const e = this._els;
      // Target water level (viewBox units, 0 = top / 100 = bottom).
      const pct = soc === null ? 0 : Math.max(0, Math.min(100, soc));
      this._levelTarget = 100 - pct;
      if (this._levelDisp == null) this._levelDisp = this._levelTarget;
      if (e.svg) e.svg.style.setProperty("--water", `var(--zdc-l-${level})`);
      // Wave liveliness scales with throughput (calm at idle, brisk under power).
      const flow = Math.abs(net || 0);
      this._waveSpeed = Math.max(0.6, Math.min(2.2, 0.6 + flow / 900));
    }

    /* ---------- wave animation (3 layers of oscillating sampled points) ---------- */
    _startWaves() {
      this._stopWaves();
      if (!this._els.wv || !this._els.wv[0]) return;
      // Low spatial frequencies → long, gentle swells (freq = waves across width).
      this._waves = [
        { freq: 0.5, dur: 4.5, dy: 0, amp: 3.4, ampTo: 4.4, ampDur: 3.0 }, // front (opaque)
        { freq: 1.0, dur: 3.6, dy: -1.5, amp: 2.4, ampTo: 3.4, ampDur: 3.6 }, // mid
        { freq: 0.8, dur: 5.2, dy: -2.5, amp: 2.0, ampTo: 3.0, ampDur: 4.0 }, // back
      ];
      this._waveSpeed = this._waveSpeed || 0.8;
      const reduced =
        typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reduced) {
        this._drawWaves(0);
        return;
      }
      this._t0 = performance.now();
      let last = 0;
      const loop = (now) => {
        this._raf = requestAnimationFrame(loop);
        if (now - last < 33) return; // ~30 fps
        last = now;
        this._drawWaves((now - this._t0) / 1000);
      };
      this._raf = requestAnimationFrame(loop);
    }

    _stopWaves() {
      if (this._raf) {
        cancelAnimationFrame(this._raf);
        this._raf = null;
      }
    }

    _drawWaves(time) {
      const e = this._els;
      if (!e.wv || !e.wv[0] || !this._waves) return;
      // Ease the displayed level toward the target for a smooth rise/fall.
      if (this._levelDisp == null) this._levelDisp = this._levelTarget || 0;
      this._levelDisp += ((this._levelTarget || 0) - this._levelDisp) * 0.08;
      const yl = this._levelDisp;
      const tt = time * (this._waveSpeed || 1);
      const SEG = 40;
      const TAU = Math.PI * 2;

      this._waves.forEach((w, wi) => {
        const path = e.wv[wi];
        if (!path) return;
        const period = 2 * w.dur;
        const breath = 0.5 * (1 - Math.cos((TAU * time) / (2 * w.ampDur)));
        const amp = w.amp + (w.ampTo - w.amp) * breath;
        let d = "";
        for (let i = 0; i <= SEG; i++) {
          const norm = i / SEG;
          const x = (norm * 100).toFixed(2);
          const y = (yl + w.dy + amp * Math.sin((TAU * tt) / period + norm * w.freq * TAU)).toFixed(2);
          d += (i === 0 ? "M" : "L") + ` ${x} ${y}`;
        }
        d += " L 100 100 L 0 100 Z";
        path.setAttribute("d", d);
      });
    }

    /* ------------------------------ styles ------------------------------ */
    _styles() {
      return `
        /* Green frame around the whole card, drawn on the host so it always
           closes around the card whatever the dashboard column width. */
        :host {
          display: block;
          box-sizing: border-box;
          border: 2px solid var(--zdc-batt);
          border-radius: var(--ha-card-border-radius, 12px);
        }
        *, *::before, *::after { box-sizing: border-box; }
        :host {
          --zdc-batt: var(--zendure-battery-color, var(--primary-color, #12a150));
          --zdc-home: var(--zendure-home-color, #d55181);
          --zdc-crit: #e5484d;
          --zdc-l-ok:   var(--zendure-battery-color, #12a150);
          --zdc-l-warn: #eda100;
          --zdc-l-crit: #e5484d;
          --zdc-card-bg: var(--ha-card-background, var(--card-background-color, #fff));
        }
        :host([dark]) {
          --zdc-l-ok:   var(--zendure-battery-color, #2bbd6d);
          --zdc-l-warn: #f5b13a;
          --zdc-l-crit: #f0595e;
        }
        ha-card {
          overflow: hidden; border-radius: var(--ha-card-border-radius, 12px);
        }
        .card {
          padding: 16px;
          color: var(--primary-text-color);
          display: flex; flex-direction: column; gap: 14px;
          /* Layout follows the CARD width, not the screen width. */
          container: sbc / inline-size;
        }
        .card.compact { gap: 10px; padding: 12px 14px; }
        .ic { width: 20px; height: 20px; fill: currentColor; flex: none; }

        /* ---------------- header: name then status pill ---------------- */
        header {
          display: flex; flex-direction: column; align-items: flex-start; gap: 6px;
        }
        .title {
          font-size: 1.05rem; font-weight: 600; letter-spacing: .2px;
          white-space: normal; overflow-wrap: anywhere;
        }
        .pill {
          display: inline-flex; align-items: center; gap: 6px; align-self: flex-start;
          font-size: .78rem; font-weight: 500;
          padding: 4px 10px; border-radius: 999px;
          background: color-mix(in srgb, currentColor 7%, transparent);
          color: var(--secondary-text-color);
        }
        .pill .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; opacity: .5; }
        .pill.s-charging { color: var(--zdc-batt); background: color-mix(in srgb, var(--zdc-batt) 12%, transparent); }
        .pill.s-charging .dot { background: var(--zdc-batt); opacity: 1; }
        .pill.s-discharging { color: var(--zdc-home); background: color-mix(in srgb, var(--zdc-home) 14%, transparent); }
        .pill.s-discharging .dot { background: var(--zdc-home); opacity: 1; }
        .pill.s-unavailable { color: var(--zdc-crit); background: color-mix(in srgb, var(--zdc-crit) 12%, transparent); }
        .pill.s-unavailable .dot { background: var(--zdc-crit); opacity: 1; }
        .pill-txt { line-height: 1; }

        /* ---------------- hero : battery vessel ---------------- */
        .hero {
          display: flex; flex-direction: column; align-items: center; gap: 12px;
          padding: 4px; min-width: 0;
        }
        /* Battery vessel — HTML/CSS liquid with ellipse waves.
           .v-cell keeps overflow:hidden so the liquid stays inside the rounded body.
           Sizes are FLUID: they follow the card width (cqw = 1% of the card),
           so the battery shrinks smoothly in a 200 px column as well as in a
           wide one — no hard jump between breakpoints. The plain px value is
           kept first as a fallback for browsers without container query units. */
        .vessel { position: relative; width: 104px; height: 168px; flex: none; }
        .vessel {
          width: clamp(58px, 34cqw, 110px);
          height: calc(clamp(58px, 34cqw, 110px) * 1.615);
        }
        .v-cap {
          position: absolute; top: 0; left: 50%; transform: translateX(-50%);
          width: 33%; height: 9px; border-radius: 4px 4px 0 0;
          background: color-mix(in srgb, currentColor 20%, transparent);
        }
        .v-cap { height: clamp(6px, 3.4cqw, 9px); }
        .v-cell {
          position: absolute; top: 9px; left: 0; right: 0; bottom: 0;
          border: 3px solid color-mix(in srgb, currentColor 22%, transparent);
          border-radius: 20px; overflow: hidden;
          background: color-mix(in srgb, currentColor 6%, transparent);
        }
        .v-cell {
          border-width: clamp(2px, 1.05cqw, 3px);
          border-radius: clamp(12px, 6cqw, 20px);
          top: clamp(6px, 3.4cqw, 9px);
        }
        .v-svg { position: absolute; inset: 0; width: 100%; height: 100%; }
        .v-wv { transition: fill .5s; }
        .v-wv-a { fill: var(--water, var(--zdc-l-ok)); fill-opacity: .95; }
        .v-wv-b { fill: color-mix(in srgb, #fff 32%, var(--water, var(--zdc-l-ok))); fill-opacity: .55; }
        .v-wv-c { fill: color-mix(in srgb, #fff 58%, var(--water, var(--zdc-l-ok))); fill-opacity: .45; }
        .v-shine {
          position: absolute; top: 12px; left: 13px; width: 11px; height: 58%;
          border-radius: 8px; background: #fff; opacity: .10; pointer-events: none;
        }
        .v-shine {
          top: clamp(8px, 4.6cqw, 14px); left: clamp(8px, 4.4cqw, 13px);
          width: clamp(6px, 3.4cqw, 11px);
        }

        .hero-info {
          display: flex; flex-direction: column; align-items: center; gap: 4px;
          min-width: 0; text-align: center;
        }
        .soc {
          font-size: 2.9rem; font-weight: 700; line-height: .95;
          display: inline-flex; align-items: flex-start;
          font-variant-numeric: tabular-nums; color: var(--primary-text-color);
        }
        .soc { font-size: clamp(1.55rem, 9.4cqw, 2.9rem); }
        .soc i {
          font-style: normal; font-size: 1.1rem; font-weight: 600;
          color: var(--secondary-text-color); margin-left: 2px; margin-top: .28em;
        }
        .soc.l-warn { color: var(--zdc-l-warn); }
        .soc.l-crit { color: var(--zdc-l-crit); }
        .soc .warn-ic { width: 22px; height: 22px; color: var(--zdc-l-crit); align-self: center; margin-right: 5px; }
        .power {
          display: none; align-items: center; gap: 6px;
          font-size: .95rem; font-weight: 700; font-variant-numeric: tabular-nums;
          margin-top: 4px;
        }
        .power.show { display: inline-flex; }
        .power .ic { width: 16px; height: 16px; }
        .power.p-in { color: var(--zdc-l-ok); }
        .power.p-out { color: var(--zdc-home); }
        .power .p-lab {
          font-size: .7rem; font-weight: 600; letter-spacing: .06em; text-transform: uppercase;
          color: var(--secondary-text-color);
        }

        /* ---------------- alerts ----------------
           Placed under the hero and sized to their text: never a full-width
           banner running to the right edge of the card. */
        .alerts:empty { display: none; }
        .alerts {
          display: flex; flex-direction: column; gap: 6px;
          align-self: flex-start; max-width: 100%;
        }
        .alert {
          display: inline-flex; align-items: center; gap: 8px;
          width: fit-content; max-width: 100%;
          padding: 6px 10px; border-radius: 10px;
          font-size: .82rem; font-weight: 600;
        }
        .alert .ic { width: 17px; height: 17px; flex: none; }
        .alert.a-crit { background: color-mix(in srgb, var(--zdc-l-crit) 16%, transparent); color: var(--zdc-l-crit); }
        .alert.a-warn { background: color-mix(in srgb, var(--zdc-l-warn) 18%, transparent); color: var(--zdc-l-warn); }

        /* ---------------- 24 h history ---------------- */
        .history { display: flex; flex-direction: column; gap: 4px; }
        .hist-head {
          display: flex; justify-content: space-between; align-items: baseline;
          font-size: .72rem; color: var(--secondary-text-color);
        }
        .hist-now { font-weight: 700; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
        .hist-svg { width: 100%; height: 46px; display: block; }
        .hist-line { fill: none; stroke: var(--zdc-batt); stroke-width: 1.6; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
        .hist-area { fill: color-mix(in srgb, var(--zdc-batt) 16%, transparent); stroke: none; }

        /* ---------------- responsive ----------------
           The vessel, the percentage and the details scale FLUIDLY with the
           card width (cqw units above), so the tiers below only tune padding,
           gaps and type sizes. Viewport media queries remain as a fallback for
           browsers without container query support. */
        @container sbc (max-width: 380px) {
          .hero { gap: 10px; }
        }
        @container sbc (max-width: 280px) {
          .card { padding: 12px; gap: 10px; }
        }
        /* Three cards side by side: columns get down to ~200 px. */
        @container sbc (max-width: 230px) {
          .card { padding: 10px; gap: 8px; }
          .hero { gap: 8px; padding: 0; }
          .soc i { font-size: .85rem; }
          .power { font-size: .74rem; }
          .power .ic { width: 13px; height: 13px; }
          .hist-svg { height: 36px; }
          .hist-head { font-size: .72rem; }
        }
        @media (max-width: 480px) {
          .hero { gap: 10px; }
          .vessel { width: 84px; height: 136px; }
          .soc { font-size: 2.3rem; }
        }
        @media (max-width: 340px) {
          .card { padding: 12px; gap: 10px; }
          .vessel { width: 76px; height: 124px; }
          .soc { font-size: 2.2rem; }
        }
        @media (max-width: 260px) {
          .card { padding: 10px; gap: 8px; }
          .vessel { width: 62px; height: 104px; }
          .soc { font-size: 1.75rem; }
        }
      `;
    }

    disconnectedCallback() {
      this._stopWaves();
      this._stopHistory();
    }
  }

  /* ------------------------------------------------------------------ *
   *  Visual editor (minimal)                                           *
   * ------------------------------------------------------------------ */
  const EDIT_SCHEMA = [
    { name: "name", selector: { text: {} } },
    { name: "soc_entity", required: true, selector: { entity: { domain: "sensor" } } },
    { name: "charge_entity", selector: { entity: { domain: "sensor" } } },
    { name: "discharge_entity", selector: { entity: { domain: "sensor" } } },
    {
      type: "grid",
      columns: 2,
      schema: [
        { name: "invert_battery", selector: { boolean: {} } },
        { name: "compact", selector: { boolean: {} } },
        { name: "show_history", selector: { boolean: {} } },
        { name: "show_alerts", selector: { boolean: {} } },
      ],
    },
    { name: "power_label", selector: { text: {} } },
    { name: "history_hours", selector: { number: { min: 1, max: 168, mode: "slider" } } },
    { name: "low_soc", selector: { number: { min: 0, max: 100 } } },
    { name: "flow_threshold", selector: { number: { min: 0, max: 500 } } },
    { name: "alert_temp_max", selector: { number: { min: 0, max: 100 } } },
    { name: "connectivity_entity", selector: { entity: { domain: "binary_sensor" } } },
    { name: "temp_entity", selector: { entity: { domain: "sensor" } } },
    { name: "fault_entity", selector: { entity: { domain: "binary_sensor" } } },
  ];

  const EDIT_LABELS = {
    en: {
      name: "Name",
      soc_entity: "Battery level (SoC)",
      charge_entity: "Charge power (IN)",
      discharge_entity: "Discharge power (OUT)",
      invert_battery: "Invert battery power sign",
      compact: "Compact mode",
      show_history: "24 h battery-level graph",
      show_alerts: "Alerts banner",
      power_label: "Power label (empty = IN / OUT)",
      history_hours: "Graph window (hours)",
      low_soc: "Low battery threshold (%)",
      flow_threshold: "Idle power threshold (W)",
      alert_temp_max: "High temperature alert (°C)",
      connectivity_entity: "Connectivity sensor",
      temp_entity: "Temperature sensor",
      fault_entity: "Fault sensor",
    },
    fr: {
      name: "Nom",
      soc_entity: "Niveau de batterie (SoC)",
      charge_entity: "Puissance de charge (ENTRÉE)",
      discharge_entity: "Puissance de décharge (SORTIE)",
      invert_battery: "Inverser le signe de la puissance",
      compact: "Mode compact",
      show_history: "Graphe de niveau 24 h",
      show_alerts: "Bandeau d’alertes",
      power_label: "Libellé de puissance (vide = IN / OUT)",
      history_hours: "Fenêtre du graphe (heures)",
      low_soc: "Seuil batterie faible (%)",
      flow_threshold: "Seuil veille (W)",
      alert_temp_max: "Alerte température élevée (°C)",
      connectivity_entity: "Capteur de connectivité",
      temp_entity: "Capteur de température",
      fault_entity: "Capteur de défaut",
    },
  };

  class SimpleBatteryCardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._rendered = false;
    }

    setConfig(config) {
      this._config = { ...DEFAULTS, ...config };
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    get hass() {
      return this._hass;
    }

    _render() {
      if (!this._config) return;
      if (!this._rendered) {
        this.shadowRoot.innerHTML = `
          <style>
            :host { display: block; }
            ha-form { display: block; }
          </style>
          <ha-form></ha-form>
        `;
        this._form = this.shadowRoot.querySelector("ha-form");
        this._form.addEventListener("input", () => {
          const next = { ...this._config, ...(this._form.data || {}) };
          this._config = next;
          this.dispatchEvent(
            new CustomEvent("config-changed", {
              detail: { config: next },
              bubbles: true,
              composed: true,
            }),
          );
        });
        this._rendered = true;
      }
      const labels = EDIT_LABELS[langOf(this._hass)] || EDIT_LABELS.en;
      this._form.hass = this._hass;
      this._form.schema = EDIT_SCHEMA;
      this._form.data = { ...this._config };
      this._form.computeLabel = (schema) => labels[schema.name] || schema.name;
    }
  }

  customElements.define(CARD_TAG, SimpleBatteryCard);
  customElements.define(EDITOR_TAG, SimpleBatteryCardEditor);

  window.customCards = window.customCards || [];
  window.customCards.push({
    type: CARD_TAG,
    name: "Simple Battery Card",
    preview: true,
    description:
      "Lightweight battery card: animated vessel, name + status pill stacked, SoC, IN/OUT power, 24 h graph.",
    version: CARD_VERSION,
  });
})();

// Météo chantier: may the roof be worked on now, until when, hour by hour over the work day, and the next days. Open-Meteo, no key.
const START = 8, END = 17;                                   // the work day: 1 tile for each hour from 8h to 17h
const GUST = 50, WET_MM = 0.2, WET_P = 60, FROST = 1;        // the roof is closed from: gusts in km/h, rain in mm in the hour or its % chance, temperature in °C
const LOCALE = "fr-FR";

// from start.js, as they are
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o = {}) => Button({ action, args }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o })),
    quiet: (label, action, args, o = {}) => Button({ action, args }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o })),
    round: (icon, label, action, args, o = {}) => Button({ action, args }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));

const P = (light, dark) => ({ light, dark });
// 1 deep ground for each verdict, white ink on each. Clay tiles are the hours when the roof can be worked on.
const GROUND = { ok: P("#03642B", "#01421A"), rain: P("#1F4F8F", "#112F57"), snow: P("#3B3F8F", "#23265A"), frost: P("#3B3F8F", "#23265A"), wind: P("#9A3412", "#5E200A"), storm: P("#3D2B66", "#261A42") };
const INK = "#FFFFFF", GRAY = P("#FFFFFFC7", "#FFFFFFB8"), MUTED = P("#FFFFFFBF", "#FFFFFF9E"), ACCENT = "#EFDD71", CLAY = "#F2A27A", WEAK = "#FFFFFF47", PAST = "#FFFFFF1A";
const WORD = { ok: "Toit OK", rain: "Pluie", snow: "Neige", storm: "Orage", wind: "Vent fort", frost: "Gel" };
const LOW = { ok: "toit OK", rain: "pluie", snow: "neige", storm: "orage", wind: "vent fort", frost: "gel" };
const ICON = { rain: "drop", snow: "cloud-snow", storm: "lightning", wind: "wind", frost: "snowflake" };
const WORST = ["storm", "wind", "snow", "rain", "frost"];
const TILE = [["M", 0, 0], ["L", 1, 0], ["L", 1, 0.6], ["C", 1, 0.86, 0.78, 1, 0.5, 1], ["C", 0.22, 1, 0, 0.86, 0, 0.6], ["Z"]];   // a flat roof tile with a round foot
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const NUM = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });
const LINE = 16, SIDE = 44;   // 1 line of numbers under the tiles; the column that names each line

const hourOf = (ms, zone) => +formatOf("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(new Date(ms)) % 24;
const stateOf = (mm, p, g, c, t) => (c >= 95 ? "storm" : g >= GUST ? "wind" : mm >= WET_MM || p >= WET_P ? ((c >= 71 && c <= 77) || c === 85 || c === 86 ? "snow" : "rain") : t <= FROST ? "frost" : "ok");
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const speed = (ctx, kmh) => Math.round(ctx.units.system === "metric" ? kmh : kmh / 1.609);
const speedUnit = ctx => (ctx.units.system === "metric" ? "km/h" : "mph");
const water = (ctx, mm) => { const v = ctx.units.system === "us" ? mm / 25.4 : mm; return v >= 10 ? String(Math.round(v)) : NUM.format(Math.round(v * 10) / 10); };
const waterUnit = ctx => (ctx.units.system === "us" ? "in" : "mm");
const degrees = (ctx, c) => Math.round(ctx.units.temperature === "fahrenheit" ? c * 1.8 + 32 : c) + (ctx.units.temperature === "fahrenheit" ? " °F" : " °C");

// What the widget says now: the day in view (today until 17h, then tomorrow), the tile of now, the verdict and until when.
const view = ctx => {
  const w = ctx.state.w;
  if (!w || !w.days) return null;
  const today = dayOf(ctx.now, w.zone), hour = hourOf(ctx.now, w.zone), late = hour >= END, i = w.days.findIndex(d => d.day === today + (late ? 1 : 0));
  if (i < 0) return null;
  const hours = w.days[i].hours, now = !late && hour >= START ? hour - START : -1, from = Math.max(0, now), s = hours[from].s, ok = s === "ok";
  const turn = hours.find((x, j) => j > from && (x.s === "ok") !== ok), open = now < 0 ? "de " + START + "h à " + END + "h" : "jusqu'à " + END + "h";
  const until = turn ? (ok ? "jusqu'à " : "OK dès ") + turn.h + "h" : ok ? open : "aucun créneau";
  const line = turn ? (ok ? until + ", puis " + LOW[turn.s] : "toit " + until) : ok ? open : late ? "aucun créneau demain" : "aucun créneau aujourd'hui";
  return { today, hours, now, s, until, line, when: late ? "Demain" : now < 0 ? "Aujourd'hui" : "Maintenant", place: w.place, rest: w.days.slice(i + 1), gust: Math.max(...hours.slice(from).map(x => x.g)) };
};
// A later day in 1 row: its word and the value that explains it.
const sumUp = (ctx, d) => {
  const okN = d.hours.filter(x => x.s === "ok").length, main = WORST.map(s => [s, d.hours.filter(x => x.s === s).length]).filter(e => e[1]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "ok";
  const word = okN === d.hours.length ? WORD.ok : okN ? okN + " h OK" : WORD[main];
  const value = main === "frost" ? degrees(ctx, Math.min(...d.hours.map(x => x.t))) : main === "ok" || main === "wind" ? speed(ctx, Math.max(...d.hours.map(x => x.g))) + " " + speedUnit(ctx) : water(ctx, d.hours.reduce((a, x) => a + x.mm, 0)) + " " + waterUnit(ctx);
  return { word, value };
};

widget = {
  layout: 2,
  initialState: { w: null },
  refreshMinutes: 30,
  async load(ctx) {
    let here;
    try { here = await location.current({ maxAge: 900, place: true }); } catch (e) { if (!ctx.state.w) throw e; ctx.state.w = null; return; }
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + here.latitude.toFixed(2) + "&longitude=" + here.longitude.toFixed(2)
      + "&hourly=temperature_2m,precipitation,precipitation_probability,weather_code,wind_gusts_10m&forecast_days=8&timezone=auto&timeformat=unixtime");
    if (!r.ok) throw new Error("HTTP " + r.status + " for the forecast: " + (await r.text()).slice(0, 200));
    const d = await r.json(), h = d.hourly, zone = d.timezone, days = [];
    h.time.forEach((t, i) => {
      const hour = hourOf(t * 1000, zone), j = i + 1;   // the rain, its chance and the gusts of the hour [hour, hour + 1) stand at its end
      if (hour < START || hour >= END || j >= h.time.length) return;
      const day = dayOf(t * 1000, zone), mm = h.precipitation[j] ?? 0, g = h.wind_gusts_10m[j] ?? 0, temp = Math.min(h.temperature_2m[i] ?? 99, h.temperature_2m[j] ?? 99);
      let row = days.find(x => x.day === day);
      if (!row) days.push(row = { day, hours: [] });
      row.hours.push({ h: hour, s: stateOf(mm, h.precipitation_probability[j] ?? 0, g, h.weather_code[j] ?? 0, temp), mm: Math.round(mm * 10) / 10, g: Math.round(g), t: Math.round(temp * 10) / 10 });
    });
    ctx.state.w = { zone, at: ctx.now, place: here.place?.city ?? here.place?.name ?? "", days: days.filter(x => x.hours.length === END - START) };
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  timeline(ctx) { const next = Math.ceil((ctx.now + 1000) / 3600000) * 3600000; return Array.from({ length: 6 }, (_, i) => ({ at: next + i * 3600000, state: {} })); },   // the tile of now moves on, and at 17h the view turns to tomorrow
  render(ctx) {
    const f = ctx.family, v = view(ctx), CW = ctx.width - 40, CH = ctx.height - 40;
    const S = system({ ground: GROUND[v ? v.s : "ok"], ink: INK, gray: GRAY, accent: ACCENT, muted: MUTED }), { t, second } = S, root = { ...S.root, spacing: 0, align: "leading" };
    const hours = v ? v.hours : Array.from({ length: END - START }, (_, j) => ({ h: START + j, s: null, g: 0, mm: 0 })), now = v ? v.now : -1;
    const label = v ? v.when + (v.place ? " · " + v.place : "") : "Chantier", word = v ? WORD[v.s] : "En attente", line = v ? v.line : "de la météo";
    // The motif: 1 roof tile for each hour of the work day. Clay: the roof can be worked on. Pale with its sign: rain, wind, frost. Faint: the hour is past.
    const ridge = (width, tileH, gap, under) => { const tw = (width - gap * (hours.length - 1)) / hours.length;
      return HStack({ spacing: gap, align: "top" }, hours.map((x, j) => VStack({ spacing: 3, width: tw },
        ZStack({ width: tw, height: tileH, label: x.s ? WORD[x.s] : "En attente" }, draw(TILE, tw, tileH, { fill: !x.s ? WEAK : j < now ? PAST : x.s === "ok" ? CLAY : WEAK }),
          under && x.s && x.s !== "ok" && j >= now ? Icon(ICON[x.s], { font: tileH >= 30 ? 17 : 13, color: INK, offset: { y: -tileH * 0.08 } }) : null),
        under ? under(x, j) : Capsule({ fill: ACCENT, width: tw * 0.7, height: 3, hidden: j !== now })))); };
    // Under each tile its hour, then the numbers of that hour: the gusts, and the rain from large on. What closes the roof is in bold.
    const hourText = (x, j) => t(x.h, 13, j === now ? "semibold" : "regular", { color: j === now ? ACCENT : MUTED, fixedSize: true, monospacedDigit: true, height: LINE });
    const gusts = { icon: Icon("wind", { font: 13, color: MUTED, label: "Rafales" }), unit: speedUnit(ctx),
      cell: (x, j) => t(x.s ? speed(ctx, x.g) : "–", 13, x.s && x.g >= GUST ? "bold" : "regular", { color: j < now ? MUTED : INK, monospacedDigit: true, fixedSize: true, height: LINE }) };
    const rain = { icon: Icon("drop", { font: 13, color: MUTED, label: "Pluie" }), unit: waterUnit(ctx),
      cell: (x, j) => { const wet = x.s && x.mm >= WET_MM; return t(x.s ? water(ctx, x.mm) : "–", 13, wet ? "bold" : "regular", { color: wet && j >= now ? INK : GRAY, monospacedDigit: true, fixedSize: true, height: LINE }); } };
    // A column at the left names each line: the hours, the gusts in km/h, the rain in mm.
    const board = (tileH, lines, pitch, width = CW) => HStack({ spacing: 4, align: "bottom" },
      VStack({ align: "leading", spacing: pitch, width: SIDE }, HStack({ height: LINE }, Icon("clock", { font: 13, color: MUTED, label: "Heure" })),
        lines.map(r => HStack({ spacing: 2, height: LINE }, r.icon, t(r.unit, 13, "regular", { color: MUTED, fixedSize: true })))),
      ridge(width - SIDE - 4, tileH, 4, (x, j) => VStack({ spacing: pitch }, hourText(x, j), lines.map(r => r.cell(x, j)))));
    const head = VStack({ align: "leading", spacing: 4, ...LEFT }, S.hero(label, word, 28), second(line, 15, LEFT)), again = S.round("arrow-clockwise", "Actualiser", "refresh", {}, { frameAlign: "topTrailing" });
    const top = HStack({ align: "top", spacing: 8, ...LEFT }, head, again);
    const name = d => (v && d.day === v.today + 1 ? "Demain" : cap(sayDay(d.day, LOCALE, { weekday: "short", day: "numeric" })));
    const row = (d, h) => { const o = sumUp(ctx, d);
      return HStack({ spacing: 8, height: h, maxWidth: "infinity" }, t(name(d), 13, "semibold", { width: 60, frameAlign: "leading" }),
        HStack({ spacing: 2, label: "Heures de 8h à 17h" }, d.hours.map(x => draw(TILE, 7, 12, { fill: x.s === "ok" ? CLAY : WEAK }))),
        t(o.word, 13, "regular", LEFT), second(o.value, 13, { width: 58, frameAlign: "trailing", monospacedDigit: true })); };
    const days = (h, pad) => (v && v.rest.length ? List({ id: "days", spacing: 0 }, Header({ height: 32, padding: { trailing: pad ? 40 : 0 } }, t("Prochains jours", 15, "semibold", { ...LEFT, minScale: 0.9 })), v.rest.map(d => row(d, h)))
      : VStack({ align: "leading", spacing: 6, ...FULL, frameAlign: "topLeading" }, t("Prochains jours", 15, "semibold"), second("dès que la prévision arrive", 15)));
    if (f === "small") return VStack(root, VStack({ align: "leading", spacing: 2, ...LEFT }, second(v ? v.when : "Chantier", 15), t(word, 17, "bold", { accentable: true })),
      Spacer({ height: 4 }), second(v ? v.until : line, 15, LEFT), Spacer({ minLength: 0 }), ridge(CW, 22, 3, null), Spacer({ height: 4 }),
      HStack(t(START + "h", 13, "regular", { color: MUTED }), Spacer({ minLength: 0 }), t(END + "h", 13, "regular", { color: MUTED })));
    // Medium and large: the verdict with its line beside it, then the tiles with the gusts of each hour (medium has no room for the rain).
    const side = HStack({ align: "top", spacing: 8, ...LEFT },
      VStack({ align: "leading", spacing: 2, ...LEFT }, second(label, 15, LEFT), HStack({ spacing: 10, ...LEFT }, t(word, 28, "bold", { contentTransition: "numericText", accentable: true, fixedSize: true }), second(line, 13, { lineLimit: 2, ...LEFT }))), again);
    if (f === "medium") return VStack(root, side, Spacer({ minLength: 0 }), board(20, [gusts], 4));
    if (f === "extraWide") { const half = (CW - 32) / 2;
      return HStack({ ...S.root, spacing: 32, align: "top" }, VStack({ width: half, maxHeight: "infinity", spacing: 0, align: "leading" }, head, Spacer({ minLength: 16 }), board(48, [gusts, rain], 8, half)),
        ZStack({ align: "topTrailing", ...FULL }, days(Math.floor((CH - 32) / 7), true), again)); }
    if (f === "large") return VStack(root, side, Spacer({ height: 8 }), board(24, [gusts, rain], 4), Spacer({ height: 8 }), days(Math.floor((CH - 55 - 8 - 83 - 8 - 32) / 4)));
    return VStack(root, top, Spacer({ height: 16 }), board(40, [gusts, rain], 8), Spacer({ height: 16 }), days(Math.floor((CH - 76 - 16 - 107 - 16 - 32) / 7)));
  },
  lockScreen: {
    circular: ctx => { const v = view(ctx); return VStack({ spacing: 2 }, Icon(v && v.s !== "ok" ? ICON[v.s] : "house", { font: 20 }), Text(!v ? "–" : v.s === "ok" ? "OK" : WORD[v.s], { font: 13, weight: "semibold", lineLimit: 1, minScale: 0.6 })); },
    rectangular: ctx => { const v = view(ctx);
      return VStack({ align: "leading", spacing: 0, ...LEFT }, Text(v ? (v.when === "Demain" ? "Demain · " : "") + WORD[v.s] : "Météo du toit", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6 }),
        Text(v ? v.until : "En attente", { font: 15, lineLimit: 1 }), Text(v ? "Rafales " + speed(ctx, v.gust) + " " + speedUnit(ctx) : "de la prévision", { font: 15, lineLimit: 1, color: "secondary" })); },
    inline: ctx => { const v = view(ctx); return Text(!v ? "Météo du toit" : v.when === "Demain" ? "Demain : " + WORD[v.s] : WORD[v.s] + ", " + v.until, { lineLimit: 1 }); },
  },
  extraWide: ctx => widget.render(ctx),
};

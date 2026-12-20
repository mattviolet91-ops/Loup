// Mon activité: what is still to collect, the overdue invoices to chase, the quotes awaiting an answer and today's agenda,
// from the person's own invoicing app. A scheduled task reads it each morning and publishes data.json: the widget only reads that file.
const LOCALE = "fr-FR", APP = /^https:\/\/test\.matts-couverture\.fr\//, RELANCES = "https://test.matts-couverture.fr/relances";

// from start.js, as they are
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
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
const count = (n, one, many = one + "s") => n + " " + (+n === 1 ? one : many);
const nb = (n, one, many = one + "s") => n + " " + (+n <= 1 ? one : many);   // French: 0 and 1 take the singular

const P = (light, dark) => ({ light, dark });
// Deep navy, white ink, amber for what is late or ends soon, coral from 30 days late on.
const GROUND = P("#16233F", "#0E1729"), INK = "#FFFFFF", GRAY = P("#FFFFFFC7", "#FFFFFFB8"), MUTED = P("#FFFFFFBF", "#FFFFFF9E");
const ACCENT = "#FFC46B", LATE = "#FF8A7A", TRACK = "#FFFFFF26";
const S = system({ ground: GROUND, ink: INK, gray: GRAY, accent: ACCENT, muted: MUTED }), { t, second } = S;
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const EUR = new Intl.NumberFormat(LOCALE, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }), SHORT = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 });
const euros = c => EUR.format(Math.round(c / 100));
const kEuros = c => (Math.abs(c) < 100000 ? euros(c) : SHORT.format(Math.round(c / 100)) + "€");   // "10,3 k€" where room is short
const link = (url, node) => (url ? Link(url, node) : node);
const short = day => sayDay(day, LOCALE, { day: "numeric", month: "short" });

// The motif: 1 bar for each overdue invoice, its length the days late (full at 30 days, when it turns coral).
const bar = (days, w, h = 8) => ZStack({ align: "leading", width: w, height: h }, Capsule({ fill: TRACK, width: w, height: h }),
  days > 0 ? Capsule({ fill: days >= 30 ? LATE : ACCENT, width: Math.max(h, Math.min(1, days / 30) * w), height: h }) : null);
const tone = days => (days >= 30 ? LATE : ACCENT);
// The overdue invoices as a coral mark with their count, under the total; calm words when there is none.
const lateMark = (n, z, lines = 1) => { const fit = lines === 1 ? { minScale: 0.8 } : {};
  return n > 0 ? HStack({ align: "top", spacing: 4, ...LEFT }, Icon("warning", { font: z, style: "fill", color: LATE }), t(count(n, "facture") + " en retard", z, "semibold", { color: LATE, lineLimit: lines, ...fit, ...LEFT }))
    : second("aucun retard", z, { lineLimit: lines, ...fit, ...LEFT }); };
// When a quote ends: amber in its last 7 days, coral once it is over.
const ends = (x, today, small) => { const day = dayOf(x.until), left = day - today;
  if (isNaN(day)) return [small ? "devis en attente" : "Devis en attente", GRAY];
  if (left < 0) return [small ? "devis expiré" : "Devis expiré depuis le " + short(day), LATE];
  if (left <= 7) return [(small ? "" : "Devis · ") + "expire " + (left === 0 ? "ce soir" : left === 1 ? "demain" : "dans " + left + " j"), ACCENT];
  return [(small ? "devis · " : "Devis valable jusqu'au ") + short(day), GRAY]; };
const lateRow = (x, h, w) => link(x.url, VStack({ align: "leading", spacing: 6, height: h, ...LEFT },
  t(x.client || x.number, 13, "semibold", { ...LEFT, privacy: true }),
  HStack({ spacing: 8, ...LEFT }, bar(x.days, w), second(x.days + " j de retard", 13, { fixedSize: true, color: tone(x.days) }), Spacer({ minLength: 0 }),
    t(euros(x.amount), 13, "semibold", { fixedSize: true, monospacedDigit: true, privacy: true }))));
const quoteRow = (x, h, today) => { const [end, color] = ends(x, today, false);
  return link(x.url, VStack({ align: "leading", spacing: 6, height: h, ...LEFT }, t(x.client || x.number, 13, "semibold", { ...LEFT, privacy: true }),
    HStack({ spacing: 8, ...LEFT }, second(end, 13, { color, ...LEFT }), t(euros(x.amount), 13, "semibold", { fixedSize: true, monospacedDigit: true, privacy: true })))); };
// Today's agenda: the start time leads the row ("jour 2/3" for a site that began before today).
const agendaRow = (x, h) => { const time = x.time.split(" – ")[0], more = [x.what ? x.client : "", x.place, x.done ? "fait" : ""].filter(Boolean).join(" · ");
  return link(x.url, VStack({ align: "leading", spacing: 6, height: h, ...LEFT }, t((time ? time + " · " : "") + (x.what || x.client || "Rendez-vous"), 13, "semibold", { ...LEFT, color: x.done ? MUTED : INK }),
    more ? second(more, 13, { ...LEFT, privacy: true }) : null)); };

widget = {
  layout: 2,
  initialState: { at: 0, tocollect: 0, latecount: 0, lateamount: 0, quotecount: 0, quoteamount: 0, collected: 0, money: [], agenda: [] },
  refreshMinutes: 30,
  // The iPhone puts the newest data.json into the storage under "data", also with the app closed, then runs load(). A run can write less than the sample: each level is tested.
  async load(ctx) {
    const d = storage.get("data", null), s = ctx.state, at = d && typeof d.at === "string" ? Date.parse(d.at) : NaN;
    const num = v => (typeof v === "number" && isFinite(v) ? Math.round(v) : 0), txt = v => (typeof v === "string" ? v.trim() : ""), url = v => (typeof v === "string" && APP.test(v) ? v : "");
    const rows = (v, n, map) => (Array.isArray(v) ? v.filter(x => x && typeof x === "object").slice(0, n).map(map) : []);
    s.at = isNaN(at) ? 0 : at;
    for (const k of ["tocollect", "latecount", "lateamount", "quotecount", "quoteamount", "collected"]) s[k] = num(d && d[k]);
    // money: the overdue invoices ("late"), then the quotes awaiting an answer ("quote"), in the order of the app.
    s.money = rows(d && d.money, 20, x => ({ kind: x.kind === "quote" ? "quote" : "late", client: txt(x.client), number: txt(x.number), amount: num(x.amount), days: Math.max(0, num(x.days)), until: txt(x.until), url: url(x.url) }));
    s.agenda = rows(d && d.agenda, 10, x => ({ time: txt(x.time), what: txt(x.what), client: txt(x.client), place: txt(x.place), done: x.done === true, url: url(x.url) }));
  },
  render(ctx) {
    const s = ctx.state, f = ctx.family, CW = ctx.width - 40, CH = ctx.height - 40, zone = ctx.timeZone, today = dayOf(ctx.now, zone);
    const none = !s.at, old = s.at > 0 && ctx.now - s.at > 2 * DAY, fresh = s.at > 0 && dayOf(s.at, zone) === today, root = { ...S.root, spacing: 0, align: "leading" };
    const total = none ? "—" : euros(s.tocollect), barW = w => Math.max(40, w - 200);
    // After 2 missed mornings the label says how old the figures are; iOS counts it itself.
    const ago = z => Text({ date: s.at, style: "relative", font: z, color: GRAY, lineLimit: 1 }), age = z => HStack({ spacing: 0, ...LEFT }, second("Chiffres d'il y a ", z, { fixedSize: true }), ago(z));
    // The hero: what is to collect, the overdue invoices under it; beside it what came in this month, and a button that opens the page Relances of the app.
    const relancer = Link(RELANCES, HStack({ clip: "capsule", height: 32, padding: { horizontal: 12 }, border: { color: { color: INK, opacity: 0.2 }, width: 1 } }, t("Relancer", 15, "semibold")));
    const heroRow = () => HStack({ align: "top", spacing: 8, height: 80, ...LEFT },
      VStack({ align: "leading", spacing: 0, maxHeight: "infinity", ...LEFT }, old ? age(15) : second("À encaisser", 15, LEFT),
        t(total, total.length >= 9 ? 28 : 34, "bold", { contentTransition: "numericText", accentable: true, privacy: true }), Spacer({ minLength: 4 }),
        none ? second("chiffres vers 7 h", 13, LEFT) : lateMark(s.latecount, 13)),
      VStack({ align: "trailing", spacing: 0, maxHeight: "infinity" }, second("Reçu ce mois", 15, { fixedSize: true }), t(none ? "—" : euros(s.collected), 17, "semibold", { fixedSize: true, privacy: true }), Spacer({ minLength: 4 }), relancer));
    // Of what is to collect: the overdue part in coral, the rest still to come.
    // The 2 parts are rounded to the euro first, so that they add up to the total shown.
    const split = w => { const all = Math.round(Math.max(s.tocollect, 0) / 100), due = Math.min(Math.round(Math.max(s.lateamount, 0) / 100), all), share = all > 0 ? due / all : 0;
      return VStack({ align: "leading", spacing: 4, width: w }, ZStack({ align: "leading", width: w, height: 10 }, Capsule({ fill: TRACK, width: w, height: 10 }), due > 0 ? Capsule({ fill: LATE, width: Math.max(10, share * w), height: 10 }) : null),
        HStack({ width: w }, second((none ? "—" : EUR.format(due)) + " en retard", 13, { fixedSize: true, privacy: true }), Spacer({ minLength: 8 }), second((none ? "—" : EUR.format(all - due)) + " à venir", 13, { fixedSize: true, privacy: true }))); };
    // The other figures, as a small table: the quotes awaiting an answer and today's agenda.
    const table = w => VStack({ align: "leading", spacing: 6, width: w },
      HStack({ width: w }, second(nb(s.quotecount, "devis", "devis") + " en attente", 13, { fixedSize: true }), Spacer({ minLength: 8 }), t(none ? "—" : euros(s.quoteamount), 13, "semibold", { fixedSize: true, privacy: true })),
      HStack({ width: w }, second("Au planning aujourd'hui", 13, { fixedSize: true }), Spacer({ minLength: 8 }), t(!fresh ? "vers 7 h" : s.agenda.length ? nb(s.agenda.length, "élément") : "rien", 13, "semibold", { fixedSize: true })));
    const calm = (icon, words) => VStack({ align: "leading", spacing: 8, ...FULL, frameAlign: "topLeading", padding: { top: 4 } }, Icon(icon, { font: 28, style: "duotone", color: INK, fill: ACCENT }), second(words, 15, { ...LEFT, lineLimit: 2 }));
    // 1 List of what needs the person: today's agenda first, then the overdue invoices, then the quotes. Each row opens its page in the app.
    const items = (h, w) => [...(fresh ? s.agenda.map(x => agendaRow(x, h)) : []), ...s.money.map(x => (x.kind === "late" ? lateRow(x, h, barW(w)) : quoteRow(x, h, today)))];
    // Rows of 56 when all of them fit; else n rows a page, with room for the page buttons.
    const list = (room, n, w, head) => { const k = (fresh ? s.agenda.length : 0) + s.money.length;
      const h = head ? Math.floor((room - 32) / n) : k * 56 <= room ? 56 : Math.min(56, Math.floor((room - 24) / n)), rows = items(h, w);
      if (none) return calm("hourglass", "Vos chiffres arrivent chaque matin vers 7 h.");
      return rows.length ? List({ id: "rows", spacing: 0 }, head || null, rows) : calm("check-circle", "Rien à relancer : aucun retard, aucun devis en attente."); };
    // Small: page 1 holds the total to collect, with the overdue invoices that open the page Relances; the next pages each item, 1 a page.
    if (f === "small") { const h = ctx.height - 68, z = { ...LEFT, privacy: true }, page = (...kids) => VStack({ align: "leading", spacing: 4, height: h, ...LEFT }, kids);
      const sum = page(VStack({ align: "leading", spacing: 0, ...LEFT }, second("À encaisser", 13, LEFT), t(none ? "—" : kEuros(s.tocollect), 28, "bold", { contentTransition: "numericText", accentable: true, privacy: true })), Spacer({ minLength: 0 }),
        old ? VStack({ align: "leading", spacing: 0, ...LEFT }, second("Chiffres d'il y a", 13, LEFT), ago(13)) : none ? second("chiffres vers 7 h", 13, { lineLimit: 2, ...LEFT }) : s.latecount ? Link(RELANCES, lateMark(s.latecount, 13, 2)) : lateMark(0, 13, 2));
      const one = x => { const [end, color] = ends(x, today, true);
        return link(x.url, x.kind === "late" ? page(t(x.client || x.number, 13, "semibold", { ...z, lineLimit: 3 }), Spacer({ minLength: 0 }), bar(x.days, CW, 6), second(x.days + " j · " + euros(x.amount), 13, { ...z, lineLimit: 2, color: tone(x.days) }))
          : page(t(x.client || x.number, 13, "semibold", { ...z, lineLimit: 3 }), Spacer({ minLength: 0 }), second(end, 13, { ...LEFT, color }), t(euros(x.amount), 15, "semibold", z))); };
      const meet = x => link(x.url, page(t(x.time.split(" – ")[0] || "Aujourd'hui", 15, "semibold", LEFT), t(x.what || x.client || "Rendez-vous", 13, "regular", { ...LEFT, lineLimit: 2 }), Spacer({ minLength: 0 }), x.what && x.client ? second(x.client, 13, { ...z, lineLimit: 2 }) : null));
      return VStack({ ...root, padding: { horizontal: 4, bottom: 4 } }, List({ id: "rows", spacing: 0 }, Header({ height: 32 }, t("Suivi", 15, "semibold", { ...LEFT, minScale: 0.9 })), [sum, ...(fresh ? s.agenda.map(meet) : []), ...s.money.map(one)])); }
    // Medium: the title opens the page Relances, each row its invoice or quote.
    if (f === "medium") { const words = old ? age(15) : t(none ? "À encaisser" : total + " à encaisser", 15, "semibold", { ...LEFT, minScale: 0.9, privacy: true }), title = none ? words : Link(RELANCES, HStack({ height: 32, ...LEFT }, words));
      return VStack({ ...root, padding: { horizontal: 4, bottom: 4 } }, none || !items(47, CW).length ? [HStack({ height: 32, ...LEFT }, title), list(CH, 2, CW)] : list(CH + 4, 2, CW, Header({ height: 32 }, title))); }
    if (f === "extraWide") { const half = (CW - 32) / 2;
      return HStack({ ...S.root, spacing: 32, align: "top" }, VStack({ width: half, maxHeight: "infinity", spacing: 0, align: "leading" }, heroRow(), Spacer({ minLength: 16 }), split(half), Spacer({ minLength: 16 }), table(half)),
        VStack({ width: half, maxHeight: "infinity", spacing: 0 }, list(CH, 5, half))); }
    if (f === "large") return VStack(root, heroRow(), Spacer({ height: 12 }), list(CH - 92, 4, CW));
    return VStack(root, heroRow(), Spacer({ height: 16 }), split(CW), Spacer({ height: 16 }), table(CW), Spacer({ height: 16 }), list(CH - 196, 5, CW));
  },
  lockScreen: {
    circular: ctx => VStack({ spacing: 1 }, Icon("receipt", { font: 17 }), Text(ctx.state.at ? kEuros(ctx.state.tocollect) : "–", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6, privacy: true })),
    rectangular: ctx => { const s = ctx.state;
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" }, Text(s.at ? "À encaisser " + euros(s.tocollect) : "À encaisser", { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.6, privacy: true }),
        s.at && s.latecount ? HStack({ spacing: 4 }, Icon("warning", { font: 15, style: "fill" }), Text(count(s.latecount, "facture") + " en retard", { font: 15, lineLimit: 1, minScale: 0.6 }))
          : Text(s.at ? "Aucun retard" : "Chiffres vers 7 h", { font: 15, lineLimit: 1, minScale: 0.6 }),
        Text(s.at ? count(s.quotecount, "devis", "devis") + " en attente" : "Mon activité", { font: 15, lineLimit: 1, minScale: 0.6, color: "secondary" })); },
    inline: ctx => Text(ctx.state.at ? "À encaisser : " + euros(ctx.state.tocollect) : "Mon activité", { lineLimit: 1, privacy: true }),
  },
  extraWide: ctx => widget.render(ctx),
};

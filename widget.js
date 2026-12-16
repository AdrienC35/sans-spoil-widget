// Sans spoil. Foot en direct et Formule 1, résultats cachés à la demande. Licence MIT. Données : ESPN (accès public non officiel).
// COMPÉTITIONS suivies, dans l'ordre de priorité : [code ESPN, nom, sigle]. Autres codes : eng.1, esp.1, ita.1, ger.1, uefa.europa, fifa.friendly
const LEAGUES = [["fra.1", "Ligue 1", "L1"], ["uefa.champions", "Ligue des champions", "LDC"], ["fra.2", "Ligue 2", "L2"]];
const F1 = true;        // la Formule 1, toujours cachée tant qu'on n'a pas touché "Voir"
const TOP = 10;         // pilotes montrés une fois le résultat ouvert

const M = Modifier, P = ColorProvider, { Normal, SemiBold, Bold } = FontWeight, MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const K = { ground: P("#4C5A16", "#2B340B"), ink: P("#FFFFFF", "#FFFFFF"), soft: P("#CBCFBB", "#C5C8BC"), box: P("#3B4611", "#3E4621"), accent: P("#E4F2A0", "#DDEE92"), onAccent: P("#2B340B", "#2B340B"), track: P("#6A763E", "#4F5734") };
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.2 } : {}), ...more });
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
const plain = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// DATES
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayKey = (ms, zone) => formatOf("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const big = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayName = (ms, now, zone) => { const k = dayKey(ms, zone); return k === dayKey(now, zone) ? "Auj." : k === dayKey(now + DAY, zone) ? "Demain" : k === dayKey(now - DAY, zone) ? "Hier" : big(formatOf("fr-FR", { timeZone: zone, weekday: "short", day: "numeric", month: "short" }).format(new Date(ms))); };
const hour = (ms, zone) => formatOf("fr-FR", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(ms));
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

// DONNÉES
const API = "https://site.api.espn.com/apis/site/v2/sports/", CORE = "https://sports.core.api.espn.com/v2/sports/soccer/leagues/";
const get = async url => { const r = await fetch(url); if (!r.ok) throw new Error("ESPN " + r.status); return r.json(); };
const readMatch = (lg, e) => {
  const c = e.competitions?.[0], type = e.status?.type ?? {}, side = w => { const x = c?.competitors?.find(y => y.homeAway === w); return x ? { id: x.team.id, ab: x.team.abbreviation ?? x.team.shortDisplayName.slice(0, 3).toUpperCase(), n: x.team.shortDisplayName, f: x.team.displayName, s: +x.score || 0 } : null; };
  const h = side("home"), a = side("away"); if (!h || !a) return null;
  const ev = (c.details ?? []).filter(d => (d.scoringPlay || d.redCard) && !d.shootout).map(d => [d.clock?.displayValue ?? "", d.athletesInvolved?.[0]?.shortName ?? "?", d.team?.id === h.id ? 0 : 1, d.redCard ? "rouge" : d.ownGoal ? "csc" : d.penaltyKick ? "pen." : ""]);
  return { id: e.id, lg, t: Date.parse(e.date), st: type.state ?? "pre", clk: /HALFTIME/.test(type.name) ? "Mi-temps" : /POSTPONED/.test(type.name) ? "Reporté" : /CANCELED|ABANDONED/.test(type.name) ? "Annulé" : type.state === "in" ? e.status.displayClock : "", h, a, ev };
};
const readBoard = (lg, d) => (d.events ?? []).map(e => readMatch(lg, e)).filter(Boolean);
const near = (m, now) => m.st === "in" || (m.st === "pre" && !m.clk && m.t < now + 10 * MIN && m.t > now - 4 * HOUR);   // en cours, ou tout près de l'être
async function league(lg, now) {   // la dernière journée, aujourd'hui, et les 2 prochains jours de match
  const url = API + "soccer/" + lg + "/scoreboard", first = await get(url), today = dayKey(now, "America/New_York").replace(/-/g, "");
  const cal = first.leagues?.[0]?.calendarType === "day" ? (first.leagues[0].calendar ?? []).map(x => String(x).slice(0, 10).replace(/-/g, "")) : [], days = [today, ...cal.filter(x => x > today).slice(0, 2)];
  const more = await Promise.all(days.map(x => get(url + "?dates=" + x)));
  return [first, ...more].flatMap(d => readBoard(lg, d));
}
async function formula() {
  const d = await get(API + "racing/f1/scoreboard"), e = d.events?.[0], race = e?.competitions?.find(c => c.type?.abbreviation === "Race"); if (!race) return null;
  const next = (d.leagues?.[0]?.calendar ?? []).find(x => Date.parse(x.startDate) > Date.parse(e.date) + DAY);
  return { id: "f" + e.id, n: e.shortName ?? e.name, t: Date.parse(race.date), st: race.status?.type?.state ?? "pre", top: (race.competitors ?? []).slice().sort((x, y) => x.order - y.order).slice(0, TOP).map(x => x.athlete?.displayName ?? "?"), next: next ? { n: next.label, t: Date.parse(next.endDate) } : null };
}
async function lineup(m) {   // les 11 de départ : les numéros d'un côté, les noms de l'autre
  const one = async t => { const r = await get(CORE + m.lg + "/events/" + m.id + "/competitions/" + m.id + "/competitors/" + t.id + "/roster"), xi = (r.entries ?? []).filter(x => x.starter); if (xi.length < 11) return null;
    const club = await get(API + "soccer/" + m.lg + "/teams/" + t.id + "/roster"), names = new Map((club.athletes ?? []).map(x => [String(x.id), x.shortName ?? x.displayName]));
    return { form: r.formation?.summary ?? "", xi: xi.sort((x, y) => x.formationPlace - y.formationPlace).map(x => [x.jersey ?? "", names.get(/athletes\/(\d+)/.exec(x.athlete?.$ref ?? "")?.[1]) ?? "Nº " + (x.jersey ?? "?")]) }; };
  const [h, a] = await Promise.all([one(m.h), one(m.a)]); return h && a ? { id: m.id, h, a } : null;
}
const mine = (m, team) => !!team && [m.h, m.a].some(t => (" " + plain(t.n + " " + t.f) + " ").includes(" " + plain(team)));
function pick(s, now) {   // le match en tête : choisi, sinon celui de l'équipe, sinon le direct, le dernier, le prochain
  const all = s.matches, own = all.filter(m => mine(m, s.team)), pool = own.length ? own : all, rank = m => LEAGUES.findIndex(l => l[0] === m.lg);
  const past = pool.filter(m => m.st === "post" && now - m.t < 4 * DAY).sort((x, y) => rank(x) - rank(y) || y.t - x.t), next = pool.filter(m => m.st === "pre" && m.t > now - HOUR).sort((x, y) => x.t - y.t || rank(x) - rank(y));
  return all.find(m => m.id === s.chosen) ?? pool.filter(m => m.st === "in").sort((x, y) => rank(x) - rank(y))[0] ?? (next[0]?.t - now < 6 * HOUR ? next[0] : null) ?? past[0] ?? next[0] ?? pool[0] ?? null;
}

// DESSIN
const turn = (r, deg) => { const a = (deg - 90) * Math.PI / 180; return (24 + r * Math.cos(a)).toFixed(1) + " " + (24 + r * Math.sin(a)).toFixed(1); };
const PATCHES = "M" + [0, 72, 144, 216, 288].map(a => turn(8, a)).join("L") + "Z" + [0, 72, 144, 216, 288].map(a => "M" + [[15, a], [17.5, a + 18], [22, a + 16], [22.6, a], [22, a - 16], [17.5, a - 18]].map(([r, x]) => turn(r, x)).join("L") + "Z").join("");
const SEAMS = [0, 72, 144, 216, 288].map(a => "M" + turn(8, a) + "L" + turn(15, a)).join("");
const ball = (s, m = M) => Canvas(m.size(s), { viewport: [48, 48] }, d => { d.drawCircle({ color: K.ink, radius: 22.6, center: Offset(24, 24) }); d.drawPath({ path: Path(PATCHES), color: K.onAccent }); d.drawPath({ path: Path(SEAMS), color: K.onAccent, style: Stroke({ width: 1.8, cap: StrokeCap.Round }) }); });

widget = {
  initialState: { matches: [], f1: null, compo: null, team: "", chosen: null, hide: false, seen: [], full: 0, at: 0 },
  refreshMinutes: 5,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const s = ctx.state, now = ctx.now, all = now - s.full > 6 * HOUR, live = s.matches.filter(m => near(m, now)), race = s.f1 && s.f1.st !== "post" && now > s.f1.t - 10 * MIN;
    let fresh = [], failed = 0;
    const safe = async (job, then) => { try { then(await job); } catch (e) { failed++; console.log(String(e)); } };
    if (all) {
      await Promise.all([...LEAGUES.map(([lg]) => safe(league(lg, now), x => { fresh.push(...x); s.matches = s.matches.filter(m => m.lg !== lg); })), F1 ? safe(formula(), x => { s.f1 = x ?? s.f1; }) : null]);
      if (failed > LEAGUES.length) throw new Error("ESPN ne répond pas");
    } else {
      const days = [...new Set(live.map(m => m.lg + "|" + dayKey(m.t, "America/New_York").replace(/-/g, "")))];
      await Promise.all([...days.map(x => { const [lg, d] = x.split("|"); return safe(get(API + "soccer/" + lg + "/scoreboard?dates=" + d), y => fresh.push(...readBoard(lg, y))); }), race ? safe(formula(), x => { s.f1 = x ?? s.f1; }) : null]);
      if (failed) throw new Error("ESPN ne répond pas");
    }
    const by = new Map([...s.matches, ...fresh].map(m => [m.id, m])), list = [...by.values()];
    s.matches = [...list.filter(m => m.st !== "post").sort((x, y) => x.t - y.t).slice(0, 24), ...list.filter(m => m.st === "post").sort((x, y) => y.t - x.t).slice(0, 24)];
    if (all && !failed) s.full = now;
    if (!by.has(s.chosen)) s.chosen = null;
    s.seen = s.seen.filter(id => by.has(id) || id === s.f1?.id); s.at = now;
    const m = pick(s, now);
    if (m && s.compo?.id !== m.id && (m.st !== "pre" || m.t - now < 75 * MIN)) await safe(lineup(m), x => { s.compo = x; });
  },
  timeline(ctx) { return midnights(ctx.now, 2); },
  actions: {
    async refresh(ctx) { ctx.state.full = 0; await widget.load(ctx); },
    async follow(ctx, a) { ctx.state.chosen = a.id; await widget.load(ctx); },
    see(ctx, a) { if (!ctx.state.seen.includes(a.id)) ctx.state.seen = [...ctx.state.seen, a.id]; },
    spoil(ctx) { const s = ctx.state; s.hide = !s.hide; if (s.hide) s.seen = []; },   // remettre le cache couvre tout à nouveau
    async team(ctx, a) { const t = a.text.trim().slice(0, 40); ctx.state.team = /^(aucune|rien)$/i.test(t) ? "" : t; ctx.state.chosen = null; await widget.load(ctx); },
  },
  render(ctx) {
    const s = ctx.state, zone = ctx.timeZone, now = ctx.now, W = ctx.width, H = ctx.height, f = ctx.size, flat = f === "wide" && H < 160, small = f === "small", E = W < 150 || H < 130 ? 16 : 20, iw = W - 2 * E, ih = H - 2 * E;
    const m = pick(s, now), hidden = x => x.st !== "pre" && s.hide && !s.seen.includes(x.id), cover = m && hidden(m), comp = lg => LEAGUES.find(l => l[0] === lg) ?? ["", "", ""];
    const mid = { verticalAlignment: Alignment.CenterVertically }, gap = n => ({ ...mid, horizontalArrangement: Arrangement.spacedBy(n) });
    // Boutons : sans spoil, mon équipe, actualiser
    const eye = FilledIconButton(M.size(32), { onClick: action("spoil"), colors: IconButtonDefaults.filledIconButtonColors({ containerColor: s.hide ? K.accent : K.box, contentColor: s.hide ? K.onAccent : K.ink }) }, Icon(s.hide ? "eyeSlash" : "eye", M.size(20), { contentDescription: s.hide ? "Sans spoil, activé" : "Sans spoil, désactivé" }));
    const star = IconButton(M.size(32), { onClick: action("team") }, Icon(s.team ? "starFilled" : "star", M.size(20), { tint: s.team ? K.accent : K.ink, contentDescription: "Mon équipe" + (s.team ? ", " + s.team : "") }));
    const again = IconButton(M.size(32), { onClick: action("refresh") }, Icon("arrowClockwise", M.size(20), { tint: K.soft, contentDescription: "Actualiser" }));
    // Le match en tête
    const when = !m ? "Matchs en route" : m.clk ? m.clk : m.st === "pre" ? dayName(m.t, now, zone) + (iw < 130 ? "" : " " + hour(m.t, zone)) : m.st === "in" ? "Direct" : iw < 290 || flat ? "Terminé" : "Terminé, " + dayName(m.t, now, zone).toLowerCase();
    const pin = !m ? "Foot" : m.clk === "Mi-temps" ? "MT" : m.clk && m.st === "pre" ? "–" : m.st === "in" ? m.clk.split("+")[0] : m.st === "post" ? "Fini" : dayKey(m.t, zone) === dayKey(now, zone) ? "Auj." : formatOf("fr-FR", { timeZone: zone, day: "numeric", month: "numeric" }).format(new Date(m.t)).replace(/0(?=\d)/g, "");   // le plus étroit
    const late = m?.st === "in" && now - s.at > 10 * MIN ? " · il y a " + Math.round((now - s.at) / MIN) + " min" : "";
    const tile = (t, o, high, size, slim) => { const lead = !cover && m.st !== "pre" && t.s > o.s, ink = lead ? K.onAccent : K.ink; return Box(M.weight(1).height(high).background(lead ? K.accent : K.box, RoundedCornerShape(12)), { contentAlignment: Alignment.Center }, Column({ horizontalAlignment: Alignment.CenterHorizontally }, m.st === "pre" ? null : cover ? Icon("eyeSlash", M.size(28), { tint: K.soft }) : say(t.s, size, Bold, ink), say(slim ? t.ab.slice(0, 3) : t.ab, m.st === "pre" && !slim ? 15 : 13, SemiBold, ink))); };
    const score = (high, size, b, mod = M.fillMaxWidth()) => (!m ? Row(mod.height(high), { ...mid, horizontalArrangement: Arrangement.Center }, ball(Math.min(high, 56))) : Row(cover ? mod.clickable(action("see", { id: m.id })).semantics({ contentDescription: "Voir le résultat de " + m.h.n + " – " + m.a.n }) : mod, gap(b < 30 ? 4 : 6), tile(m.h, m.a, high, size, b < 30), ball(b), tile(m.a, m.h, high, size, b < 30)));
    const teams = m ? m.h.n + " – " + m.a.n : "";
    const ground = kid => Surface({ color: K.ground, contentColor: K.ink }, kid), page = M.fillMaxSize().padding(E);

    // La liste : buts, matchs par jour, compo, Formule 1
    const rows = [], two = f === "tall", PITCH = two ? 46 : 34, add = (key, draw) => rows.push({ key, draw }), line = k => M.fillMaxWidth().fillParentMaxHeight(1 / k);
    const build = col => {
      const thin = col < 260, bare = x => x.replace(/^\S+ (?=\d)/, ""), title = (key, text, more) => add(key, k => Row(line(k), gap(6), say(text, 13, Bold, K.accent, M.weight(1)), more ? say(more, 13, Normal, K.soft) : null));
      if (!m) { title("t0", "Suivi"); [...LEAGUES.map(l => (thin ? l[2] : l[1])), ...(F1 ? ["Formule 1"] : [])].forEach(x => add("w" + x, k => Row(line(k), mid, say(x, 13, Normal, K.ink)))); return; }
      const last = who => who.replace(/^\S+\. /, ""), stack = (a, b, weight, ink = K.ink) => Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) }, say(a, 13, weight, ink), say(b, 13, Normal, K.soft));
      if (!cover) m.ev.forEach((e, i) => add("e" + i, k => two ? Row(line(k), gap(6), stack(iw < 130 ? last(e[1]) : e[1], [e[0], e[3], e[2] ? m.a.ab : m.h.ab].filter(Boolean).join(" "), SemiBold)) : col < 120 ? Row(line(k), mid, say(e[0] + " " + last(e[1]) + (e[3] ? " (" + e[3] + ")" : ""), 13, Normal, K.ink, M, { maxLines: 2 })) : Row(line(k), gap(6), say(e[0], 13, SemiBold, K.ink, M.widthIn({ min: thin ? 26 : 40 })), say((col < 260 ? last(e[1]) : e[1]) + (e[3] ? " (" + e[3] + ")" : ""), 13, Normal, K.ink, M.weight(1), { maxLines: 2 }), col < 120 ? null : say(e[2] ? m.a.ab : m.h.ab, 13, Normal, K.soft))));
      const row = x => add("m" + x.id, k => { const on = x.id === m.id, shut = hidden(x), end = shut ? Icon("eyeSlash", M.size(16), { tint: K.soft, contentDescription: "Résultat caché" }) : say(x.st === "pre" ? x.clk || hour(x.t, zone) : x.h.s + "–" + x.a.s, 13, SemiBold, on ? K.accent : K.ink);
        const star = mine(x, s.team) && col >= 130 ? Icon("starFilled", M.size(12), { tint: K.accent, contentDescription: "Mon équipe" }) : null, short = col < 120 ? x.h.ab.slice(0, 3) + "–" + x.a.ab.slice(0, 3) : x.h.ab + "–" + x.a.ab, day = x.st === "in" ? x.clk : dayName(x.t, now, zone), tap = line(k).selectable(on, action("follow", { id: x.id }));
        const late = col < 120 && x.st === "pre" && !x.clk, time = hour(x.t, zone);   // étroit : l'heure passe sous les noms
        if (two) return Row(tap, gap(6), stack(short, col < 120 ? bare(day) + (late ? " " + time : "") : day, on ? Bold : SemiBold), star, late ? null : end);
        if (late) return Row(tap, mid, say(short + " " + time, 13, on ? Bold : Normal, K.ink, M, { maxLines: 2 }));
        if (thin) return Row(tap, gap(6), star, say(short, 13, on ? Bold : Normal, K.ink, M.weight(1)), end);
        return Row(tap, gap(8), say(bare(day), 13, Normal, x.st === "in" ? K.accent : K.soft, M.width(54)), star, say(x.h.n + " – " + x.a.n, 13, on ? Bold : Normal, K.ink, M.weight(1), { maxLines: 2 }), col < 260 ? null : say(comp(x.lg)[2], 13, Normal, K.soft), end); });
      const lineups = () => {
        const c = s.compo?.id === m.id ? s.compo : null;
      if (c) { if (thin) [[c.h, m.h], [c.a, m.a]].forEach(([x, t], i) => { if (two) add("c" + i, k => Row(line(k), mid, stack("Compo " + t.ab, x.form, Bold, K.accent))); else title("c" + i, t.ab + " " + x.form); x.xi.forEach(([n, who], j) => add("c" + i + "-" + j, k => Row(line(k), gap(6), say(n, 13, SemiBold, K.soft, M.width(18)), say(who, 13, Normal, K.ink, M.weight(1), { maxLines: 2 })))); });
        else { add("c", k => Row(line(k), gap(8), [[c.h, m.h], [c.a, m.a]].map(([x, t]) => say(t.ab + " " + x.form, 13, Bold, K.accent, M.weight(1))))); c.h.xi.forEach((x, j) => add("c" + j, k => Row(line(k), gap(8), [x, c.a.xi[j]].map(y => say((y?.[0] ?? "") + "  " + (y?.[1] ?? ""), 13, Normal, K.ink, M.weight(1)))))); } }
      };
      const formula1 = () => {
        const g = s.f1; if (!g) return;
      title("f", "Formule 1", thin ? null : dayName(g.t, now, zone)); add("fn", k => Row(line(k), mid, say(g.n, 13, Normal, K.ink, M, { maxLines: 2 })));
      if (g.st === "pre") add("fp", k => Row(line(k), mid, say("Course " + dayName(g.t, now, zone).toLowerCase() + (thin ? "" : " " + hour(g.t, zone)), 13, Normal, K.soft, M, { maxLines: 2 })));
      else if (!s.seen.includes(g.id)) add("fs", k => Row(line(k).clickable(action("see", { id: g.id })), gap(6), Icon("eyeSlash", M.size(16), { tint: K.accent }), say(thin ? "Voir" : "Voir le résultat", 13, SemiBold, K.accent)));
      else g.top.forEach((x, i) => add("f" + i, k => Row(line(k), gap(6), say(i + 1, 13, SemiBold, i ? K.soft : K.accent, M.width(18)), say(x, 13, i ? Normal : Bold, K.ink, M.weight(1), { maxLines: 2 }))));
      };
      const now11 = m.st !== "post", weekend = s.f1 && Math.abs(now - s.f1.t) < 3 * DAY;   // la compo avant et pendant le match, la F1 le week-end de course : en premier
      const live = s.matches.filter(x => x.st === "in"), days = (list, p) => { let last = ""; list.forEach(x => { const d = dayName(x.t, now, zone); if (thin && !two && d !== last) { title(p + x.id, col < 120 ? bare(d) : d); last = d; } row(x); }); };
      if (live.length) { if (thin && !two) title("live", "En direct"); live.forEach(row); }
      if (now11) lineups();
      if (weekend) formula1();
      days(s.matches.filter(x => x.st === "post" && now - x.t < 8 * DAY).slice(0, 14), "p"); days(s.matches.filter(x => x.st === "pre").slice(0, 12), "n");
      if (!now11) lineups();
      if (!weekend) formula1();
    };
    const list = (col, room, mod) => { build(col); const k = fits(room, PITCH, ctx); return LazyColumn(mod, items(rows, { key: x => x.key }, x => x.draw(k))); };

    if (flat) return ground(Row(page, gap(10), Column(M.weight(1), say(m?.st === "pre" && !m.clk ? dayName(m.t, now, zone).replace(/^\S+ (?=\d)/, "") : when, 13, SemiBold, K.ink), Spacer(M.height(4)), score(Math.min(ih - 20, 60), 20, 16)), list((iw - 52) / 2, ih, M.weight(1).fillMaxHeight()), Column(M.width(32), { verticalArrangement: Arrangement.spacedBy(2) }, eye, star)));
    if (small) return ground(Column(page, Row(M.fillMaxWidth(), mid, say(iw < 130 ? pin : when, 13, Bold, K.ink, M.weight(1), { maxLines: 2 }), star, eye), score(ih < 130 ? 46 : 56, ih < 130 ? 20 : 28, iw < 130 ? 18 : 32, M.fillMaxWidth().padding({ top: 4 })), list(iw, ih - 32 - (ih < 130 ? 50 : 60) - 4, M.weight(1).fillMaxWidth().padding({ top: 4 }))));
    const head = Row(M.fillMaxWidth(), gap(4), iw < 130 ? Spacer(M.weight(1)) : say(m ? comp(m.lg)[iw < 240 ? 2 : 1] : iw < 200 ? "" : iw < 240 ? "Foot" : "Foot et F1", f === "tall" ? 13 : 15, Normal, K.soft, M.weight(1)), f === "tall" && iw < 130 ? null : again, star, eye);
    if (f === "wide") { const left = (iw - 16) * 0.46; return ground(Column(page, head, Row(M.fillMaxWidth().weight(1).padding({ top: 6 }), gap(16), Column(M.weight(0.46).fillMaxHeight(), { verticalArrangement: Arrangement.spacedBy(4) }, score(ih < 140 ? 46 : 66, ih < 140 ? 20 : 28, left < 140 ? 18 : 56), say(left < 140 && m?.st === "post" ? "Terminé" : when, 13, SemiBold, K.ink, M, { maxLines: 2 }), ih > 140 && m ? say(teams, 13, Normal, K.soft, M, { maxLines: 2 }) : null), list((iw - 16) * 0.54, ih - 38, M.weight(0.54).fillMaxHeight())))); }
    const tall = f === "tall", piled = tall || iw < 290, high = H >= 480 ? 88 : H < 340 ? 60 : 72;
    return ground(Column(page, head, score(high, H < 340 ? 28 : 34, tall ? (iw < 130 ? 18 : 32) : 56, M.fillMaxWidth().padding({ top: 8 })),
      Row(M.fillMaxWidth().padding({ top: 8, bottom: 4 }), gap(8), piled ? Column({ verticalArrangement: Arrangement.spacedBy(4) }, say(when, 13, SemiBold, K.ink), m ? say(iw < 130 ? comp(m.lg)[2] : teams, 13, Normal, K.soft, M, { maxLines: 2 }) : null) : [say(teams, 15, SemiBold, K.ink, M.weight(1)), say(when + late, 13, Normal, K.soft)]),
      list(iw, ih - 32 - high - 8 - (piled ? 48 : 32), M.weight(1).fillMaxWidth())));
  },
};

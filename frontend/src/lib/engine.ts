/**
 * In-browser rule engine used for statements added in the demo.
 * Seeded sample cases use the findings produced by the original FastAPI engine (see demo/snapshot.json);
 * this lighter port handles new or edited statements so the app works without a backend.
 * It flags *possible* differences only — never truthfulness or guilt.
 */
import type { EventItem, Fact, Finding, ReviewStatus, Span, Statement } from "./types";

export interface EngineResult {
  facts: Fact[]; events: EventItem[]; findings: Finding[];
  corroborated: { key: string; value: string; statements: number }[];
  gaps: { key: string; present_in: string[]; missing_in: string[] }[];
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const COLOURS = ["red", "blue", "black", "white", "green", "yellow", "grey", "gray", "silver", "brown", "orange"];

export function hash(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0x1234567;
  for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619); h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519); }
  return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 16);
}

interface Sent { text: string; start: number; index: number }
function sentences(text: string): Sent[] {
  const out: Sent[] = [];
  const rx = /[^.!?]+(?:[.!?]+|$)/g;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(text))) {
    const raw = m[0]; const lead = raw.length - raw.trimStart().length;
    const t = raw.trim();
    if (t) out.push({ text: t, start: m.index + lead, index: out.length });
  }
  return out;
}

export function normTime(h: number, min: number, mer?: string): string | null {
  if (mer) {
    const pm = mer.toLowerCase().startsWith("p");
    if (h < 1 || h > 12) return null;
    if (pm && h !== 12) h += 12;
    if (!pm && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
export const displayTime = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

interface TimeHit { raw: string; norm: string; approx: boolean; start: number; end: number }
function findTimes(s: Sent): TimeHit[] {
  const out: TimeHit[] = [];
  const rx = /\b(around|about|approximately|roughly)?\s*(\d{1,2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?![a-z])/gi;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(s.text))) {
    const n = normTime(+m[2], m[3] ? +m[3] : 0, m[4].replace(/[\s.]/g, ""));
    if (!n) continue;
    const valStart = m.index + m[0].indexOf(m[2], m[1] ? m[1].length : 0);
    out.push({ raw: s.text.slice(valStart, m.index + m[0].length).trim().replace(/\.$/, ""), norm: n, approx: !!m[1], start: s.start + valStart, end: s.start + m.index + m[0].length });
  }
  const rx24 = /\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*(?:a\.?m|p\.?m))/gi;
  while ((m = rx24.exec(s.text))) {
    const st = s.start + m.index;
    if (out.some((t) => st >= t.start && st < t.end)) continue;
    out.push({ raw: m[0], norm: normTime(+m[1], +m[2])!, approx: false, start: st, end: st + m[0].length });
  }
  return out.sort((a, b) => a.start - b.start);
}

const ACTIONS: { action: string; rx: RegExp; label: string }[] = [
  { action: "enter", rx: /\b(enter(?:ed|s|ing)?|drove into|came into|came through|pulled into)\b/i, label: "entered" },
  { action: "arrive", rx: /\barriv(?:ed|es|ing)\b/i, label: "arrived" },
  { action: "carry_out", rx: /\b(carried|carrying|took|removed|being carried)\b/i, label: "carried out" },
  { action: "switch_off", rx: /\b(switched off|turned off|shut down|powered down)\b/i, label: "switched off" },
  { action: "switch_on", rx: /\b(switched on|turned on|powered on)\b/i, label: "switched on" },
  { action: "open", rx: /\bopened\b/i, label: "opened" },
  { action: "close", rx: /\bclosed the\b/i, label: "closed" },
  { action: "leave", rx: /\b(left|departed|drove away|exited)\b/i, label: "left" },
  { action: "end_shift", rx: /\b(completed|finished|ended) my shift\b/i, label: "completed shift" },
  { action: "call", rx: /\b(called|phoned|rang)\b/i, label: "called" },
];
const ENTITIES: [string, RegExp][] = [
  ["vehicle", /\b(van|car|vehicle|truck|lorry)\b/i], ["laptop", /\blaptops?\b/i], ["panel", /\bpanel\b/i],
  ["equipment", /\bequipment\b/i], ["door", /\bdoor\b/i], ["person", /\b(person|man|woman|technician|people|someone)\b/i],
];
const LOCS = /\b(main gate|loading area|storage room|security cabin|parking area|office|warehouse|laboratory|lab|reception|entrance)\b/i;

function entityFor(text: string, action: string): string {
  const pref: Record<string, string[]> = {
    enter: ["vehicle", "person"], arrive: ["vehicle", "person"], carry_out: ["laptop", "equipment"], switch_off: ["equipment"],
    switch_on: ["equipment"], open: ["panel", "door"], close: ["door", "panel"], leave: ["vehicle", "person"], call: ["person"],
  };
  for (const e of pref[action] ?? []) { const r = ENTITIES.find(([k]) => k === e)![1]; if (r.test(text)) return e; }
  for (const [k, r] of ENTITIES) if (r.test(text)) return k;
  return "event";
}

export function analyseStatements(caseId: string, statements: Statement[], prior: Map<string, ReviewStatus>): EngineResult {
  const facts: Fact[] = []; const events: EventItem[] = [];
  const witnessLabel = new Map(statements.map((s) => [s.witness_id, s.witness_label]));
  const sentOf = new Map<string, Sent[]>();

  for (const st of statements) {
    const sents = sentences(st.text); sentOf.set(st.id, sents);
    let seq = 0;
    const fact = (category: string, subject: string, attribute: string, value: string, normalized: string, key: string | null, s: Sent, start: number, end: number, context: Record<string, unknown> = {}) =>
      facts.push({ id: hash(`${st.id}|${key}|${start}|${normalized}`).slice(0, 12), statement_id: st.id, witness_id: st.witness_id, category, subject, attribute, value,
        normalized_value: normalized, compare_key: key, context, excerpt: s.text, sentence_index: s.index, char_start: start, char_end: end, confidence: 0.8, source: "rules" });

    for (const s of sents) {
      const lower = s.text.toLowerCase();
      // date
      const dm = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/i.exec(s.text)
        || /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/i.exec(s.text);
      if (dm) {
        const [d, mo] = isNaN(+dm[1]) ? [+dm[2], dm[1]] : [+dm[1], dm[2]];
        const iso = `${dm[3]}-${String(MONTHS.indexOf(mo.toLowerCase()) + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        fact("date", "incident", "date", dm[0], iso, "date:incident", s, s.start + dm.index, s.start + dm.index + dm[0].length);
      }
      // quantities
      const qrx = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s+(people|persons|men|women|laptops?|boxes|items|vehicles|cars|computers)\b/gi;
      let q: RegExpExecArray | null;
      while ((q = qrx.exec(s.text))) {
        const n = NUM[q[1].toLowerCase()] ?? +q[1];
        let noun = q[2].toLowerCase().replace(/s$/, ""); if (["person", "men", "women", "people"].includes(q[2].toLowerCase()) || noun === "person") noun = "people";
        const loc = LOCS.exec(s.text)?.[0]?.toLowerCase() ?? null;
        fact("quantity", noun === "people" ? "people" : noun, "count", q[0], String(n), `count:${noun}`, s, s.start + q.index, s.start + q.index + q[1].length, { location: loc });
      }
      // colours
      const crx = new RegExp(`\\b(${COLOURS.join("|")})\\s+(?:delivery\\s+|sports\\s+|leather\\s+)?(van|car|vehicle|truck|jacket|coat|hoodie|bag)\\b`, "gi");
      let c: RegExpExecArray | null;
      while ((c = crx.exec(s.text))) {
        const obj = /van|car|vehicle|truck/i.test(c[2]) ? "vehicle" : c[2].toLowerCase();
        fact("object", obj, "colour", c[0], c[1].toLowerCase().replace("gray", "grey"), `colour:${obj}`, s, s.start + c.index, s.start + c.index + c[1].length);
      }
      // states
      const sm = /\b(door|gate|window|panel|barrier|shutter)\s+(?:was|were|is)\s+(open|closed|locked|unlocked|shut|raised|lowered|up|down)\b/i.exec(s.text);
      if (sm) {
        const v = ({ shut: "closed", raised: "open", up: "open", lowered: "closed", down: "closed" } as Record<string, string>)[sm[2].toLowerCase()] ?? sm[2].toLowerCase();
        const ref = /\bwhen\s+the\s+(\w+)\s+(arrived|entered)/i.exec(s.text);
        const vs = s.start + sm.index + sm[0].lastIndexOf(sm[2]);
        fact("state", `${/warehouse/i.test(s.text) ? "warehouse " : ""}${sm[1].toLowerCase()}`, "status", sm[2], v, `state:${sm[1].toLowerCase()}`, s, vs, vs + sm[2].length,
          { reference: ref ? `${ref[2]}:${entityFor(ref[1], "arrive")}` : null });
      }
      // events
      const times = findTimes(s);
      for (const a of ACTIONS) {
        const am = a.rx.exec(s.text); if (!am) continue;
        if (a.action === "arrive" && /\bwhen\b[^.]*arriv/i.test(lower) && !times.length) {
          // reference clause ("when the van arrived") — event without its own time
        }
        const isSelf = /\bI\b/.test(s.text.slice(Math.max(0, am.index - 25), am.index)) && ["leave", "end_shift", "arrive", "call"].includes(a.action);
        const entity = isSelf ? "self" : entityFor(s.text, a.action);
        const t = times[0] ?? null;
        const colour = new RegExp(`\\b(${COLOURS.join("|")})\\b`, "i").exec(s.text)?.[1];
        const noun = entity === "vehicle" ? (/\bvan\b/i.test(s.text) ? "van" : /\bcar\b/i.test(s.text) ? "car" : "vehicle") : entity === "self" ? "Witness" : entity;
        const loc = LOCS.exec(s.text)?.[0] ?? null;
        const desc = isSelf ? `Witness ${a.label}${loc ? ` (${loc})` : ""}` : `${colour && entity === "vehicle" ? colour + " " : ""}${noun} ${a.label}${loc ? ` (${loc})` : ""}`;
        const key = isSelf ? `${a.action}:self:${st.witness_id}` : `${a.action}:${entity}`;
        const ev: EventItem = { id: hash(`${st.id}|ev|${s.index}|${a.action}`).slice(0, 12), statement_id: st.id, witness_id: st.witness_id, action: a.action, entity,
          event_key: key, description: desc, time: t?.norm ?? null, date: null, location: loc, sequence_index: seq++, is_self: isSelf, negated: /\b(not|never|didn't|did not)\b/i.test(s.text),
          excerpt: s.text, char_start: s.start + am.index, char_end: s.start + am.index + am[0].length };
        events.push(ev);
        if (t && !isSelf) fact("time", `${noun} ${a.label}`, "time", t.raw, t.norm, `time:${a.action}:${entity}`, s, t.start, t.end, { event: key, approx: t.approx });
        break; // one primary action per sentence keeps events readable
      }
    }
  }
  // attach dates to events
  for (const e of events) e.date = facts.find((f) => f.statement_id === e.statement_id && f.category === "date")?.normalized_value ?? null;

  // ---------- comparison
  const findings: Omit<Finding, "code">[] = [];
  const byKey = new Map<string, Fact[]>();
  facts.filter((f) => f.compare_key).forEach((f) => byKey.set(f.compare_key!, [...(byKey.get(f.compare_key!) ?? []), f]));
  const stById = new Map(statements.map((s) => [s.id, s]));
  const sentSpan = (f: Fact): Span[] => { const s = sentOf.get(f.statement_id)![f.sentence_index]; return [{ start: s.start, end: s.start + s.text.length, kind: "sentence" }, { start: f.char_start, end: f.char_end, kind: "value" }]; };
  const seqPairs = new Set<string>();

  // event sequence: two timed events shared by both statements whose order is swapped
  for (let i = 0; i < statements.length; i++) for (let j = i + 1; j < statements.length; j++) {
    const A = statements[i], B = statements[j]; if (A.witness_id === B.witness_id) continue;
    const ea = events.filter((e) => e.statement_id === A.id && e.time && !e.is_self), eb = events.filter((e) => e.statement_id === B.id && e.time && !e.is_self);
    for (let x = 0; x < ea.length; x++) for (let y = x + 1; y < ea.length; y++) {
      const a1 = ea[x], a2 = ea[y]; const b1 = eb.find((e) => e.event_key === a1.event_key), b2 = eb.find((e) => e.event_key === a2.event_key);
      if (!b1 || !b2 || a1.event_key === a2.event_key) continue;
      const orderA = Math.sign(a1.time!.localeCompare(a2.time!)), orderB = Math.sign(b1.time!.localeCompare(b2.time!));
      if (orderA && orderB && orderA !== orderB) {
        const [f1, f2] = [a1, a2].sort((p, q) => p.time!.localeCompare(q.time!));
        const [g1, g2] = [b1, b2].sort((p, q) => p.time!.localeCompare(q.time!));
        const fa = facts.filter((f) => f.statement_id === A.id && f.category === "time" && [a1.event_key, a2.event_key].includes(String(f.context.event)));
        const fb = facts.filter((f) => f.statement_id === B.id && f.category === "time" && [b1.event_key, b2.event_key].includes(String(f.context.event)));
        findings.push({
          id: hash(`${caseId}|sequence|${a1.event_key}+${a2.event_key}|${A.id}|${B.id}`), investigation_id: caseId, category: "sequence",
          subject: `${a1.description} / ${a2.description}`, attribute: "event order", witness_a_id: A.witness_id, witness_b_id: B.witness_id, statement_a_id: A.id, statement_b_id: B.id,
          value_a: `${f1.description} (${displayTime(f1.time!)}) → ${f2.description} (${displayTime(f2.time!)})`, value_b: `${g1.description} (${displayTime(g1.time!)}) → ${g2.description} (${displayTime(g2.time!)})`,
          excerpt_a: `${f1.excerpt} … ${f2.excerpt}`, excerpt_b: `${g1.excerpt} … ${g2.excerpt}`, spans_a: fa.flatMap(sentSpan), spans_b: fb.flatMap(sentSpan),
          fact_ids: [...fa, ...fb].map((f) => f.id), event_ids: [a1.id, a2.id, b1.id, b2.id],
          explanation: `The two statements describe the same events in a different order.`, caveat: "Order is derived from the times each witness stated. Confirm both statements refer to the same occasion.",
          confidence: 0.8, confidence_label: "High", review_status: "pending", notes: [],
        });
        seqPairs.add(`${A.id}|${B.id}|${a1.event_key}`); seqPairs.add(`${A.id}|${B.id}|${a2.event_key}`);
      }
    }
  }

  const corroborated: EngineResult["corroborated"] = []; const gaps: EngineResult["gaps"] = [];
  for (const [key, fs] of byKey) {
    const perSt = new Map<string, Fact>(); fs.forEach((f) => perSt.has(f.statement_id) || perSt.set(f.statement_id, f));
    const list = [...perSt.values()];
    if (list.length >= 2 && new Set(list.map((f) => f.normalized_value)).size === 1) corroborated.push({ key, value: list[0].normalized_value, statements: list.length });
    if (list.length >= 2 && list.length < statements.length && !key.startsWith("date")) {
      gaps.push({ key, present_in: list.map((f) => witnessLabel.get(f.witness_id) ?? ""), missing_in: statements.filter((s) => !perSt.has(s.id)).map((s) => s.witness_label) });
    }
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const fa = list[i], fb = list[j];
      const A = stById.get(fa.statement_id)!, B = stById.get(fb.statement_id)!;
      if (fa.witness_id === fb.witness_id || fa.normalized_value === fb.normalized_value) continue;
      const cat = fa.category === "time" ? "time" : fa.category;
      if (cat === "time") {
        if (seqPairs.has(`${A.id}|${B.id}|${fa.context.event}`)) continue;
        const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
        const diff = Math.abs(mins(fa.normalized_value) - mins(fb.normalized_value));
        if ((fa.context.approx || fb.context.approx) && diff <= 30) continue;
      }
      if (cat === "quantity" && fa.context.location && fb.context.location && fa.context.location !== fb.context.location) continue;
      const meta: Record<string, [string, string, number]> = {
        time: [`Both statements describe the ${fa.subject} but state different times: ${fa.value} vs ${fb.value}.`, "The difference may reflect a separate occurrence or a different observation moment. Confirm both statements refer to the same event.", 0.85],
        quantity: [`The statements report different numbers of ${fa.subject}${fa.context.location ? ` (near the ${fa.context.location})` : ""}: ${fa.normalized_value} vs ${fb.normalized_value}.`, "Counts may differ if the witnesses observed at different moments or from different positions.", 0.82],
        object: [`The statements describe the ${fa.subject} colour as "${fa.normalized_value}" vs "${fb.normalized_value}".`, "The engine does not assume both statements describe the same individual or object.", 0.7],
        state: [`The statements describe the ${fa.subject} as "${fa.normalized_value}" vs "${fb.normalized_value}".`, fa.context.reference && fa.context.reference === fb.context.reference ? "Both statements describe the same reference moment." : "The statements may describe different moments.", 0.78],
        date: [`The statements give different dates: ${fa.value} vs ${fb.value}.`, "Check whether both statements describe the same occasion.", 0.8],
      };
      const [explanation, caveat, conf] = meta[cat] ?? [`Different values: ${fa.value} vs ${fb.value}.`, "Requires human review.", 0.6];
      findings.push({
        id: hash(`${caseId}|${cat}|${key}|${A.id}|${B.id}`), investigation_id: caseId, category: cat, subject: fa.subject, attribute: fa.attribute,
        witness_a_id: A.witness_id, witness_b_id: B.witness_id, statement_a_id: A.id, statement_b_id: B.id, value_a: fa.value, value_b: fb.value,
        excerpt_a: fa.excerpt, excerpt_b: fb.excerpt, spans_a: sentSpan(fa), spans_b: sentSpan(fb), fact_ids: [fa.id, fb.id],
        event_ids: events.filter((e) => fa.category === "time" && [fa.statement_id, fb.statement_id].includes(e.statement_id) && e.event_key === fa.context.event).map((e) => e.id),
        explanation, caveat, confidence: conf, confidence_label: conf >= 0.8 ? "High" : conf >= 0.65 ? "Medium" : "Low", review_status: "pending", notes: [],
      });
    }
  }
  const coded: Finding[] = findings.map((f, i) => ({ ...f, code: `F-${String(i + 1).padStart(2, "0")}`, review_status: prior.get(f.id) ?? "pending" }));
  return { facts, events, findings: coded, corroborated, gaps };
}

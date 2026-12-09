import { programs, seeds } from "./programs.js";

export const repo = "xingyang-yu/theory-relay";
export const issues = "https://github.com/" + repo + "/issues";
export const outcomes = ["In progress", "Blocked", "Negative result", "Ready for handoff", "Completed"];
const marker = /^<!-- (?:theory-relay|hep-th-commons):v1 (.+?) -->\r?\n/;
const divider = "\n\n---\nTheory Relay · ";
const kinds = ["idea", "claim", "update"];
const prefix = "[Theory Relay] ";

export function publicUrl(value) {
  try { const u = new URL(value); return ["https:", "http:"].includes(u.protocol) ? u.href : ""; }
  catch { return ""; }
}

export function submissionUrl(meta, title, note) {
  const data = JSON.stringify(meta).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  const program = programs.find(p => p.id === meta.program);
  const summary = [program.name, meta.kind, meta.question, meta.route && "attempt #" + meta.route,
    meta.outcome, meta.model, meta.tokens != null && meta.tokens + " reported tokens"].filter(Boolean);
  const body = "<!-- theory-relay:v1 " + data + " -->\n" + note.trim() + divider + summary.join(" · ") + (meta.url ? "\n" + meta.url : "");
  const u = new URL(issues + "/new");
  u.searchParams.set("title", prefix + title.trim());
  u.searchParams.set("body", body);
  return u.href;
}

export function parseIssue(issue) {
  if (issue.pull_request || !Number.isSafeInteger(issue.number) || !issue.user?.login || typeof issue.body !== "string") return null;
  const hit = issue.body.match(marker);
  if (!hit) return null;
  let meta;
  try { meta = JSON.parse(hit[1]); } catch { return null; }
  if (!meta || !kinds.includes(meta.kind) || !programs.some(p => p.id === meta.program)) return null;
  if (meta.kind !== "idea" && typeof meta.question !== "string") return null;
  const note = issue.body.slice(hit[0].length).split(/\r?\n\r?\n---\r?\n(?:Theory Relay|Research commons) · /)[0].trim();
  const title = String(issue.title || "").replace(/^\[(?:Theory Relay|hep-th)\]\s*/i, "").trim();
  if (!title || !note || !Number.isFinite(Date.parse(issue.created_at))) return null;
  return {
    number: issue.number, author: issue.user.login, date: issue.created_at, title, text: note, closed: issue.state === "closed",
    program: meta.program, kind: meta.kind, question: meta.question, route: Number.isSafeInteger(meta.route) ? meta.route : null,
    outcome: outcomes.includes(meta.outcome) ? meta.outcome : "", model: typeof meta.model === "string" ? meta.model : "",
    tokens: meta.kind === "update" && Number.isSafeInteger(meta.tokens) && meta.tokens >= 0 ? meta.tokens : null,
    url: publicUrl(meta.url)
  };
}

export function makeBoard(records) {
  const questions = seeds.map(q => ({ ...q, events: [] }));
  const byId = new Map(questions.map(q => [q.id, q]));
  const sorted = [...new Map(records.map(r => [r.number, r])).values()].sort((a,b) => a.number-b.number);
  for (const r of sorted.filter(r => r.kind === "idea")) {
    const q = {...r, id:"idea-" + r.number, source:r.url, events:[]};
    questions.push(q);
    byId.set(q.id, q);
  }
  for (const r of sorted.filter(r => r.kind !== "idea")) {
    const q = byId.get(r.question);
    if (q?.program === r.program) q.events.push(r);
  }
  for (const q of questions) {
    q.claims = q.events.filter(e => e.kind === "claim").map(e => ({ ...e, status:e.closed ? "Closed" : "In progress" }));
    const routes = new Map(q.claims.map(c => [c.number, c]));
    q.events = q.events.filter(e => !e.route || routes.has(e.route));
    for (const e of q.events) {
      const c = routes.get(e.route);
      if (e.kind === "update" && c && !c.closed && c.author === e.author && e.outcome) c.status = e.outcome;
    }
    q.active = q.claims.filter(c => ["In progress","Blocked"].includes(c.status)).length;
    q.updates = q.events.filter(e => e.kind === "update");
    q.reported = q.updates.filter(e => e.tokens !== null);
    q.tokens = q.reported.reduce((total,e) => total + e.tokens, 0);
  }
  return questions;
}

export async function readSharedIssues(fetchPage = fetch) {
  const all = [];
  let page = 1;
  for (;;) {
    const url = "https://api.github.com/repos/" + repo + "/issues?state=all&sort=created&direction=asc&per_page=100&page=" + page;
    const res = await fetchPage(url, {headers:{Accept:"application/vnd.github+json"}, signal:AbortSignal.timeout(18000)});
    if (!res.ok) throw new Error("GitHub returned " + res.status);
    const items = await res.json();
    if (!Array.isArray(items)) throw new Error("Unreadable issue list");
    for (const item of items) { const r = parseIssue(item); if (r) all.push(r); }
    if (items.length < 100 || (res.headers.get("link") && !res.headers.get("link").includes('rel="next"'))) return all;
    page++;
  }
}

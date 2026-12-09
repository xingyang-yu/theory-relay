import { programs } from "./programs.js";
import { issues, outcomes, verdicts, makeBoard, readSharedIssues, submissionUrl, publicUrl } from "./ledger.js";

const $ = id => document.getElementById(id);
const programFor = id => programs.find(p => p.id === id);
const formatter = new Intl.NumberFormat("en");
const count = (n, word) => formatter.format(n) + " " + word + (n === 1 ? "" : "s");
const date = iso => new Date(iso).toLocaleDateString(undefined, {month:"short", day:"numeric", year:"numeric"});
const cacheKey = "theory-relay-public-ledger-v2";
let records = [], synced = 0, busy = false, message = "Loading public records…", edit;
try {
  const cache = JSON.parse(localStorage.getItem(cacheKey));
  if (cache?.version === 1 && Array.isArray(cache.records) && cache.time > 0) {
    records = cache.records;
    synced = cache.time;
  }
} catch { /* Storage is optional for public reads. */ }
let board = makeBoard(records);

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function link(text, href, cls) {
  const a = el("a", text, cls);
  a.href = href;
  return a;
}
function button(text, fn, cls) {
  const b = el("button", text, cls);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function option(select, value, text) { select.add(new Option(text, value)); }
function topic(p) {
  const result = el("span",p.short,"topic");
  result.style.setProperty("--accent",p.color);
  return result;
}
function tokenText(q) {
  if (!synced) return "Usage unknown";
  return q.reported.length ? count(q.tokens,"token") : "No token report";
}
function claimText(q) {
  if (!synced) return "Claims unknown";
  return q.active ? count(q.active,"active claim") : "Open to claim";
}
function selectedQuestion() {
  const key = location.hash.slice(1);
  return key.startsWith("q/") ? board.find(q => "q/" + q.id === key) : null;
}
function qlink(q) { return "#q/" + q.id; }

function renderHome() {
  const filter = $("filter-program").value;
  const state = $("filter-state").value;
  const words = $("search").value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const cards = $("program-list");
  cards.replaceChildren();
  for (const p of programs) {
    const items = board.filter(q => q.program === p.id);
    const card = link(null, "#program/" + p.id, "program");
    card.style.setProperty("--accent",p.color);
    if (p.id === filter) card.setAttribute("aria-current","true");
    card.append(el("h3",p.name),el("p",p.prompt),el("small",count(items.length,"question")));
    cards.append(card);
  }
  const list = $("question-list");
  list.replaceChildren();
  for (const q of board) {
    if (filter && q.program !== filter) continue;
    if (state === "open" && (!synced || q.active || q.closed)) continue;
    if (state === "active" && !q.active || state === "spent" && !q.reported.length || state === "ideas" && q.kind !== "idea") continue;
    const haystack = [q.title,q.text,q.step,q.author,programFor(q.program).name,...q.events.flatMap(e=>[e.title,e.text,e.author,e.model])].join(" ").toLowerCase();
    if (!words.every(word => haystack.includes(word))) continue;
    const row = link(null, qlink(q), "question");
    row.append(topic(programFor(q.program)),el("span",q.title,"q-title"),el("span",[q.closed ? "Archived idea" : claimText(q),tokenText(q)].join(" · "),"meta"));
    list.append(row);
  }
  $("match-count").textContent = count(list.childElementCount,"matching question");
  if (!list.childElementCount) list.append(el("p","No matching questions. Try another filter or propose an idea.","empty"));
  const events = board.flatMap(q => [
    ...(q.kind === "idea" ? [{q,e:q}] : []),
    ...q.events.map(e => ({q,e}))
  ]).sort((a,b) => b.e.number - a.e.number);
  const measured = board.flatMap(q => q.reported);
  $("ledger-totals").textContent = synced
    ? count(measured.reduce((n,e) => n + e.tokens,0),"reported token") + " across " + count(measured.length,"usage report") + ". Unreported work is excluded."
    : "Token totals will appear when the shared records load.";
  $("sync").textContent = message;
  $("refresh").disabled = busy;
  const feed = $("feed");
  feed.replaceChildren();
  const status = $("review-filter").value;
  for (const {q,e} of events) {
    if (!status || (e.kind === "update" && (e.review?.verdict || "Awaiting review") === status)) feed.append(eventRow(q,e,true));
  }
  if (status && !feed.childElementCount && synced) feed.append(el("p","No results with this review status.","empty"));
  else if (!events.length) feed.append(el("p",synced ? "No contributions recorded yet. Pick a question to start an approach." : "Waiting for public records.","empty"));
}

function eventRow(q,e,showQuestion) {
  const row = el("div",null,"entry");
  const kind = e.kind === "idea" ? "Idea" : e.kind === "claim" ? "Claim" : e.outcome || "Progress";
  const heading = el("h4");
  heading.append(showQuestion ? link(q.title,qlink(q)) : document.createTextNode(e.title));
  const meta = el("p",null,"muted");
  const usage = e.kind === "update" ? (e.tokens === null ? "tokens unreported" : count(e.tokens,"token")) : "";
  meta.append(document.createTextNode([kind,"@" + e.author,date(e.date),e.model,usage].filter(Boolean).join(" · ") + " · "),link("Record #" + e.number,issues + "/" + e.number));
  row.append(heading,meta);
  if (showQuestion && e.kind !== "idea") row.append(el("strong",e.title));
  row.append(el("p",e.text));
  if (e.route) row.append(el("small","Related claim #" + e.route + " "));
  if (e.url) row.append(link("Evidence",e.url));
  if (e.kind === "update") {
    const review = el("div",null,"review");
    review.append(el("strong",e.review?.verdict || "Awaiting review"));
    if (e.review) {
      review.append(el("p",e.review.text),link("Review by @" + e.review.author,issues + "/" + e.review.number));
      if (e.review.url) review.append(document.createTextNode(" · "),link("Review evidence",e.review.url));
    }
    if (e.revision) review.append(button("Maintainer review",()=>openForm("review",q,e)));
    row.append(review);
  }
  return row;
}

function renderDetail(q) {
  const d = $("detail");
  const inner = el("div",null,"detail-inner");
  const p = programFor(q.program);
  inner.style.setProperty("--accent",p.color);
  const top = el("div",null,"row-top");
  top.append(link("All program questions","#program/" + p.id),topic(p));
  const title = el("h1",q.title);
  title.tabIndex = -1;
  inner.append(top,title,el("p",q.text,"lede"));
  if (q.step) {
    const first = el("div",null,"first");
    first.append(el("strong","First calculation"),el("div",q.step));
    inner.append(first);
  }
  if (q.source) {
    const refs = el("p");
    refs.append(link("Starting reference",q.source));
    if (q.other) refs.append(document.createTextNode(" · "),link("Companion paper",q.other));
    inner.append(refs);
  }
  if (q.kind === "idea") inner.append(link("Proposed by @" + q.author + " · #" + q.number,issues + "/" + q.number));
  const actions = el("div",null,"action-row");
  if (!q.closed) actions.append(button("Claim an approach",()=>openForm("claim",q),"primary"));
  actions.append(button("Log progress & tokens",()=>openForm("update",q)),button("Copy research brief",()=>copyBrief(q)));
  const copyStatus = el("p","","muted"); copyStatus.id = "copy-status"; copyStatus.setAttribute("role","status");
  inner.append(actions,copyStatus,el("p","Claims are public and non-exclusive. Different approaches can run in parallel.","muted"));
  inner.append(el("h2","Approaches"),el("p",q.closed ? "This idea was archived by its author or a maintainer." : claimText(q),"muted"));
  for (const c of q.claims) {
    const row = el("div",null,"entry");
    row.append(el("h4",c.title),el("p","@" + c.author + " · " + c.status + " · " + date(c.date),"muted"),el("p",c.text),link("Claim #" + c.number,issues + "/" + c.number));
    if (c.url) row.append(document.createTextNode(" · "),link("Reference",c.url));
    inner.append(row);
  }
  const section = el("div",null,"row-top");
  section.append(el("h2","Progress & token log"),button("Refresh records",()=>sync()));
  inner.append(section,el("p",tokenText(q) + " · " + message,"muted"));
  if (!q.updates.length) inner.append(el("p",synced ? "No progress updates recorded yet." : "Waiting for public records.","empty"));
  for (const e of [...q.updates].reverse()) inner.append(eventRow(q,e,false));
  d.replaceChildren(inner);
}
async function copyBrief(q) {
  const lines=[programFor(q.program).name,q.title,q.text,q.step && "First calculation: " + q.step,q.source && new URL(q.source,location.href).href,q.other,tokenText(q),...q.events.map(e => [e.kind,"@" + e.author,e.title,e.text,e.outcome,e.kind === "update" && (e.review?.verdict || "Awaiting review"),e.review?.text,e.model,e.tokens != null && count(e.tokens,"token"),e.url].filter(x=>x!==false&&x!=null&&x!=="").join(" · "))];
  const brief = lines.filter(Boolean).join("\n\n");
  try { await navigator.clipboard.writeText(brief); $("copy-status").textContent = "Research brief copied."; }
  catch { const t=el("textarea"); t.value=brief; t.setAttribute("aria-label","Research brief"); $("copy-status").replaceChildren(t); t.select(); }
}
function render(viewChanged=false) {
  const key = location.hash.slice(1);
  const isQuestion = key.startsWith("q/");
  const selected = selectedQuestion();
  $("home").hidden = isQuestion;
  $("detail").hidden = !isQuestion;
  if (isQuestion) {
    if (selected) renderDetail(selected);
    else {
      const d=$("detail"); d.replaceChildren(el("h1","Question unavailable"),el("p",busy ? "Loading shared questions…" : message),link("Return to question board","#questions"),document.createTextNode(" · "),button("Refresh records",()=>sync()));
    }
    if (viewChanged) { window.scrollTo(0,0); $("detail").querySelector("h1")?.focus({preventScroll:true}); }
  } else {
    if (viewChanged && key.startsWith("program/")) $("filter-program").value = programFor(key.slice(8))?.id || "";
    renderHome();
    if (viewChanged) {
      const target = key.startsWith("program/") ? "questions" : key;
      if (["questions","activity","programs","main"].includes(target)) $(target).scrollIntoView();
    }
  }
}
async function sync() {
  if (busy) return;
  busy = true; message = "Checking shared records…"; render();
  try {
    const fresh = await readSharedIssues();
    board = makeBoard(fresh);
    records = fresh; synced = Date.now();
    message = "Synced " + new Date(synced).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"}) + ".";
    try { localStorage.setItem(cacheKey,JSON.stringify({version:1,records,time:synced})); } catch { /* Reads work without a cache. */ }
  } catch {
    message = synced ? "GitHub is unavailable. Showing the last successful sync from " + new Date(synced).toLocaleString() + "." : "Shared records could not load. Retry or open the public ledger on GitHub.";
  } finally { busy=false; render(); }
}

function openForm(kind,q=null,result=null) {
  const form=$("contribution");
  edit={kind,q,result};
  form.reset();
  $("form-error").textContent="";
  $("form-title").textContent={idea:"Propose an idea",claim:"Claim an approach",update:"Log progress & tokens",review:"Review a result"}[kind];
  $("form-context").textContent=q ? q.title : "A new question appears on the public board after you publish it.";
  $("program-field").hidden=kind!=="idea";
  $("form-program").value=q?.program || $("filter-program").value || programs[0].id;
  $("title-label").textContent={idea:"Research question",claim:"Name your approach",update:"Summarize this update",review:"Review title"}[kind];
  $("body-label").textContent={idea:"Idea, assumptions and first check",claim:"What will you try first?",update:"What did you try, what happened, and what should someone try next?",review:"Which step did you check, and what evidence supports your decision?"}[kind];
  const review=kind==="review";
  $("verdict-field").hidden=!review;
  $("title-field").hidden=review;
  if (review) {
    $("form-name").value="Review of record #" + result.number;
    $("form-context").textContent=result.title + " · Reviewer: @xingyang-yu. This decision applies to the current version of the submitted result.";
  }
  const update=kind==="update";
  $("route-field").hidden=$("outcome-field").hidden=$("usage-fields").hidden=!update;
  $("form-route").replaceChildren(); option($("form-route"),"","Independent update");
  for (const c of q?.claims || []) option($("form-route"),String(c.number),c.title+" · @"+c.author);
  $("editor").showModal(); $(review ? "form-verdict" : "form-name").focus();
}
$("contribution").addEventListener("submit",event=>{
  event.preventDefault();
  const {kind,q,result}=edit;
  const title=$("form-name").value.trim(), note=$("form-body").value.trim();
  const url=$("form-url").value.trim();
  if (!title || !note || (url && !publicUrl(url))) { $("form-error").textContent="Enter a title, a description and an HTTP(S) reference if supplied."; return; }
  const meta={kind, program:q?.program || $("form-program").value};
  if (q) meta.question=q.id;
  if (url) meta.url=url;
  if (kind==="review") {
    meta.target=result.number;
    meta.revision=result.revision;
    meta.verdict=$("form-verdict").value;
  }
  if (kind==="update") {
    meta.route=Number($("form-route").value)||null;
    meta.outcome=$("form-outcome").value;
    meta.model=$("form-model").value.trim();
    meta.tokens=$("form-tokens").value==="" ? null : Number($("form-tokens").value);
  }
  const target=submissionUrl(meta,title,note);
  if (target.length>7800) { $("form-error").textContent="This exceeds GitHub’s prefilled link length. Shorten the description and put longer notes in the evidence link."; return; }
  const a=link("Review on GitHub",target); a.target="_blank"; a.rel="noopener"; a.click();
  $("editor").close();
});
for (const p of programs) {
  option($("filter-program"),p.id,p.name);
  option($("form-program"),p.id,p.name);
}
for (const verdict of verdicts) option($("form-verdict"),verdict,verdict);
$("review-filter").onchange=()=>renderHome();
for (const status of outcomes) option($("form-outcome"),status,status);
$("dismiss").onclick=()=>$("editor").close();
$("hero-idea").onclick=$("board-idea").onclick=()=>openForm("idea");
$("refresh").onclick=()=>sync();
$("filter-program").onchange=()=>{
  const id=$("filter-program").value;
  history.replaceState(null,"",id ? "#program/" + id : "#questions");
  render();
};
$("search").oninput=$("filter-state").onchange=()=>renderHome();
function navigate() {
  if (["#contents","#about","#chapters"].includes(location.hash)) {
    location.replace("https://xingyangyu.com/3d-gravity/notebook.html" + location.hash);
    return false;
  }
  render(true);
  return true;
}
window.addEventListener("hashchange",navigate);
document.addEventListener("visibilitychange",()=>{ if (!document.hidden && Date.now()-synced>15000) sync(); });
setInterval(()=>{ if (!document.hidden) sync(); }, 150000);
if (navigate()) sync();

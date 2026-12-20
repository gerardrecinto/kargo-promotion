const REPO = "https://github.com/gerardrecinto/kargo-promotion";
const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- page chrome: reveal, counters, parallax background ---------- */
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.classList.add("in");
  e.target.querySelectorAll(".branch").forEach((b, i) => setTimeout(() => { b.classList.add("lit"); const f = b.querySelector(".bar i"); f.style.width = f.dataset.w; }, reduced ? 0 : 140 * i));
  io.unobserve(e.target);
}), { threshold: 0.12 });
document.querySelectorAll(".panel").forEach((p) => io.observe(p));

(function bg() {
  const c = $("#bg"), x = c.getContext("2d");
  let w, h, dots = [], mx = 0.5;
  const size = () => { w = c.width = innerWidth; h = c.height = innerHeight; dots = Array.from({ length: Math.min(70, Math.floor(w / 20)) }, () => ({ x: Math.random() * w, y: Math.random() * h, v: 0.15 + Math.random() * 0.6, r: 0.6 + Math.random() * 1.6, p: Math.random() })); };
  size(); addEventListener("resize", size);
  addEventListener("pointermove", (e) => { mx = e.clientX / innerWidth; }, { passive: true });
  function frame() {
    x.clearRect(0, 0, w, h);
    for (const d of dots) {
      d.x += d.v * (reduced ? 0 : 1); if (d.x > w + 10) { d.x = -10; d.y = Math.random() * h; }
      const px = d.x + (mx - 0.5) * 30 * d.v;
      x.beginPath(); x.arc(px, d.y, d.r, 0, 6.283);
      x.fillStyle = `hsla(${190 + d.p * 70},100%,70%,${0.25 + d.p * 0.45})`; x.fill();
      x.beginPath(); x.moveTo(px - 18 * d.v, d.y); x.lineTo(px, d.y); x.strokeStyle = `hsla(${190 + d.p * 70},100%,70%,.12)`; x.stroke();
    }
    if (!reduced && !document.hidden) requestAnimationFrame(frame);
  }
  frame();
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !reduced) frame(); });
})();

const fx = (() => {
  const c = $("#fx"), x = c.getContext("2d"); let ps = [], on = false;
  const size = () => { c.width = innerWidth; c.height = innerHeight; }; size(); addEventListener("resize", size);
  function loop() {
    x.clearRect(0, 0, c.width, c.height);
    ps = ps.filter((p) => p.l > 0);
    for (const p of ps) { p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.l -= 1; x.globalAlpha = Math.max(0, p.l / p.m); x.fillStyle = p.c; x.fillRect(p.x, p.y, p.s, p.s); }
    x.globalAlpha = 1;
    if (ps.length) requestAnimationFrame(loop); else on = false;
  }
  return (cx, cy, color, n = 36) => {
    if (reduced) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 1 + Math.random() * 5; ps.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, s: 2 + Math.random() * 3, l: 40 + Math.random() * 30, m: 70, c: color }); }
    if (!on) { on = true; loop(); }
  };
})();

/* ---------- Kargo cards ---------- */
const CARDS = [
  ["Project", "A namespace plus policy. Everything below lives inside it, and it decides which stages auto-promote.", "kargo/00-project.yaml"],
  ["Warehouse", "Watches an image repo and a Git branch. Each new combination becomes Freight.", "kargo/10-warehouse.yaml"],
  ["Freight", "An immutable bundle: image tag plus config commit. They move together, so nobody ships a new image with old config.", "kargo/10-warehouse.yaml"],
  ["Stage", "An environment in the pipeline. requestedFreight says where its Freight may come from: the warehouse, or the stage upstream.", "kargo/40-stages.yaml"],
  ["Promotion", "One run of the steps that moves one Freight into one Stage. A record you can read later, not a button press that vanishes.", "kargo/40-stages.yaml"],
  ["PromotionTask", "Reusable steps: git-clone, helm-template, git-commit, git-push, argocd-update. Prod adds git-open-pr and git-wait-for-pr.", "kargo/20-promotion-task.yaml"],
  ["Verification", "An Argo Rollouts AnalysisTemplate run after each promotion. Fails, and the Freight cannot go downstream.", "kargo/30-analysis.yaml"],
];
$("#cards").innerHTML = CARDS.map(([t, d, f]) => `<button class="fc" aria-pressed="false" aria-label="${t}: flip card"><div class="front"><h3>${t}</h3><small>tap to flip</small></div><div class="back"><p>${d}</p><small><a href="${REPO}/blob/main/${f}" onclick="event.stopPropagation()">${f}</a></small></div></button>`).join("");
document.querySelectorAll(".fc").forEach((b) => b.addEventListener("click", () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true")));

/* ---------- JD skill tree: every node points at proof ---------- */
const H = (p, note) => ({ s: "here", p, note });
const L = (repo, note) => ({ s: "linked", repo, note });
const TREE = {
  "CI/CD and automation": {
    "GitHub Actions": H(".github/workflows/ci.yml", "workflow_call, matrix, concurrency, OIDC-ready permissions"),
    "Reusable workflows": H(".github/workflows/go-service.yml", "one workflow any Go service calls"),
    "Dagger": H("ci/main.go", "test, build, scan, check as Go functions"),
    "Jenkins": L("jenkins-cicd-shared-library", "shared library, Jenkinsfiles"),
    "GitLab CI": L("devsecops-release", "GitLab CI components"),
    "Release automation": H(".github/workflows/ci.yml", "tag v* builds, signs, publishes"),
  },
  "Cloud and infrastructure": {
    "Kubernetes": H("kind/cluster.yaml", "kind cluster, 3 stage namespaces"),
    "Docker": H("app/Dockerfile", "multi-stage, distroless, nonroot"),
    "Terraform": H("terraform/addons/main.tf", "Argo CD, Kargo, Prometheus, Grafana as code"),
    "AWS": H("terraform/aws/main.tf", "ECR and GitHub OIDC role. Validated, not applied"),
    "Microservices": H("deploy/chart/promo-api", "Helm chart, one service per stage"),
    "Linux": L("ingest-node", "Ansible, ZFS, NFS, Slurm on real kernels"),
  },
  "Languages": {
    "Go": H("app/main.go", "service with Prometheus metrics, race tests"),
    "Python": H("tools/check_kargo_manifests.py", "manifest cross-checker with tests"),
    "Bash": H("scripts/bootstrap.sh", "idempotent, shellcheck clean"),
    "Java": L("glucose-pipeline", "Java service with REST API"),
  },
  "Build and deploy": {
    "Helm": H("deploy/chart/promo-api", "values per stage, rendered by Kargo"),
    "GitOps": H("argocd/applicationset.yaml", "Argo CD ApplicationSet, one app per stage"),
    "Kargo promotion": H("kargo/", "warehouse, stages, task, verification"),
    "Artifact repos": H("terraform/aws/main.tf", "GHCR here, ECR in code, immutable tags"),
    "Artifactory": L("mobilepipe", "checksummed uploads"),
  },
  "Security and quality": {
    "SAST": H(".github/workflows/codeql.yml", "CodeQL for Go, Python, Actions, plus gosec in lint"),
    "SCA": H(".github/workflows/go-service.yml", "govulncheck on reachable code"),
    "Container scanning": H(".github/workflows/go-service.yml", "Trivy on the pushed digest"),
    "Code quality": H("app/.golangci.yml", "golangci-lint and a coverage floor"),
    "Secrets and signing": H(".github/workflows/ci.yml", "gitleaks, cosign keyless, nonroot read-only pod"),
  },
  "Observability": {
    "Prometheus": H("observability/alerts.yaml", "alert rules with promtool unit tests"),
    "Grafana": H("observability/dashboard.json", "request rate, success ratio, p95"),
    "Verification metrics": H("kargo/30-analysis.yaml", "success ratio gates promotion"),
    "Centralized logging": L("otel-observability", "OpenTelemetry to Loki"),
  },
};
$("#tree").innerHTML = Object.entries(TREE).map(([branch, nodes]) => {
  const items = Object.entries(nodes);
  const done = items.filter(([, n]) => n.s !== "gap").length;
  return `<div class="branch"><h3>${branch}</h3><div class="bar"><i data-w="${Math.round((done / items.length) * 100)}%"></i></div>` + items.map(([name, n]) => {
    const href = n.s === "here" ? `${REPO}/blob/main/${n.p}` : `https://github.com/gerardrecinto/${n.repo}`;
    return `<a class="n ${n.s}" href="${href}">${name}<small>${n.note}${n.s === "linked" ? ` (${n.repo})` : ""}</small></a>`;
  }).join("") + `</div>`;
}).join("");

/* ---------- recorded run ---------- */
fetch("run.json").then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
  if (d.lede) $("#run-lede").textContent = d.lede;
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  $("#run-body").innerHTML = d.cards.map((c) => `<figure class="run-card ${c.wide ? "wide" : ""}" style="margin:0"><h3>${esc(c.title)}</h3>` + (c.src ? `<img loading="lazy" src="${c.src}" alt="${esc(c.alt || c.title)}">` : `<pre>${esc(c.body)}</pre>`) + (c.caption ? `<p>${esc(c.caption)}</p>` : "") + `</figure>`).join("");
}).catch(() => { $("#run-body").innerHTML = `<p class="muted">Recorded run not published yet. Run it yourself: <code>make up</code>.</p>`; });

/* ---------- the game ---------- */
const sleepRaw = (ms) => new Promise((r) => setTimeout(r, ms));
const speed = () => Number($("#speed").value);
const sleep = (ms) => sleepRaw(ms / speed());
const game = $("#game"), logEl = $("#log"), crate = $("#crate"), lane = $("#lane");
const S = { n: 0, busy: false, brk: false, shipped: 0, blocked: 0, streak: 0, lastGood: null, blocking: null, clock: 0, flow: 0, mergeResolve: null, prNo: 41 };
const STAGES = ["dev", "staging", "prod"];
const el = (id) => document.getElementById(id);
const meters = (st) => (el("m-" + st).innerHTML = `<div class="meter" data-k="load">smoke-load <span>0/140</span><div class="bar"><i></i></div></div><div class="meter" data-k="ratio">success-ratio <span>-</span><div class="bar"><i></i></div></div>`);
STAGES.forEach(meters);

function log(msg, cls = "") {
  S.clock += 1 + Math.floor(Math.random() * 3);
  const d = document.createElement("div"); const t = new Date(S.clock * 1000).toISOString().slice(14, 19);
  d.innerHTML = `<span class="t">${t}</span> <span class="${cls}">${msg}</span>`; logEl.appendChild(d); logEl.scrollTop = logEl.scrollHeight;
  while (logEl.children.length > 120) logEl.firstChild.remove();
}
function setChip(id, text, cls = "") { const c = el("c-" + id); c.textContent = text; c.className = "chip " + cls; }
function nodeState(id, cls) { const n = el("n-" + id); n.classList.remove("active", "ok", "bad", "wait"); if (cls) n.classList.add(cls); }
function link(i, on) { document.querySelector(`.link[data-l="${i}"]`).classList.toggle("on", on); }
function bump(id) { const c = el(id).parentElement; c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
function hud() { el("s-shipped").textContent = S.shipped; el("s-blocked").textContent = S.blocked; el("s-streak").textContent = S.streak; el("s-err").textContent = S.brk ? "50%" : "0%"; }
function toast(t, sub = "", cls = "") { const d = document.createElement("div"); d.className = "toast " + cls; d.innerHTML = `${t}<small>${sub}</small>`; el("toasts").appendChild(d); setTimeout(() => d.remove(), 3100); }

let ac;
function tone(f, d = 0.12, type = "square", v = 0.04, at = 0) {
  if (el("b-sound").getAttribute("aria-pressed") !== "true") return;
  ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.value = v;
  o.connect(g).connect(ac.destination); const t = ac.currentTime + at; o.start(t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.stop(t + d);
}
const sfx = { tick: () => tone(880, 0.05), ok: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, "triangle", 0.06, i * 0.07)), bad: () => { tone(110, 0.35, "sawtooth", 0.07); tone(87, 0.4, "square", 0.05, 0.1); }, wait: () => tone(440, 0.2, "sine", 0.05) };

function rumble(ms, strong = 1, weak = 0.6) {
  const k = Number($("#shake").value) / 100; if (!k || reduced) return;
  navigator.vibrate?.(ms * k);
  for (const gp of navigator.getGamepads?.() || []) gp?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strong * k, weakMagnitude: weak * k });
}
function shake() {
  const k = Number($("#shake").value) / 100; if (!k || reduced) return;
  const a = 10 * k; game.animate([{ transform: "translate(0,0)" }, { transform: `translate(${-a}px,${a / 2}px)` }, { transform: `translate(${a}px,${-a / 2}px)` }, { transform: `translate(${-a / 2}px,${a / 3}px)` }, { transform: "translate(0,0)" }], { duration: 380, easing: "ease-out" });
}
function center(node) { const r = node.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

let crateAt = { x: 0, y: 0 };
async function flyTo(node, label) {
  const lr = lane.getBoundingClientRect(), nr = node.getBoundingClientRect(), cr = crate.getBoundingClientRect();
  const to = { x: nr.left - lr.left + nr.width / 2 - (cr.width || 90) / 2, y: nr.top - lr.top - 12 };
  crate.hidden = false;
  if (label) { $("#crate-tag").textContent = label.tag; $("#crate-sub").textContent = `image + ${label.commit}`; }
  if (reduced) { crate.style.transform = `translate(${to.x}px,${to.y}px)`; crateAt = to; return; }
  const a = crate.animate([{ transform: `translate(${crateAt.x}px,${crateAt.y}px) scale(1)` }, { transform: `translate(${(crateAt.x + to.x) / 2}px,${Math.min(crateAt.y, to.y) - 26}px) scale(1.12)` }, { transform: `translate(${to.x}px,${to.y}px) scale(1)` }], { duration: 650 / speed(), easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" });
  await a.finished; crate.style.transform = `translate(${to.x}px,${to.y}px)`; a.cancel(); crateAt = to;
}
class Cancel extends Error {}
const alive = (id) => { if (id !== S.flow) throw new Cancel(); };

async function verify(stage, fr, id) {
  const m = el("m-" + stage); const load = $('[data-k="load"]', m), ratio = $('[data-k="ratio"]', m);
  const err = fr.broken ? 0.5 : 0; let ok = 0, bad = 0;
  setChip(stage, "verifying", "run");
  for (let i = 1; i <= 140; i++) {
    if (Math.random() < err) bad++; else ok++;
    load.firstElementChild.textContent = `${i}/140 (${bad} bad)`; load.querySelector("i").style.width = (i / 140) * 100 + "%";
    if (i % 28 === 0) { sfx.tick(); await sleep(70); alive(id); } else await sleepRaw(8);
  }
  const loadOk = bad <= 7; load.classList.add(loadOk ? "ok" : "bad");
  log(`AnalysisRun ${stage}.smoke-load: ok=${ok} bad=${bad} ${loadOk ? "Successful" : "Failed"}`, loadOk ? "ok" : "bad");
  let pass = loadOk;
  for (let s = 1; s <= 3; s++) {
    await sleep(360); alive(id);
    const r = fr.broken ? 0.46 + Math.random() * 0.1 : 0.985 + Math.random() * 0.015;
    ratio.firstElementChild.textContent = r.toFixed(3); ratio.querySelector("i").style.width = r * 100 + "%";
    if (r < 0.95) { pass = false; ratio.classList.add("bad"); log(`AnalysisRun ${stage}.success-ratio sample ${s}: ${r.toFixed(3)} < 0.95 Failed`, "bad"); break; }
    ratio.classList.add("ok"); sfx.tick();
  }
  if (pass) log(`AnalysisRun ${stage}: Successful. ${fr.tag} is now verified in ${stage}`, "ok");
  return pass;
}

async function promoteTo(stage, fr, id) {
  const i = STAGES.indexOf(stage), node = el("n-" + stage);
  meters(stage); nodeState(stage, "active"); link(i, true); setChip(stage, "promoting", "run");
  await flyTo(node, fr); alive(id);
  const steps = ["git-clone", "git-clear", "helm-template", "git-commit", "git-push"];
  log(`Promotion ${stage}.${fr.tag}: started`, "step");
  for (const s of steps) { log(`  step ${s}`, "step"); sfx.tick(); await sleep(230); alive(id); }
  if (stage === "prod") {
    S.prNo++; log(`  step git-open-pr -> #${S.prNo} "Promote ${fr.tag} to prod"`, "wait");
    log(`  step git-wait-for-pr #${S.prNo}: waiting for a human to merge`, "wait");
    nodeState(stage, "wait"); setChip(stage, `PR #${S.prNo} open`, "wait"); el("pr-flag").textContent = `PR #${S.prNo} open`; sfx.wait();
    el("b-merge").disabled = false; toast("Prod is gated", `Merge PR #${S.prNo} to continue`);
    await new Promise((res) => { S.mergeResolve = res; }); alive(id);
    el("b-merge").disabled = true; el("pr-flag").textContent = "PR gate"; nodeState(stage, "active");
    log(`  step git-wait-for-pr #${S.prNo}: merged`, "ok");
  }
  log("  step argocd-update: app synced, Healthy", "step"); await sleep(260); alive(id);
  link(i, false);
  const ok = await verify(stage, fr, id); alive(id);
  if (ok) { nodeState(stage, "ok"); setChip(stage, fr.tag, "ok"); const c = center(node); fx(c.x, c.y, "#4dffa6", 30); sfx.ok(); }
  else { nodeState(stage, "bad"); setChip(stage, `${fr.tag} failed`, "bad"); crate.classList.add("bad"); const c = center(node); fx(c.x, c.y, "#ff4d6d", 60); shake(); rumble(320); sfx.bad(); game.classList.remove("flash-bad"); void game.offsetWidth; game.classList.add("flash-bad"); }
  return ok;
}

async function run(fr, from = 0, single = false) {
  const id = ++S.flow; S.busy = true; crate.classList.remove("bad"); el("b-rollback").disabled = true;
  try {
    for (const st of single ? [STAGES[from]] : STAGES.slice(from)) {
      const ok = await promoteTo(st, fr, id);
      if (!ok) {
        S.blocked++; S.streak = 0; bump("s-blocked"); hud();
        log(`${fr.tag} is NOT verified in ${st}. Kargo will not offer it to ${STAGES[STAGES.indexOf(st) + 1] || "anything downstream"}.`, "bad");
        toast("Blocked in " + st, `${fr.tag} cannot go downstream`, "bad");
        S.blocking = { stage: st, fr }; el("b-rollback").disabled = !S.lastGood; if (!S.lastGood) log("No earlier verified Freight to roll back to. Release a good build first.", "wait");
        return;
      }
    }
    if (single) { S.blocking = null; log(`${fr.tag} is verified in ${STAGES[from]} again. Later stages never left it.`, "ok"); toast("Rolled back", `${STAGES[from]} runs ${fr.tag}`); const c0 = center(el("n-" + STAGES[from])); fx(c0.x, c0.y, "#a58bff", 40); return; }
    S.shipped++; S.streak++; S.lastGood = fr; S.blocking = null; bump("s-shipped"); bump("s-streak"); hud();
    log(`${fr.tag} is live in prod. Freight verified in dev, staging and prod.`, "ok"); toast("SHIPPED " + fr.tag, "dev, staging, prod all verified");
    game.classList.remove("flash-ok"); void game.offsetWidth; game.classList.add("flash-ok");
    const c = center(el("n-prod")); fx(c.x, c.y, "#57e3ff", 70);
    if (S.streak > 0 && S.streak % 3 === 0) setTimeout(() => toast("Achievement: 3 clean releases", "streak " + S.streak), 600);
  } catch (e) { if (!(e instanceof Cancel)) throw e; }
  finally { if (id === S.flow) S.busy = false; }
}

function release() {
  if (S.busy && !S.mergeResolve) { toast("Pipeline busy", "wait for verification"); return; }
  if (S.mergeResolve) { log(`PR #${S.prNo} closed, superseded by a newer Freight`, "wait"); S.mergeResolve = null; el("b-merge").disabled = true; el("pr-flag").textContent = "PR gate"; }
  STAGES.forEach((s) => { nodeState(s, ""); });
  const fr = { tag: `v0.${++S.n}.0`, commit: Math.random().toString(16).slice(2, 9), broken: S.brk };
  log(`CI tagged ${fr.tag}${fr.broken ? " (50% error rate in this build)" : ""}`, fr.broken ? "bad" : "step");
  setChip("wh", "discovered " + fr.tag, "run"); nodeState("wh", "active"); setTimeout(() => nodeState("wh", ""), 900 / speed());
  log(`Warehouse promo-api: new Freight ${fr.tag} + commit ${fr.commit}`, "step");
  crateAt = { x: 0, y: 0 }; crate.style.transform = ""; crate.hidden = true;
  const wh = el("n-wh"), lr = lane.getBoundingClientRect(), wr = wh.getBoundingClientRect();
  crateAt = { x: wr.left - lr.left + wr.width / 2 - 45, y: wr.top - lr.top - 12 };
  run(fr, 0);
}
function merge() { if (S.mergeResolve) { const r = S.mergeResolve; S.mergeResolve = null; toast(`PR #${S.prNo} merged`, "reviewer approved"); r(); } }
function toggleBreak() { S.brk = !S.brk; el("b-break").setAttribute("aria-pressed", S.brk); hud(); log(S.brk ? "Next build ships with a 50% error rate" : "Failure injection off", S.brk ? "bad" : "step"); }
function rollback() {
  if (!S.blocking || !S.lastGood) return;
  const fr = S.lastGood; log(`Rollback: promote earlier verified Freight ${fr.tag} to ${S.blocking.stage}. Git history keeps both promotions.`, "wait");
  const from = STAGES.indexOf(S.blocking.stage); S.brk = false; el("b-break").setAttribute("aria-pressed", false); hud();
  STAGES.slice(from).forEach((s) => nodeState(s, ""));
  const nr = el("n-" + STAGES[from]).getBoundingClientRect(), lr = lane.getBoundingClientRect(); crateAt = { x: nr.left - lr.left + 20, y: nr.top - lr.top - 40 };
  run({ ...fr }, from, true);
}
el("b-release").onclick = release; el("b-merge").onclick = merge; el("b-break").onclick = toggleBreak; el("b-rollback").onclick = rollback;
el("b-sound").onclick = (e) => { const on = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", on); e.currentTarget.textContent = on ? "Sound on" : "Sound off"; if (on) sfx.ok(); };
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  if (e.code === "Space" && !["BUTTON", "SELECT", "INPUT", "A"].includes(tag)) { e.preventDefault(); release(); }
  else if (e.key === "m" || e.key === "M") merge(); else if (e.key === "b" || e.key === "B") toggleBreak(); else if (e.key === "r" || e.key === "R") rollback();
});
/* controller: cross release, circle merge, square break, triangle rollback */
let prev = [];
function poll() {
  const gp = [...(navigator.getGamepads?.() || [])].find(Boolean);
  if (gp) { [release, merge, toggleBreak, rollback].forEach((fn, i) => { const p = gp.buttons[i]?.pressed; if (p && !prev[i]) fn(); prev[i] = p; }); }
  requestAnimationFrame(poll);
}
addEventListener("gamepadconnected", (e) => { el("pad-state").textContent = `Controller connected: ${e.gamepad.id.split("(")[0].trim()}.`; });
addEventListener("gamepaddisconnected", () => { el("pad-state").textContent = "Controller disconnected."; });
poll(); hud(); log("Ready. Press Space or the Release button.", "step");

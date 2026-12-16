import { connect, disconnect } from "./pm.js";
import { createAccount, deleteAccount, loadRecords, onUserChanged, resetPassword, saveRecord, signIn, signOutUser } from "./firebase-client.js";
const $ = (selector) => document.querySelector(selector);
const main = $("main"),
  storage = localStorage;
const read = (key, fallback) =>
  JSON.parse(storage.getItem(key) ?? JSON.stringify(fallback));
const save = (key, value) => storage.setItem(key, JSON.stringify(value));
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const time = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const sports = ["Row", "Ski", "Bike", "Run"];
const options = (list, current) =>
  list
    .map((x) => `<option ${x === current ? "selected" : ""}>${x}</option>`)
    .join("");
const block = (
  count = 5,
  value = 120,
  rest = 60,
  unit = "s",
  phase = "Work",
) => ({ phase, count, value, rest, unit });
const sample = (name, sport, ...args) => ({
  name,
  sport,
  blocks: [block(...args)],
});
const samples = [
  sample("Power intervals", "Row", 5, 500, 60, "m"),
  sample("Aerobic base", "Bike", 1, 1800, 0),
  sample("Sprint repeats", "Ski", 8, 30, 30),
  sample("Tempo run", "Run", 3, 360, 90),
];
const id = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
let key = null,
  firebaseUser = null,
  profile = { links: [] },
  session,
  timer,
  audio;
const bucket = () => (key ? "accountData" : "guestData");
window.addEventListener("storage", (e) => {
  if (!e.key || e.key === "accountKey") location.reload();
});
if (!storage.guestData) {
  save("guestData", [
    ...read("ergflow-plans", []).map(([n, s, ...args]) => ({
      ...sample(n, s, ...args),
      id: id(),
    })),
    ...read("ergflow-results", []).map(([name, sport, date, seconds, m]) => ({
      id: id(),
      name,
      sport,
      date,
      seconds,
      meters: Number(m),
    })),
  ]);
}
const records = () => read(bucket(), []);
const notice = (msg) => ($("#notice").textContent = msg);
function add(record) {
  save(bucket(), [record, ...records()]);
  if (firebaseUser) saveRecord(firebaseUser.uid, record).catch((e) => notice("Saved on this device. Cloud sync failed: " + e.message));
}
async function request(action, p = {}, credential = key) {
  const headers = {
    Authorization: credential || "",
    "Content-Type": "application/json",
  };
  const res = window.nativeApp
    ? await window.nativeApp.api(action, headers, p)
    : await fetch("/api/" + action, {
        method: "POST",
        headers,
        body: JSON.stringify(p),
      });
  if (!res.ok)
    throw Error(
      {
        401: "Account key rejected.",
        409: "Expired invitation or conflicting record. Local records retained.",
        403: "Sharing permission revoked.",
        413: "Sync limit reached. Export your records.",
      }[res.status] || "Server unavailable or invalid request.",
    );
  return res.json();
}
async function sync(
  action = "sync",
  payload = { records: records() },
  refresh = false,
) {
  const owner = key;
  try {
    const data = await request(action, payload);
    if (!owner || key !== owner || owner !== storage.accountKey) return;
    profile = data;
    const merged = new Map(
      [...data.records, ...records()].map((r) => [r.id, r]),
    );
    save(bucket(), [...merged.values()].reverse());
    if (refresh && location.hash === "#account") render();
  } catch (e) {
    notice(e.message + " Retry from Account.");
  }
}
function account() {
  if (firebaseUser) {
    const user = firebaseUser;
    main.innerHTML = `<section class="account-card"><small>ATHLETE ACCOUNT</small><h2>Welcome${user.displayName ? `, ${esc(user.displayName)}` : " back"}</h2><p>${esc(user.email)}</p><p>Your workouts and training log sync to your private account. Your account and profile appear in Firebase Authentication → Users; training records are under Firestore → users → your account ID → records.</p><div class="actions"><button id="refresh" class="primary">Sync this device</button><button id="logout">Sign out</button></div><details class="account-delete"><summary>Delete account and cloud data</summary><p>This permanently deletes your Firebase account, profile and synced training records. Local guest data on other devices is not affected.</p><button type="button" class="danger" id="delete-account">Permanently delete my account</button></details><p class="muted">Your records are private to this signed-in account.</p></section>`;
    $("#logout").onclick = () => signOutUser();
    $("#delete-account").onclick = async () => {
      if (!confirm("Permanently delete your account, profile and all cloud training records? This cannot be undone.")) return;
      try { await deleteAccount(); storage.removeItem("accountData"); notice("Account and cloud training data deleted."); }
      catch (e) { notice(authError(e)); }
    };
    $("#refresh").onclick = async () => {
      try {
        const cloud = await loadRecords(user.uid);
        const merged = new Map([...cloud, ...read("guestData", []), ...read("accountData", [])].map((r) => [r.id, r]));
        save("accountData", [...merged.values()]);
        await Promise.all([...merged.values()].map((r) => saveRecord(user.uid, r)));
        notice("Account synced. Your workouts and results are saved.");
        render();
      } catch (e) { notice("Cloud sync failed: " + e.message); }
    };
    return;
  }
  main.innerHTML = `<section class="account-card"><small>ERGflow account</small><h2>Sign in and keep your training with you</h2><p>Create an account to sync workouts and session results between devices. Guest training stays on this device until you sign in and sync.</p><div class="auth-tabs"><button id="show-signin" class="selected">Sign in</button><button id="show-signup">Create account</button></div><form id="auth-form"><label id="name-wrap" hidden>Your name<input name="name" autocomplete="name" maxlength="80"></label><label>Email<input name="email" type="email" autocomplete="email" required></label><label>Password<input name="password" type="password" autocomplete="current-password" minlength="8" required></label><button class="primary" id="submit-auth">Sign in</button><button type="button" class="text-button" id="forgot">Forgot password?</button></form><p class="muted">Account access uses Firebase Authentication. Workouts and results are stored in your private Firestore account.</p></section>`;
  let mode = "signin";
  const form = $("#auth-form");
  const switchMode = (next) => { mode = next; $("#name-wrap").hidden = mode !== "signup"; $("#submit-auth").textContent = mode === "signup" ? "Create account" : "Sign in"; $("#show-signin").classList.toggle("selected", mode === "signin"); $("#show-signup").classList.toggle("selected", mode === "signup"); };
  $("#show-signin").onclick = () => switchMode("signin");
  $("#show-signup").onclick = () => switchMode("signup");
  $("#forgot").onclick = async () => { const email = form.elements.email.value; if (!email) return notice("Enter your email first, then choose Forgot password."); try { await resetPassword(email); notice("Password reset email sent. Check your inbox."); } catch(e) { notice(e.message); } };
  form.onsubmit = async (e) => { e.preventDefault(); try { if (mode === "signup") await createAccount(form.elements.email.value.trim(), form.elements.password.value, form.elements.name.value.trim()); else await signIn(form.elements.email.value.trim(), form.elements.password.value); } catch (err) { notice(authError(err)); } };
}
function authError(error) {
  return ({ "auth/email-already-in-use": "That email already has an account. Sign in instead.", "auth/invalid-email": "Enter a valid email address.", "auth/weak-password": "Use a password with at least 8 characters.", "auth/invalid-credential": "Email or password is incorrect.", "auth/network-request-failed": "Network error. Check your connection and try again." })[error.code] || error.message || "Unable to complete sign in.";
}
const plans = () => [...records().filter((x) => x.blocks), ...samples];
const logs = () =>
  records()
    .filter((x) => !x.blocks)
    .sort((a, b) => b.date - a.date);
function total(blocks) {
  let seconds = 0,
    meters = 0;
  for (const b of blocks) {
    seconds += (b.count - 1) * b.rest;
    if (b.unit === "m") meters += b.value * b.count;
    else seconds += b.value * b.count;
  }
  return meters ? meters + " m + " + time(seconds) + " timed" : time(seconds);
}
function edit(plan = sample("", "Row")) {
  main.innerHTML = `<form class="wide"><h2>Build a workout</h2><label>Workout name<input required maxlength="60" name="title" value="${esc(plan.name)}"></label><label>Activity<select name="sport">${options(sports, plan.sport)}</select></label><div id="blocks"></div><button type="button" id="plus">＋ Add block</button><output></output><button class="primary">Save workout</button><a href="#train">Cancel</a></form>`;
  const form = $("form"),
    container = $("#blocks");
  const get = () =>
    Array.from(container.children, (el) =>
      Object.fromEntries(
        [...el.querySelectorAll("input,select")].map((x) => [
          x.name,
          x.tagName === "INPUT" ? Number(x.value) : x.value,
        ]),
      ),
    );
  function update() {
    $("output").textContent = "Total · " + total(get());
    $("#plus").disabled = container.children.length >= 30;
  }
  function insert(b) {
    const row = document.createElement("fieldset");
    row.innerHTML = `<legend>Training block</legend><div class="wrap"><label>Phase<select name="phase">${options(["Warm-up", "Work", "Cool-down"], b.phase)}</select></label>
 ${[
   ["count", "Rounds", 1, 100],
   ["value", "Target", 1, 100000],
   ["rest", "Rest (s)", 0, 3600],
 ]
   .map(
     ([name, label, min, max]) =>
       `<label>${label}<input name="${name}" type="number" min="${min}" max="${max}" value="${b[name]}" required></label>`,
   )
   .join("")}
 <label>Unit<select name="unit">${options(["s", "m"], b.unit)}</select></label></div><button type="button">Move up</button><button type="button">Move down</button><button type="button">Remove</button>`;
    const [up, down, remove] = row.querySelectorAll("button");
    up.onclick = () => {
      if (row.previousElementSibling)
        container.insertBefore(row, row.previousElementSibling);
    };
    down.onclick = () => {
      if (row.nextElementSibling)
        container.insertBefore(row.nextElementSibling, row);
    };
    remove.onclick = () => {
      if (container.children.length > 1) row.remove();
      update();
    };
    container.append(row);
    update();
  }
  plan.blocks.forEach(insert);
  $("#plus").onclick = () => insert(block(1, 60, 0));
  form.oninput = update;
  form.onsubmit = (e) => {
    e.preventDefault();
    const name = form.elements.title.value.trim();
    if (!name) return notice("Enter a workout name.");
    add({ id: id(), name, sport: form.elements.sport.value, blocks: get() });
    go("train");
  };
}
function day(date) {
  const d = new Date(date);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function logbook() {
  main.innerHTML = `<h2>Training log</h2><div class="wrap"><label>Activity<select>${options(["All", ...sports])}</select></label><label>From<input id="from" type="date"></label><label>Through<input id="to" type="date"></label><button class="primary">Export CSV</button></div><div id="summary"></div>`;
  function filter() {
    const rows = logs().filter(
      (r) =>
        ($("select").value === "All" || r.sport === $("select").value) &&
        day(r.date) >= $("#from").value &&
        day(r.date) <= ($("#to").value || "9999"),
    );
    const weeks = new Map();
    for (const r of rows) {
      const d = new Date(r.date);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      const monday = day(d);
      if (!weeks.has(monday)) weeks.set(monday, { meters: 0, seconds: 0 });
      const w = weeks.get(monday);
      w.meters += r.meters;
      w.seconds += r.seconds;
    }
    $("#summary").innerHTML =
      [...weeks]
        .map(
          ([date, w]) =>
            `<h3>Week of ${date} · ${w.meters} m · ${time(w.seconds)}</h3>`,
        )
        .join("") +
        rows
          .map(
            (r) =>
              `<article><small>${r.sport} · ${day(r.date)}</small><h3>${esc(r.name)}</h3>${time(r.seconds)} elapsed · ${r.meters} m</article>`,
          )
          .join("") || "<p>No sessions match these filters.</p>";
    $("main button").onclick = () => {
      const a = document.createElement("a");
      const csv = [
        "Date,Activity,Workout,Seconds,Meters",
        ...rows.map((r) =>
          [
            day(r.date),
            r.sport,
            '"' +
              r.name.replace(/^\s*[=+@-]/, "'" + "$&").replaceAll('"', '""') +
              '"',
            r.seconds,
            r.meters,
          ].join(","),
        ),
      ].join("\r\n");
      if (window.nativeApp) return window.nativeApp.export(csv);
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = "ergflow.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
  }
  $("main").onchange = filter;
  filter();
}
const sessionKey = () => bucket() + "-session";
function start(plan) {
  session = {
    plan,
    index: 0,
    round: 1,
    rest: false,
    elapsed: 0,
    began: Date.now(),
    meters: 0,
    paused: false,
    done: false,
  };
  persist();
  render();
}
function persist() {
  save(sessionKey(), session);
}
function clear() {
  clearInterval(timer);
  disconnect();
  storage.removeItem(sessionKey());
  session = null;
}
function train() {
  const s = session;
  if (s.done) return finish();
  main.innerHTML = `<div class="panel"><small>${s.plan.sport}</small><h2>${esc(s.plan.name)}</h2><b aria-live="polite"></b><h1></h1><p></p><button class="primary" id="pause"></button><button id="next">Complete distance</button><button id="end">Finish</button><hr><label><input type="checkbox" id="sound"> Audio cues</label><button id="connect">Connect PM5</button><output id="metrics"></output></div>`;
  $("#connect").onclick = () =>
    connect((msg) => {
      if ($("#metrics")) $("#metrics").textContent = msg;
    }, s.plan.sport);
  if (s.plan.sport === "Run") $("#connect").hidden = true;
  $("#sound").onchange = () => {
    audio ??= new AudioContext();
    audio.resume();
    cue();
  };
  function cue() {
    window.nativeApp?.cue();
    if ($("#sound")?.checked && audio) {
      const osc = audio.createOscillator();
      osc.connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + 0.13);
    }
  }
  const current = () => s.plan.blocks[s.index];
  function advance(ms) {
    const b = current();
    s.elapsed += ms;
    s.began += ms;
    if (!s.rest && b.unit === "m") s.meters += b.value;
    if (s.round === b.count) {
      s.index++;
      s.round = 1;
    } else if (!s.rest && b.rest) s.rest = true;
    else {
      s.rest = false;
      s.round++;
    }
    s.done = !current();
    persist();
  }
  function tick() {
    let changed = false;
    while (!s.done) {
      const b = current(),
        ms = (s.paused || Date.now()) - s.began;
      const distance = !s.rest && b.unit === "m",
        duration = (s.rest ? b.rest : b.value) * 1000;
      if (!distance && ms >= duration) {
        advance(duration);
        changed = true;
        continue;
      }
      const phase =
        (s.paused ? "Paused · " : "") +
        (s.rest ? "Rest" : b.phase) +
        " · Round " +
        s.round +
        " of " +
        b.count +
        " · Block " +
        (s.index + 1);
      if ($("b").textContent !== phase) $("b").textContent = phase;
      $("h1").textContent = distance
        ? b.value + " m"
        : time(Math.ceil((duration - ms) / 1000));
      $("main p").textContent =
        time(Math.floor((s.elapsed + ms) / 1000)) + " elapsed";
      $("#pause").textContent = s.paused ? "Resume" : "Pause";
      $("#next").hidden = !distance || !!s.paused;
      break;
    }
    if (changed) cue();
    if (s.done) finish();
  }
  $("#pause").onclick = () => {
    if (s.paused) {
      s.began += Date.now() - s.paused;
      s.paused = false;
    } else s.paused = Date.now();
    persist();
    tick();
  };
  $("#next").onclick = () => {
    advance(Date.now() - s.began);
    cue();
    tick();
  };
  $("#end").onclick = () => {
    s.elapsed += (s.paused || Date.now()) - s.began;
    s.done = true;
    persist();
    finish();
  };
  timer = setInterval(tick, 250);
  tick();
}
function finish() {
  clearInterval(timer);
  disconnect();
  const { plan, elapsed, meters } = session,
    seconds = Math.floor(elapsed / 1000);
  main.innerHTML = `<form><h2>Session summary</h2><p>${esc(plan.name)} · ${time(seconds)} including rest</p><label>Total distance (m)<input type="number" min="0" max="100000000" value="${meters}"></label><button class="primary">Save result</button><button type="button">Discard</button></form>`;
  $("form").onsubmit = (e) => {
    e.preventDefault();
    add({
      id: id(),
      name: plan.name,
      sport: plan.sport,
      date: Date.now(),
      seconds,
      meters: Number($("input").value),
    });
    clear();
    go("log");
  };
  $("form button[type=button]").onclick = () => {
    clear();
    render();
  };
}
function go(page) {
  if (location.hash === "#" + page) render();
  else location.hash = page;
}
function render() {
  clearInterval(timer);
  notice("");
  main.onchange = null;
  const page = location.hash.slice(1);
  session = read(sessionKey(), null);
  scrollTo(0, 0);
  if (session) return train();
  disconnect();
  if (page === "monitor" || page === "demo") return monitor();
  if (page === "account") return account();
  if (page === "log") return logbook();
  if (page === "build") return edit();
  main.innerHTML =
    page === "train"
      ? "<h2>Workout library</h2>"
      : `<section class="hero"><div class="hero-copy"><span class="eyebrow">TRAINING BUILT AROUND YOUR ERG</span><h1>Every interval.<br><em>In your flow.</em></h1><p>Plan the work. Connect your PM5. See every session add up. Ergflow brings your RowErg, SkiErg and BikeErg training into one clear place.</p><div class="hero-actions"><a href="#train">Explore workouts <b>→</b></a><a class="demo" href="#demo">Try a live demo</a></div><div class="sport-strip"><span>ROW</span><i>·</i><span>SKI</span><i>·</i><span>BIKE</span><i>·</i><span>RUN</span></div></div><div class="hero-device"><div class="device-top"><span><i class="status-dot"></i> ERGFLOW SESSION</span><span>PM5 READY</span></div><div class="device-workout"><small>ROW · POWER INTERVALS</small><h2>5 × 500 m</h2><p>Round 03 <span>of 05</span></p><div class="interval-track"><i></i><i></i><i class="active"></i><i></i><i></i></div><div class="device-metrics"><div><small>PACE</small><b>1:52.4</b></div><div><small>RATE</small><b>26 <small>spm</small></b></div><div><small>POWER</small><b>248 <small>W</small></b></div></div><div class="device-footer"><span>REST IN 00:42</span><strong>‹‹‹‹‹‹‹</strong></div></div><div class="device-caption"><b>Built for your next split.</b><span>Three Concept2 ergs. One training log.</span></div></div></section><div class="trust-row"><span>YOUR TRAINING, ALL TOGETHER</span><span>Concept2 RowErg</span><span>SkiErg</span><span>BikeErg</span><span>iPhone companion in testing</span></div><div class="row"><div><small>YOUR NEXT SESSION</small><h2>Start with a plan that fits.</h2></div><a href="#train">Browse all workouts →</a></div>`;
  const grid = document.createElement("div");
  grid.className = "grid";
  main.append(grid);
  (page === "train" ? plans() : plans().slice(0, 3)).forEach((plan) => {
    const card = document.createElement("article");
    card.innerHTML = `<small>${plan.sport} · ${total(plan.blocks)}</small><h3>${esc(plan.name)}</h3>${plan.blocks.map((b) => `<p>${b.phase} · ${b.count} × ${b.value} ${b.unit} ${b.count > 1 ? " · " + time(b.rest) + " rest" : ""}</p>`).join("")}<button>▶ Start workout</button><button>Edit a copy</button>`;

    const [run, copy] = card.querySelectorAll("button");
    run.onclick = () => start(plan);
    copy.onclick = () => edit(plan);
    grid.append(card);
  });
  if (page !== "train") {
    const section = document.createElement("section");
    section.innerHTML = `<div class="row"><h2>Your training</h2><label>Period <select id="period"><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select></label></div><div class="grid" id="stats"></div>
   <div class="feature-intro"><small>MADE FOR CONSISTENT TRAINING</small><h2>From first rep to long-term progress.</h2><p>Everything you need to plan, pace and review erg sessions. No clutter between you and the work.</p></div><div class="grid">
   <article><small>01 · Plan</small><h3>Mix time and distance</h3><p>Combine a warm-up, repeated efforts and a cool-down.</p><a href="#build">Build a workout →</a></article>
   <article><small>02 · Train</small><h3>Follow your PM5</h3><p>See pace, rate, distance and watts on a compatible device.</p><a href="#monitor">Open monitor →</a></article>
   <article><small>03 · Review</small><h3>Track your progress</h3><p>Compare weekly totals or export individual sessions.</p><a href="#log">Open logbook →</a></article></div>
   <h2>Common questions</h2>
   <details><summary>Can I try it without a machine?</summary>Yes. Start a workout and follow the interval timer, or open the PM5 demo to preview live-style metrics.</details>
   <details><summary>Does Ergflow connect to Concept2 PM5 monitors?</summary>The app reads live PM5 metrics from RowErg, SkiErg and BikeErg. Use the iPhone companion for Bluetooth pairing; iOS distribution and on-device testing are still in progress.</details>
   <details><summary>Do I need an account?</summary>No. Guest workouts and results stay in this browser. Create a free account to sync them securely between devices.</details>
   <details><summary>Where can I see registered accounts?</summary>Project owners can see account emails in Firebase Console → Authentication → Users. Workout profiles and records are stored in Firestore and restricted to their owner.</details>`;
    main.append(section);
    const stats = () => {
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() + 1 - Number($("#period").value));
      const rows = logs().filter((r) => r.date >= +since);
      $("#stats").innerHTML = [
        ["Sessions", rows.length],
        [
          "Distance",
          rows.reduce((a, b) => a + b.meters, 0).toLocaleString() + " m",
        ],
        ["Time incl. rest", time(rows.reduce((a, b) => a + b.seconds, 0))],
      ]
        .map(
          ([name, value]) =>
            `<article><small>${name}</small><h3>${value}</h3></article>`,
        )
        .join("");
    };
    $("#period").onchange = stats;
    stats();
  }
}
document.addEventListener("click", (e) => {
  if (session && e.target.closest("a")) {
    if (!confirm("Discard this session?")) return e.preventDefault();
    clear();
    render();
  }
});
window.onhashchange = () => {
  if (!session) render();
};
window.onunhandledrejection = (e) =>
  notice(e.reason.message || "Unable to complete request.");
render();
onUserChanged(async (user) => {
  firebaseUser = user;
  key = user?.uid || null;
  if (user) {
    try {
      const cloud = await loadRecords(user.uid);
      const merged = new Map([...cloud, ...read("guestData", []), ...read("accountData", [])].map((r) => [r.id, r]));
      save("accountData", [...merged.values()]);
      await Promise.all([...merged.values()].map((r) => saveRecord(user.uid, r)));
    } catch (error) {
      notice("Signed in, but cloud sync needs attention: " + error.message);
    }
  }
  render();
});

function monitor() {
  main.innerHTML = `<section class="panel"><small>Live monitor</small><h2>Connect your PM5</h2>
 <label>Machine<select id="machine"><option value="Row">RowErg</option><option value="Ski">SkiErg</option><option value="Bike">BikeErg</option></select></label>
 <p>On the PM5, select Connect. Choose the matching monitor number here. Keep this screen open during training.</p>
 <button id="pair" class="primary">Connect PM5</button><button id="demo">Run demo</button><button id="stop">Disconnect</button>
 <p role="status" id="status">Ready to pair</p>
 <div class="live">${["Distance", "Pace", "Rate", "Power"].map((name) => `<div><small>${name}</small><strong id="${name.toLowerCase()}">—</strong></div>`).join("")}</div>
 <p>Live display only. For a saved workout, start a session in Workouts and connect there.</p><a href="#train">Workouts →</a></section>`;
  const reset = () => {
    clearInterval(timer);
    disconnect();
    $("#status").textContent = "Disconnected";
    for (const el of document.querySelectorAll(".live strong"))
      el.textContent = "—";
  };
  $("#stop").onclick = reset;
  function demo() {
    reset();
    const sport = $("#machine").value,
      bike = sport === "Bike";
    $("#status").textContent = "Simulation · No monitor connected";
    let elapsed = 0,
      meters = 0;
    function step() {
      const wave = Math.sin(elapsed++ / 4);
      const speed = (bike ? 8 : sport === "Ski" ? 3.5 : 4) + wave * 0.24;
      meters += speed;
      $("#distance").textContent = meters.toFixed(1) + " m";
      $("#pace").textContent =
        time(Math.round((bike ? 1000 : 500) / speed)) +
        (bike ? " /1000 m" : " /500 m");
      $("#rate").textContent =
        Math.round((bike ? 82 : sport === "Ski" ? 36 : 26) + 3 * wave) +
        (bike ? " rpm" : " spm");
      $("#power").textContent = Math.round(180 + wave * 30) + " W";
    }
    step();
    timer = setInterval(step, 1000);
  }
  $("#demo").onclick = demo;
  if (location.hash === "#demo") demo();
  $("#machine").onchange = () =>
    $("#status").textContent.startsWith("Simulation") ? demo() : reset();
  $("#pair").onclick = () => {
    reset();
    const status = $("#status");
    connect(
      (msg) => {
        if (!msg.includes(" m ·") && !/^[0-9]/.test(msg))
          status.textContent = msg;
      },
      $("#machine").value,
      (metrics) => {
        status.textContent = "Connected";
        for (const [name, value] of Object.entries(metrics))
          $("#" + name).textContent = value;
      },
    );
  };
}

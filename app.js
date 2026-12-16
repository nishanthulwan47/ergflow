import { connect, disconnect } from "./pm.js";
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
let key = storage.accountKey,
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
  if (key !== storage.accountKey)
    throw Error("Account changed. Reload before saving.");
  save(bucket(), [record, ...records()]);
  if (key) sync();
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
  if (window.ERG_STATIC_HOSTING) {
    main.innerHTML = `<section class="panel"><small>Guest mode</small><h2>Your training stays on this device</h2><p>This Firebase edition saves workouts and results in this browser. Account sync and coach sharing require the full server setup.</p><a class="primary" href="#train">Choose a workout</a></section>`;
    return;
  }
  if (window.nativeApp?.guestOnly) {
    main.innerHTML =
      "<article><h2>Guest mode</h2>This offline edition keeps workouts and results on your device. Use the logbook to export results.</article>";
    return;
  }
  main.innerHTML = `<form><h2>Account</h2>${
    key
      ? `<p>Signed in on this browser. Save your private key to sign in on another device. Anyone with this key can access or delete your data.</p><details><summary>Show private account key</summary><code>${esc(key)}</code></details><button id="refresh" type="button" class="primary">Sync now</button><button type="button" id="logout">Sign out</button><button type="button" id="remove">Delete account</button>
 <h3>Coaching</h3><button id="invite" type="button">Create invitation</button><output id="code"></output><label>Invitation from your coach<input name="code" required pattern="[a-f0-9]{64}"></label><button class="primary">Accept invitation</button>`
      : `<p>Guest records stay separate. Creating an account enables sync of new workouts and results to this server. Keep your private key safe. Lost keys cannot be recovered.</p><button type="button" class="primary" id="register">Create sync account</button><label>Existing account key<input name="secret" type="password" required pattern="[a-f0-9]{64}"></label><button>Sign in</button>`
  }</form><div id="links"></div>`;
  const form = $("form");
  if (!key) {
    const login = async (secret) => {
      const data = await request("sync", { records: [] }, secret);
      key = secret;
      profile = data;
      delete storage["accountData-session"];
      save(bucket(), data.records);
      storage.accountKey = key;
      render();
    };
    $("#register").onclick = async () => {
      const { secret } = await request("register");
      await login(secret);
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      login(form.elements.secret.value);
    };
    return;
  }
  $("#refresh").onclick = () => sync("sync", { records: records() }, true);
  const logout = () => {
    delete storage["accountData-session"];
    delete storage.accountData;
    delete storage.accountKey;
    key = null;
    profile = { links: [] };
    render();
  };
  $("#logout").onclick = async () => {
    if (
      confirm("Have you saved your key? Sign out and clear this account cache?")
    ) {
      await request("sync", { records: records() });
      logout();
    }
  };
  $("#remove").onclick = async () => {
    if (confirm("Permanently delete this account, results and connections?")) {
      await request("delete");
      logout();
    }
  };
  $("#invite").onclick = async () =>
    ($("#code").textContent =
      "Single use · 24 hours · " + (await request("invite")).code);
  form.onsubmit = (e) => {
    e.preventDefault();
    sync("accept", { code: form.elements.code.value }, true);
  };
  for (const l of profile.links) {
    const node = document.createElement("form"),
      items = l.coaching ? plans() : logs();
    node.innerHTML = `<h3>${l.coaching ? "Athlete" : "Coach"} · ${l.id.slice(0, 8)}</h3><button type="button">Revoke</button>${!l.connected ? "Invitation pending" : items.length ? `<label>${l.coaching ? "Workout" : "Result"}<select>${items.map((x, i) => `<option value="${i}">${esc(x.name)} · ${x.date ? day(x.date) : x.sport}</option>`).join("")}</select></label>${l.coaching ? '<label>Scheduled date<input type="date" required></label>' : ""}<button class="primary">${l.coaching ? "Assign workout" : "Share selected result"}</button>` : "Log a session to share it."}`;
    node.querySelector("button").onclick = () => {
      if (confirm("Remove connection and shared messages?"))
        sync("revoke", { link: l.id }, true);
    };
    node.onsubmit = (e) => {
      e.preventDefault();
      const record = items[node.querySelector("select").value];
      sync(
        "send",
        {
          link: l.id,
          record: { ...record, id: record.id || id() },
          day: node.querySelector("input")?.value,
        },
        true,
      );
    };
    for (const { day: date, record: r } of l.messages) {
      const p = document.createElement("p");
      p.textContent =
        r.name +
        " · " +
        (date || day(r.date) + " · " + r.meters + " m · " + time(r.seconds));
      if (date) {
        const btn = document.createElement("button");
        btn.textContent = "Start";
        btn.onclick = () => start(r);
        btn.type = "button";
        p.append(btn);
      }
      node.append(p);
    }
    $("#links").append(node);
  }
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
      : `<section class="hero"><small>Row　/　Ski　/　Bike　/　Run</small><h1>Find your<br>rhythm.</h1><p>Build your own intervals, follow the timer and keep every session in one training log.</p><a href="#train">Start training　→</a> <a class="demo" href="#demo">Try PM5 demo</a></section><div class="row"><h2>Try a workout</h2><a href="#train">All workouts →</a></div>`;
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
   <h2>From the first interval to the logbook</h2><div class="grid">
   <article><small>01 · Plan</small><h3>Mix time and distance</h3><p>Combine a warm-up, repeated efforts and a cool-down.</p><a href="#build">Build a workout →</a></article>
   <article><small>02 · Train</small><h3>Follow your PM5</h3><p>See pace, rate, distance and watts on a compatible device.</p><a href="#monitor">Open monitor →</a></article>
   <article><small>03 · Review</small><h3>Track your progress</h3><p>Compare weekly totals or export individual sessions.</p><a href="#log">Open logbook →</a></article></div>
   <h2>Common questions</h2>
   <details><summary>Can I try it without a machine?</summary>Use the PM5 demo for simulated data, or start a workout and enter your distance manually.</details>
   <details><summary>Does it work on iPhone?</summary>The website supports manual training. Real PM5 pairing on iPhone requires the native app, which is still in testing.</details>
   <details><summary>Can a coach see my workouts?</summary>On a sync-enabled build, accept a coach invitation in Account and share individual results. Guest records stay on this device.</details>`;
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
if (key) sync("sync", { records: records() }, location.hash === "#account");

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

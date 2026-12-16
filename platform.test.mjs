import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { decode } from "./pm.js";
test("PM5 packets", () => {
  const v = new DataView(new ArrayBuffer(20));
  v.setUint16(3, 5000, true);
  assert.equal(decode("0031", v).distance, "500.0 m");
  v.setUint16(7, 12500, true);
  v.setUint8(5, 28);
  assert.deepEqual(decode("0032", v), { pace: "2:05 /500 m", rate: "28 spm" });
  v.setUint16(3, 240, true);
  assert.equal(decode("0036", v).power, "240 W");
});
test("account boundaries and coaching lifecycle", async (t) => {
  const port = 19282,
    base = "http://127.0.0.1:" + port;
  const proc = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, DB_PATH: ":memory:", PORT: String(port) },
    stdio: "inherit",
  });
  t.after(() => proc.kill());
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(base);
      break;
    } catch {
      await wait(50);
    }
  }
  async function post(action, key = "", payload = {}, status = 200) {
    const res = await fetch(base + "/api/" + action, {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.equal(res.status, status, action);
    if (res.ok) return res.json();
  }
  const a = (await post("register")).secret,
    b = (await post("register")).secret,
    c = (await post("register")).secret;
  const record = {
    id: "one",
    name: "Row",
    sport: "Row",
    seconds: 100,
    date: 1,
    meters: 500,
  };
  await post("sync", a, { records: [record] });
  assert.equal(
    (await post("sync", a, { records: [record] })).records.length,
    1,
  );
  assert.deepEqual((await post("sync", b, { records: [] })).records, []);
  await post("sync", a, { records: [{ ...record, seconds: 32 }] }, 409);
  const { code } = await post("invite", b);
  const link = (await post("accept", a, { code })).links[0].id;
  await post("accept", c, { code }, 409);
  await post("send", c, { link, record }, 403);
  await post("send", a, { link, record });
  assert.equal(
    (await post("sync", b, { records: [] })).links[0].messages[0].record.meters,
    500,
  );
  const plan = {
    name: "Test",
    sport: "Row",
    id: "two",
    blocks: [{ phase: "Work", value: 500, unit: "m", count: 5, rest: 60 }],
  };
  await post("send", b, { record: plan, link, day: "2027-01-01" });
  assert.equal(
    (await post("sync", a, { records: [] })).links[0].messages[0].day,
    "2027-01-01",
  );
  await post("revoke", a, { link });
  await post("send", a, { link, record }, 403);
  await post("delete", a);
  await post("sync", a, { records: [] }, 401);
});
test("RowErg, SkiErg and BikeErg units and truncated packets", () => {
  const v = new DataView(new ArrayBuffer(20));
  v.setUint16(3, 5000, true);
  v.setUint8(5, 80);
  v.setUint16(7, 12000, true);
  assert.deepEqual(decode("0032", v, "Bike"), {
    rate: "80 rpm",
    pace: "3:20 /1000 m",
  });
  assert.equal(decode("0032", v, "Ski").pace, "2:00 /500 m");
  assert.deepEqual(decode("0032", new DataView(new ArrayBuffer(1))), {});
});

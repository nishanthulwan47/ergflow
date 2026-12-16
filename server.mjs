import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const db = new DatabaseSync(process.env.DB_PATH || "ergflow.sqlite");
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,secret TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS records(owner TEXT REFERENCES accounts ON DELETE CASCADE,id TEXT,data TEXT,PRIMARY KEY(owner,id));
CREATE TABLE IF NOT EXISTS links(id TEXT PRIMARY KEY,coach TEXT REFERENCES accounts ON DELETE CASCADE,athlete TEXT REFERENCES accounts ON DELETE CASCADE,token TEXT UNIQUE,expires INTEGER);
CREATE TABLE IF NOT EXISTS messages(link TEXT REFERENCES links ON DELETE CASCADE,kind TEXT,data TEXT);`);
const token = () => randomBytes(32).toString("hex");
const hash = (s) => createHash("sha256").update(s).digest("hex");
const query = (s) => db.prepare(s);
function check(ok, status = 400) {
  if (!ok) throw status;
}
const integer = (x, max, min = 1) =>
  Number.isInteger(x) && x >= min && x <= max;
function validate(r) {
  check(r && typeof r.id === "string" && /^[\w-]{1,100}$/.test(r.id));
  check(
    typeof r.name === "string" &&
      r.name.trim() &&
      r.name.length <= 100 &&
      ["Row", "Ski", "Bike", "Run"].includes(r.sport),
  );
  if (r.blocks) {
    check(Array.isArray(r.blocks) && integer(r.blocks.length, 30));
    for (const b of r.blocks)
      check(
        ["Warm-up", "Work", "Cool-down"].includes(b.phase) &&
          ["m", "s"].includes(b.unit) &&
          integer(b.value, 100000) &&
          integer(b.count, 100) &&
          integer(b.rest, 3600, 0),
      );
  } else
    check(
      integer(r.date, 8640000000000000) &&
        integer(r.seconds, 1e8, 0) &&
        integer(r.meters, 1e8, 0),
    );
  check(JSON.stringify(r).length < 8192);
}
function api(action, p, key) {
  if (action === "register") {
    const secret = token();
    query("INSERT INTO accounts VALUES(?,?)").run(token(), hash(secret));
    return { secret };
  }
  const user = query("SELECT id FROM accounts WHERE secret=?").get(
    hash(key),
  )?.id;
  check(user, 401);
  if (action === "delete") {
    query("DELETE FROM accounts WHERE id=?").run(user);
    return {};
  }
  if (action === "invite") {
    db.exec("DELETE FROM links WHERE athlete IS NULL AND expires<unixepoch()");
    const code = token();
    query("INSERT INTO links VALUES(?,?,NULL,?,unixepoch()+86400)").run(
      token(),
      user,
      hash(code),
    );
    return { code };
  }
  if (action === "accept") {
    check(
      query(
        "UPDATE links SET athlete=?, token=NULL WHERE token=? AND athlete IS NULL AND coach<>? AND expires>=unixepoch()",
      ).run(user, hash(p.code), user).changes,
      409,
    );
  } else if (action === "revoke") {
    check(
      query("DELETE FROM links WHERE id=? AND (coach=? OR athlete=?)").run(
        p.link,
        user,
        user,
      ).changes,
      403,
    );
  } else if (action === "send") {
    const link = query("SELECT * FROM links WHERE id=?").get(p.link);
    validate(p.record);
    check(
      link?.athlete && (p.record.blocks ? link.coach : link.athlete) === user,
      403,
    );
    if (p.record.blocks)
      check(
        /^\d{4}-\d\d-\d\d$/.test(p.day) &&
          new Date(p.day).toISOString().startsWith(p.day),
      );
    query("INSERT INTO messages VALUES(?,?,?)").run(
      p.link,
      p.record.blocks ? "plan" : "result",
      JSON.stringify({ record: p.record, day: p.record.blocks ? p.day : null }),
    );
  } else {
    check(["sync", "accept", "revoke"].includes(action));
    if (action === "sync") {
      check(Array.isArray(p.records));
      for (const r of p.records) {
        validate(r);
        const data = JSON.stringify(r);
        query("INSERT OR IGNORE INTO records VALUES(?,?,?)").run(
          user,
          r.id,
          data,
        );
        check(
          query("SELECT data FROM records WHERE owner=? AND id=?").get(
            user,
            r.id,
          ).data === data,
          409,
        );
      }
    }
  }
  const links = query(
    "SELECT id,coach=? AS coaching,athlete IS NOT NULL AS connected FROM links WHERE coach=? OR athlete=?",
  ).all(user, user, user);
  return {
    records: query("SELECT data FROM records WHERE owner=?")
      .all(user)
      .map((x) => JSON.parse(x.data)),
    links: links.map((l) => ({
      ...l,
      messages: query(
        "SELECT data FROM messages WHERE link=? AND kind=? ORDER BY rowid DESC",
      )
        .all(l.id, l.coaching ? "result" : "plan")
        .map((x) => JSON.parse(x.data)),
    })),
  };
}
const files = {
  "/": ["index.html", "text/html"],
  "/index.html": ["index.html", "text/html"],
  "/app.js": ["firebase-public/app.js", "text/javascript"],
  "/pm.js": ["pm.js", "text/javascript"],
  "/lake.svg": ["lake.svg", "image/svg+xml"],
  "/icon.png": ["icon.png", "image/png"],
  "/manifest.webmanifest": [
    "manifest.webmanifest",
    "application/manifest+json",
  ],
  "/style.css": ["style.css", "text/css"],
};
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
  );
  try {
    const path = req.url.split("?")[0];
    if (req.method === "GET" && Object.hasOwn(files, path)) {
      const [file, type] = files[path];
      res.setHeader("Content-Type", type + "; charset=utf-8");
      return res.end(readFileSync(new URL(file, import.meta.url)));
    }
    check(req.method === "POST" && path.startsWith("/api/"), 404);
    check(req.headers["content-type"] === "application/json");
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      check(raw.length <= 2e6, 413);
    }
    const data = JSON.parse(raw);
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = api(path.slice(5), data, req.headers.authorization || "");
      db.exec("COMMIT");
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(result));
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  } catch (e) {
    res.statusCode = typeof e === "number" ? e : 400;
    res.end();
  }
}).listen(Number(process.env.PORT || 8080), process.env.HOST || "127.0.0.1");

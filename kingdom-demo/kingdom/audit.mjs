import { AsyncLocalStorage } from "node:async_hooks";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
const ctx = new AsyncLocalStorage();
let db, token;
const folder = new URL(".private/", import.meta.url);
function setup() {
  if (db) return;
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = new URL("admin-key.txt", folder);
  if (!existsSync(file))
    writeFileSync(file, randomBytes(24).toString("hex"), { mode: 0o600 });
  token = readFileSync(file, "utf8").trim();
  db = new DatabaseSync(
    process.env.AUDIT_TEST ? ":memory:" : new URL("events.sqlite", folder),
  );
  // A second game worker or a dashboard reader can briefly hold the SQLite lock.
  db.exec("PRAGMA busy_timeout=2000");
  db.exec(
    "CREATE TABLE IF NOT EXISTS events (ts INTEGER,room TEXT,round INTEGER,mode TEXT,batch TEXT,event TEXT,seat INTEGER,kind TEXT,detail TEXT,ms INTEGER,cost REAL);CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY,alert REAL,cap REAL);INSERT OR IGNORE INTO config VALUES(1,40,50)",
  );
}
function log(c, kind, detail, ms, cost = 0) {
  db.prepare("INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(
    Date.now(),
    c.id,
    c.round,
    c.mode,
    c.batch,
    c.event,
    c.seat,
    kind,
    String(detail).slice(0, 1000),
    Math.round(ms),
    cost,
  );
}
const funds = () => ({
  ...db.prepare("select * from config").get(),
  spent: db.prepare("select coalesce(sum(cost),0) total from events").get()
    .total,
});
export function admin(req, res, url) {
  setup();
  if (req.headers.authorization !== "Bearer " + token || !token)
    return res({ error: "需要管理员凭证" }, "application/json", 403);
  const room = url.searchParams.get("room") || "",
    mode = url.searchParams.get("mode") || "",
    batch = url.searchParams.get("batch") || "";
  if (req.method === "POST") {
    const a = Number(url.searchParams.get("alert")),
      b = Number(url.searchParams.get("cap"));
    if (!(a > 0 && b >= a && Number.isFinite(b))) throw Error("预算无效");
    db.prepare("update config set alert=?,cap=?").run(a, b);
  }
  const rows = db
    .prepare(
      "select * from events where (?='' or room=?) and (?='' or mode=?) and (?='' or batch=?) order by rowid desc limit 3000",
    )
    .all(room, room, mode, mode, batch, batch);
  res({ rows, ...funds() });
}
const outcomes = new WeakMap();
let held = 0;
export function audited(id, r, key, op, arg, fn) {
  setup();
  const c = {
    id,
    round: r.round || 1,
    mode: r.mode,
    batch: process.env.BATCH || "内测05",
    event: randomBytes(6).toString("hex"),
    seat: r.players.findIndex((x) => x.key === key) + 1,
  };
  const start = performance.now();
  if (op === "join" && !r.players.length) {
    const b = funds();
    if (b.spent + held + 1.2 > b.cap) throw Error("预算不足，暂停新建房间");
  }
  return ctx.run(c, () => {
    try {
      const state = fn();
      c.seat = state.me + 1;
      c.mode = state.mode;
      if (state.ending && outcomes.get(r) !== c.round) {
        outcomes.set(r, c.round);
        log(
          c,
          "结算",
          JSON.stringify({
            phase: state.phase,
            real: state.ending.real,
            effective: state.ending.effective,
          }),
          0,
        );
      }
      if (!["chat", "sync"].includes(op))
        log(
          c,
          op,
          JSON.stringify({
            phase: state.phase,
            arg: op === "join" ? undefined : arg,
          }),
          performance.now() - start,
        );
      return state;
    } catch (e) {
      if (!["chat", "sync"].includes(op) && c.seat)
        log(c, "拒绝", e.message, performance.now() - start);
      throw e;
    }
  });
}
export function reserve() {
  if (!ctx.getStore()) return () => {};
  const b = funds();
  if (b.spent + held + 0.15 > b.cap) {
    log(ctx.getStore(), "预算拦截", "未请求模型", 0);
    throw Object.assign(Error("模型预算不足，仍可使用标准行动"), {
      stopRetry: true,
      budget: true,
    });
  }
  held += 0.15;
  return () => {
    held = Math.max(0, held - 0.15);
  };
}
export function usage(info, content) {
  const c = ctx.getStore();
  if (!c) return;
  const u = info.usage || {};
  const price = (side, fallback) => {
    const raw = process.env["KINGDOM_"+info.job.toUpperCase()+"_"+side+"_PRICE"];
    return raw?.trim() && Number.isFinite(+raw) && +raw >= 0 ? +raw : fallback;
  };
  const cost =
    ((u.prompt_tokens || 0) * price("INPUT",2) + (u.completion_tokens || 0) * price("OUTPUT",8)) / 1e6;
  log(
    c,
    "模型/" + info.job,
    JSON.stringify({
      model: info.actual || info.requested,
      requested: info.requested,
      phase: info.phase,
      status: info.status,
      failure: info.failure,
      version: info.version,
      input: u.prompt_tokens,
      output: u.completion_tokens,
      reply: content,
    }),
    info.ms,
    cost,
  );
}

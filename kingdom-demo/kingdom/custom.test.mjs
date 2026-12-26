import { fixture } from "./judge-fixture.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { room } from "./engine.mjs";
import { play } from "./adventure.mjs";
import { simulate } from "./world.mjs";
import { validate } from "./mechanics.mjs";
async function start(mode, data, veto = false) {
  const r = room(true);
  let now = Date.now(),
    uid = 0;
  const ask = async (job, x) =>
    job === "design"
      ? structuredClone(data)
      : job === "review"
        ? { ok: !veto }
        : fixture(x);
  const go = (i, op = "sync", arg) =>
    play(
      r,
      "" + i,
      { op, arg, epoch: 0, round: r.round || 1, uid: String(++uid) },
      now,
      ask,
    );
  for (let i = 0; i < 2; i++) go(i, "join", { name: "猫" + i, avatar: i });
  go(0, "mode", mode);
  go(0, "ready");
  go(1, "ready");
  go(0, "submit", [data.laws[0].text]);
  assert(!JSON.stringify(go(1)).includes(data.laws[0].text));
  go(
    1,
    "submit",
    data.laws.slice(1).map((x) => x.text),
  );
  await r.pending;
  now = Date.now();
  if (r.world) {
    assert.deepEqual(r.world.proof, simulate(mode, r.world));
    assert(data.laws.every((l) => go(0).world.rules.includes(l.text)));
  }
  return {
    r,
    go,
    advance(seconds) {
      now = Math.max(now, r.g.last, r.start + r.g.paused);
      for (let i = 0; i < seconds; i++) {
        now += 1000;
        go(0);
        go(1);
      }
    },
  };
}
const drafts = [0, 1].map((i) =>
  JSON.parse(readFileSync("draft" + i + ".json")),
);
{
  const { r, go } = await start("新手", drafts[0]);
  go(0, "chat", "说谎");
  assert.equal(go(0).mark, 0);
  go(0, "free", "说谎");
  assert(!r.players[0].wait);
  assert.equal(go(0).mark, 1);
  assert.equal(go(1).mark, 0);
  go(0, "free", "坦白真相");
  assert.deepEqual(go(0).bag, []);
  assert(!r.players[0].wait);
  assert.equal(go(0).mark, 0);
  for (const [i, op, n] of r.world.proof.path)
    if (!["escape", "risk"].includes(op)) go(i, op, n);
  go(0, "free", "说谎");
  assert(!r.players[0].wait);
  assert.throws(() => go(0, "escape"), /需要猫/);
  go(0, "risk");
  assert.throws(() => go(0, "escape"), /需要猫/);
  go(1, "risk");
  go(1, "risk");
  assert.equal(go(0, "escape").phase, "双人通关");
  go(1, "retry");
  go(0, "retry");
  assert.equal(go(0).mark, 0);
  assert.equal(go(0).world.rules[0], drafts[0].laws[0].text);
  console.log(
    "说谎、坦白、聊天隔离、猫耳不等于猫、单猫拦截、双猫通关、重开通过",
  );
}
{
  const { r, go, advance } = await start("普通", drafts[1]);
  go(0, "inspect");
  go(0, "free", "偷偷跟踪邮差");
  await r.players[0].wait.task;
  assert(go(0).clue && go(0).memories.length);
  go(0, "free", "触碰红色物品");
  assert(!r.players[0].wait);
  assert(
    !go(0).clue && !go(0).memories.length && go(0).traits.includes("失忆"),
  );
  go(1, "risk");
  go(1, "risk");
  advance(59);
  assert(!go(1).traits.includes("说人话"));
  advance(1);
  assert(go(1).traits.includes("说人话"));
  assert(!go(0).traits.includes("说人话"));
  go(1, "heal");
  for (const [i, op, n] of r.world.proof.path) go(i, op, n);
  assert.equal(r.phase, "双人通关");
  console.log("即兴记忆、失忆、定时 59/60 秒边界、猫与人区分、普通通关通过");
}
const other = {
  title: "潮汐",
  story: "城门上浮起了新的纹路。",
  tasks: [1, 2],
  laws: [
    {
      text: "对月吟诗会获得潮纹",
      on: "对月吟诗",
      grant: "潮纹",
      undo: "洗去潮纹",
    },
    { text: "只有带潮纹的人能出城", on: "出城", need: "潮纹" },
  ],
};
{
  const { go, r } = await start("新手", other);
  for (const [i, op, n] of r.world.proof.path) go(i, op, n);
  assert.equal(r.phase, "双人通关");
  const blocked = structuredClone(other);
  blocked.laws[1].need = "无来源状态";
  for (const [draft, veto] of [
    [blocked, false],
    [other, true],
  ]) {
    const { r } = await start("新手", draft, veto);
    assert.equal(r.phase, "未通过校验");
    assert(!r.world && !r.start);
  }
  assert.throws(() =>
    validate(
      { laws: [{ on: "出城", grant: "鱼干" }], title: "鱼", story: "一条鱼" },
      ["鱼"],
    ),
  );
  console.log("新造动作及状态联动、无解阻止、复核否决、越权物品拦截通过");
}

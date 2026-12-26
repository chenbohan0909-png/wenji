import { fixture, decision } from "./judge-fixture.mjs";
import assert from "node:assert/strict";
import { room } from "./engine.mjs";
import { play } from "./adventure.mjs";
import { rules } from "./rules.mjs";
import { readFileSync } from "node:fs";
function setup(mode = "新手", model = async (job, x) => fixture(x)) {
  const r = room(true);
  let t = Date.now(),
    seq = 0;
  const go = (i, op = "sync", arg, more = {}) =>
    play(
      r,
      "" + i,
      {
        op,
        arg,
        round: r.round || 1,
        epoch: r.players[i]?.epoch || 0,
        uid: String(++seq),
        ...more,
      },
      t,
      model,
    );
  const pass = (n, solo = false) => {
    while (n > 0) {
      const d = Math.min(n, 1000);
      t += d;
      n -= d;
      go(0);
      if (!solo) go(1);
    }
  };
  for (let i = 0; i < 2; i++) go(i, "join", { name: "玩家" + i, avatar: i });
  go(0, "mode", mode);
  go(0, "quick");
  go(0, "ready");
  go(1, "ready");
  assert.equal(go(0).phase, "探索");
  return {
    go,
    r,
    pass,
    async free(text) {
      go(0, "free", text);
      await r.players[0].wait?.task;
      return go(0);
    },
  };
}
for (const mode of ["新手", "普通"]) {
  const { r, go, free } = setup(mode);
  const before = JSON.stringify(r);
  for (const [op, arg] of [
    ["move", 3],
    ["move", 10],
    ["take", 2],
    ["give", 1],
    ["share", 1],
    ["escape"],
    ["extend"],
    ["rescue"],
    ["drop", 1],
    ["accept"],
    ["gain", 1],
  ])
    assert.throws(() => go(0, op, arg));
  assert.equal(JSON.stringify(r), before);
  go(0, "chat", "去钟楼");
  assert.equal(go(0).players[0].pos, 0);
  await free("去钟楼");
  assert.equal(go(0).players[0].pos, 2);
  assert.match(go(0, "npc").note, /守钟人/);
  assert(!go(1).clue);
  go(0, "broadcast");
  assert.match(go(1).chat.at(-1), /王宫/);
  go(0, "move", 0);
  go(0, "risk", 0, { uid: "bell" });
  go(0, "risk", 0, { uid: "bell" });
  assert.equal(go(0).mark, 1);
  go(0, "risk");
  assert.throws(() => go(0, "take", 0));
  go(1, "rescue");
  for (let j = 0; j < 3; j++) go(0, "help");
  if (mode === "普通") assert.throws(() => go(0, "help"));
  else go(0, "help");
  const original = structuredClone(r.world);
  for (const [i, op, arg] of original.proof.path) go(i, op, arg);
  assert.equal(r.phase, "双人通关");
  go(0, "retry");
  assert.equal(r.phase, "双人通关");
  go(1, "retry");
  assert.deepEqual(r.world, original);
  assert.deepEqual(r.taken, []);
  assert.equal(go(0).round, 2);
  assert.equal(go(0).chat.length, 0);
  assert.throws(() => go(0, "take", 0, { round: 1 }));
  for (const [i, op, arg] of original.proof.path) go(i, op, arg);
  go(1, "recreate");
  go(0, "recreate");
  assert.equal(r.phase, "提案");
  assert(!r.world);
  console.log(
    mode,
    "非法行动零变化、自由行动、私有线索、协作解咒、去重、求助、双通关、重置及重创通过",
  );
}
for (const mode of ["新手", "普通"]) {
  const { go, r, pass } = setup(mode);
  go(0, "take", 0);
  go(0, "move", 1);
  go(1, "move", 1);
  go(0, "take", 1);
  go(0, "give", 1);
  go(1, "decline");
  assert(go(0).bag.includes(1));
  go(0, "give", 1);
  const seconds = go(0).seconds;
  pass(31000);
  assert(go(1).offer.age >= 30000);
  assert.equal(go(1).seconds, seconds - (mode === "普通" ? 31 : 0));
  pass(30000);
  assert(!go(0).offer);
  go(0, "give", 1);
  go(1, "accept");
  assert(!go(0).bag.includes(1));
  go(1, "drop", 1);
  go(0, "take", 1);
  assert.equal(r.taken.filter((x) => x === 1).length, 1);
  for (let j = 0; j < 2; j++) {
    pass((go(0).seconds - 50) * 1000);
    go(0, "extend");
    assert.equal(go(0).seconds, mode === "普通" ? 350 : 230);
    go(0, "move", 0);
    go(0, "heal");
  }
  pass((go(0).seconds - 30) * 1000);
  if (mode === "普通") assert.throws(() => go(0, "extend"));
  pass(31000);
  assert.equal(r.phase, "留在王国的旅人");
  console.log(
    mode,
    "交接同意、拒绝、提醒、超时、双时钟、延时代价、超时结局通过",
  );
}
{
  const { go, r, pass } = setup();
  pass(64000, true);
  assert.throws(() => go(0, "takeover"));
  assert.equal(go(0).seconds, 595);
  pass(1000, true);
  go(0, "takeover");
  assert.throws(() => go(1, "move", 1, { epoch: 0 }));
  pass(8000, true);
  assert(r.taken.length > 0);
  const back = go(1);
  assert.match(back.note, /交还/);
  assert.equal(back.epoch, 2);
  assert.throws(() => go(1, "move", 1, { epoch: 1 }));
  go(1, "move", 0);
  pass(5000);
  assert.equal(go(1).players[1].pos, 0);
  console.log("断线暂停、60 秒门槛、代管取物、回归摘要、过期控制权拒绝通过");
}
{
  const { go, pass } = setup();
  pass(65000, true);
  assert.equal(go(0, "loss").phase, "失散在月夜");
}
{
  const { go, r } = setup("普通");
  for (const [i, op, n] of r.world.proof.path) {
    if (n === 4) break;
    go(i, op, n);
  }
  go(0, "move", 3);
  go(0, "stay", 1);
  assert.throws(() => go(0, "take", 3));
  assert.throws(() => go(0, "chat", "提示"));
  go(1, "allow");
  go(0, "chat", "提示");
  go(1, "move", 4);
  assert.equal(go(1, "escape").phase, "一人归乡，一人守城");
  console.log("个人结局、观战权限、提醒开关、伙伴归乡通过");
}
for (const cancel of [false, true]) {
  let resolve;
  const { r, go } = setup("新手", () => new Promise((res) => (resolve = res)));
  go(0, "free", "循着钟声走向高塔");
  const task = r.players[0].wait.task;
  go(1, "take", 0);
  assert.deepEqual(go(1).bag, [0]);
  if (cancel) go(0, "move", 1);
  resolve(decision("move", "钟楼"));
  await task;
  assert.equal(go(0).players[0].pos, cancel ? 1 : 2);
}
{
  let tries = 0;
  const { r, go } = setup("普通", async () => {
    tries++;
    throw Error();
  });
  go(0, "free", "自定义动作");
  await r.players[0].wait.task;
  assert.equal(tries, 2);
  assert.match(go(0).note, /重试/);
}
console.log("等待 AI 队友独立取物、改选丢弃迟到结果、失败重试通过");
{
  const sample = JSON.parse(readFileSync("verified/新手.json")).w;
  const { r, go } = setup("新手", async (job) =>
    job === "audit"
      ? { ids: [0, 1] }
      : job === "review"
        ? { ok: true }
        : {
            ...sample.public,
            title: "重创后的第二世界",
            ids: sample.ids,
            tasks: [1, 2],
          },
  );
  for (const [i, op, n] of r.world.proof.path) go(i, op, n);
  go(0, "recreate");
  go(1, "recreate");
  go(0, "submit", [rules[0]]);
  go(1, "submit", [rules[1]]);
  await r.pending;
  await r.pending;
  assert.equal(r.world.public.title, "重创后的第二世界");
  assert.equal(r.phase, "探索");
  assert.equal(r.players[0].bag.length, 0);
  for (const [i, op, n] of r.world.proof.path) go(i, op, n);
  assert.equal(r.phase, "双人通关");
  console.log("重创后再次审核、模拟、复核、第二局完整通关通过");
}
{
  const { go, r, free } = setup();
  assert.match((await free("把小鱼干给他")).note, /背包里没有鱼干/);
  go(0, "take", 0);
  go(0, "chat", "把小鱼干给他");
  assert.deepEqual(go(0).bag, [0]);
  for (const phrase of [
    "把小鱼干给他",
    "把小鱼干给邮差橘子",
    "送给橘子一条鱼干",
    "我把鱼干递给邮差",
  ]) {
    const s = await free(phrase);
    assert.match(s.note, /邮差橘子收下/);
    assert.deepEqual(s.bag, []);
    assert.throws(() => go(1, "take", 0));
    assert.throws(() => go(1, "retrieve"));
    assert.match((await free(phrase)).note, /背包里没有鱼干/);
    assert.deepEqual(go(0, "retrieve").bag, [0]);
  }
  go(0, "move", 1);
  assert.match((await free("给邮差橘子小鱼干")).note, /中央广场/);
  go(0, "move", 0);
  go(0, "gift", 0);
  for (const [i, op, n] of r.world.proof.path.slice(2, -1)) go(i, op, n);
  assert.throws(() => go(0, "escape"), /取回鱼干/);
  go(0, "move", 0);
  await free("取回小鱼干");
  go(0, "move", 4);
  assert.equal(go(0, "escape").phase, "双人通关");
  console.log("NPC 赠送、称呼、库存与位置校验、取回、出城通过");
}

import { supervisor } from "./supervisor.mjs";
{
  const calls = [];
  let release;
  const { go, r } = setup(
    "新手",
    supervisor(async (job) => {
      calls.push(job);
      if (job === "director")
        return new Promise((resolve) => {
          release = resolve;
        });
      return decision("move", "钟楼");
    }),
  );
  go(0, "free", "循着钟声走向高塔");
  const pending = r.players[0].wait.task;
  go(0, "move", 1);
  release({ helpers: ["intent"] });
  await pending;
  assert.equal(go(0).players[0].pos, 1);
  assert.deepEqual(calls, ["director"]);
}

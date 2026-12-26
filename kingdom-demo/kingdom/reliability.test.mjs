import { test } from "node:test";
import assert from "node:assert/strict";
import { room } from "./engine.mjs";
import { play } from "./adventure.mjs";
import { audit, simulate } from "./world.mjs";
import { design, verify } from "./creative.mjs";
import { rules } from "./rules.mjs";
import { official } from "./model.mjs";

function pair() {
  const r = room(true);
  let now = Date.now(),
    seq = 0;
  const act = (i, op = "sync", arg) =>
    play(r, "" + i, { op, arg, uid: String(++seq), epoch: 0, round: 1 }, now);
  for (let i = 0; i < 2; i++) act(i, "join", { name: "甲乙"[i], avatar: i });
  act(0, "quick");
  act(0, "ready");
  act(1, "ready");
  return { r, act, wait: (ms) => (now += ms) };
}
test("标准提案由规则表确定编号，循环依赖仍然需要改写", async () => {
  const ids = await audit(
    "新手",
    ["队伍取得铜铃后才能拾取月光绸带", "队伍取得月光绸带后才能拾取铜铃"],
    () => assert.fail("标准提案不需要远程匹配"),
  );
  assert.equal(rules[ids[0]], "队伍取得铜铃后才能拾取月光绸带");
  assert.notEqual(rules[ids[1]], "队伍取得月光绸带后才能拾取铜铃");
  assert(simulate("新手", { ids, tasks: [1, 2] }));
});
test("连续操作属于在线活动，轮询不应是唯一心跳", () => {
  const { act, wait } = pair();
  for (let i = 0; i < 12; i++) {
    wait(1200);
    act(0, "inspect");
    assert.equal(act(1).offline, null);
  }
});
test("线上短暂延迟不停局，真实失联暂停，恢复后仍需遵守原来的接管门槛", () => {
  const { r, act, wait } = pair();
  r.presenceGraceMs = 10000;
  for (let i = 0; i < 9; i++) {
    wait(1000);
    assert.equal(act(0).offline, null);
  }
  wait(1000);
  assert.equal(act(0).offline, 60);
  assert.throws(() => act(0, "move", 1), /伙伴断线/);
  wait(3000);
  act(0);
  assert.throws(() => act(0, "takeover"));
  act(1);
  assert.equal(act(0).offline, null);
  assert.equal(act(0, "move", 1).players[0].pos, 1);
});
test("禁铃两次变猫要使用原有两步动作，不能生成一次变猫的快捷入口", async () => {
  const lines = ["只有变成猫才能出城", "触碰禁铃两次会变成猫"];
  const draft = {
    title: "铃声",
    story: "星光落下",
    tasks: [1, 2],
    laws: [
      { text: lines[0], on: "出城", need: "猫" },
      { text: lines[1], on: "触碰禁铃", grant: "猫" },
    ],
  };
  const w = await design("新手", lines, async () => draft);
  await verify("新手", w, async () => ({ ok: true }));
  const { act, r } = pair();
  r.world = w;
  assert(!act(0).customEvents.includes("触碰禁铃"));
  assert.equal(act(0, "risk").mark, 1);
  assert.equal(act(0, "risk").mark, 2);
  assert(r.g.triggered.includes(lines[1]));
});
test("创世阶段采用有界输出，复核逐条绑定触发记录与出城形态", async (t) => {
  const prev = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = "local-test";
  t.after(() => {
    if (prev === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prev;
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const payload = JSON.parse(opts.body);
    calls.push(payload);
    return Response.json({
      choices: [
        { message: { content: JSON.stringify({ ok: true, errors: [] }) } },
      ],
    });
  });
  await official("build", { mode: "新手", required: [0] });
  const lines = ["只有变成猫才能出城", "打响指就会变成猫"];
  const w = await design("新手", lines, async () => ({
    title: "响指",
    story: "月落",
    tasks: [1, 2],
    laws: [
      { text: lines[0], on: "出城", need: "猫" },
      { text: lines[1], on: "打响指", grant: "猫" },
    ],
  }));
  await verify("新手", w, official);
  assert.equal(
    w.proof.path.filter(([, op, arg]) => op === "event" && arg === "打响指")
      .length,
    2,
  );
  assert.equal(calls.length, 3);
  for (const req of calls) {
    assert.equal(req.thinking.type, "disabled");
    assert(req.max_tokens <= 1024);
  }
  const input = JSON.parse(calls.at(-1).messages[1].content);
  assert.deepEqual(
    input.实际模拟.at(-1).players.map((p) => p.形态),
    ["猫", "猫"],
  );
  assert.equal(input.提案核对[0].实际执行.独立实测对象, "本人和伙伴");
  assert.equal(input.提案核对[1].实际执行.独立实测对象, "本人");
});

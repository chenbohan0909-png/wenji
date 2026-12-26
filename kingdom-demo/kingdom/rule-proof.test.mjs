import { test } from "node:test";
import assert from "node:assert/strict";
import { room } from "./engine.mjs";
import { play } from "./adventure.mjs";
import { design, verify } from "./creative.mjs";

const law = (text, on, fields) => ({ text, on, ...fields });
async function compile(laws, mode = "新手") {
  let w = await design(
    mode,
    laws.map((x) => x.text),
    async () => ({
      title: "星夜",
      story: "月光落在城门。",
      tasks: [1, 2],
      laws,
    }),
  );
  return verify(mode, w, async () => ({ ok: true }));
}
test("即使复核模型放行，非主线动作也不能同时授予和移除同一状态", async () => {
  const a = law("唱歌获得隐身", "唱歌", { grant: "隐身" }),
    b = law("唱歌消除隐身", "唱歌", { remove: "隐身", need: "隐身" });
  for (const pair of [
    [a, b],
    [b, a],
    [a, { ...b, scope: "双方" }],
  ])
    await assert.rejects(compile(pair), /冲突/);
});
test("没有前置来源、效果空转、时间耗尽、可选循环都不能开局", async () => {
  for (const laws of [
    [law("需要羽毛", "跳舞", { need: "羽毛", grant: "花瓣" })],
    [law("拍手失去彩虹", "拍手", { remove: "彩虹" })],
    [law("入场就有记忆", "挥手", { grant: "记忆" })],
    [law("钟响后获得云朵", "定时", { period: 600, grant: "云朵" })],
    [
      law("敲鼓", "敲鼓", { need: "日印", grant: "月印" }),
      law("吹笛", "吹笛", { need: "月印", grant: "日印" }),
    ],
    [law("戴帽", "调查", { at: 3, need: "不存在的状态", grant: "帽子" })],
  ])
    await assert.rejects(compile(laws), /触发|无法|效果|前置|超时|循环/);
});
test("不同地点的相反效果允许，必须真能依次获得和失去", async () => {
  const w = await compile([
    law("广场拍手得到火花", "拍手", { at: 0, grant: "火花" }),
    law("钟楼拍手失去火花", "拍手", { at: 2, remove: "火花", need: "火花" }),
  ]);
  assert.equal(w.coverage.length, 2);
  assert(!w.proof.path.some((x) => x[1] === "event"));
});
test("验证非主线地点、伙伴、定时触发和出城门槛", async () => {
  let w = await compile([
    law("在钟楼学鸭子叫会让双方都获得鸭王称号", "学鸭子叫", {
      at: 2,
      scope: "双方",
      grant: "鸭王称号",
    }),
    law("只有获得鸭王称号才能出城", "出城", { need: "鸭王称号" }),
    law("与掌柜交谈让伙伴获得羽毛", "交谈", {
      at: 1,
      scope: "伙伴",
      grant: "羽毛",
    }),
    law("有猫耳时每分钟会得到星星", "定时", {
      period: 60,
      need: "猫耳",
      grant: "星星",
    }),
  ]);
  assert.equal(w.coverage.length, 4);
  assert.deepEqual(w.coverage[0].targets, [0, 1]);
  assert.equal(w.coverage[2].targets[0], 1 - w.coverage[2].seat);
  assert.equal(w.coverage[3].second, 60);
});
test("语义直接矛盾不进入世界，拒绝后可重新提案", async () => {
  for (const pair of [
    ["只有持有彩虹护照的人才能出城", "持有彩虹护照的人不得出城"],
    ["只有变成猫才能出城", "变成猫的人绝对不能出城"],
    [
      "玩家必须独自一人出城，不能与伙伴一起出城",
      "两个玩家必须同时结伴出城，不能单独出城",
    ],
    ["打喷嚏会获得隐身", "打喷嚏会失去隐身"],
    ["每个玩家打喷嚏都会变成猫", "每个玩家打喷嚏都会立刻变回人类"],
  ]) {
    const r = room(true);
    const run = (i, op, arg) =>
      play(r, String(i), { op, arg }, Date.now(), async () => {
        throw Error("不能依赖模型识别明确冲突");
      });
    for (let i = 0; i < 2; i++) run(i, "join", { name: "玩家" + i, avatar: i });
    run(0, "ready");
    run(1, "ready");
    run(0, "submit", [pair[0]]);
    run(1, "submit", [pair[1]]);
    await r.pending;
    assert.equal(r.phase, "未通过校验");
    assert(!r.world && !r.start);
    for (const i of [0, 1]) assert.match(run(i, "sync").ruleIssue, /冲突/);
    run(0, "edit");
    assert(!run(1, "sync").ruleIssue);
  }
});

test("有条件的同一动作不会绕过校验，非主线死规则不能借改写确认开局", async () => {
  const r = room(true);
  const run = (i, op, arg) =>
    play(r, String(i), { op, arg }, Date.now(), async (job) =>
      job === "design"
        ? {
            title: "晨雾",
            story: "广场上有一层雾。",
            tasks: [1, 2],
            laws: [
              law("跳舞会消除雾气", "跳舞", { remove: "雾气" }),
              law("挥手会获得星星", "挥手", { grant: "星星" }),
            ],
          }
        : { ok: true },
    );
  for (let i = 0; i < 2; i++) run(i, "join", { name: "玩家" + i, avatar: i });
  run(0, "ready");
  run(1, "ready");
  run(0, "submit", ["跳舞会消除雾气。"]);
  run(1, "submit", ["挥手会获得星星"]);
  await r.pending;
  assert.equal(r.phase, "确认改写");
  run(0, "confirm", ["跳舞会消除雾气"]);
  await r.pending;
  assert.equal(r.phase, "未通过校验");
  assert.match(run(1, "sync").ruleIssue, /跳舞/);
  assert(!r.world && !r.start);
});
test("不能靠错误对象、无效解除动作或瞬时抵消通过模拟", async () => {
  await assert.rejects(
    compile([
      law("唱歌让伙伴获得羽毛", "唱歌", { grant: "羽毛", scope: "伙伴" }),
      law("挥手消除自己的羽毛", "挥手", {
        remove: "羽毛",
        at: 0,
        need: "羽毛",
      }),
      law("挥手让自己获得羽毛", "挥手", { grant: "羽毛", at: 0 }),
    ]),
    /冲突/,
  );
  await assert.rejects(
    compile([
      law("拍手获得星光", "拍手", { grant: "星光", undo: "闭眼" }),
      law("闭眼需要星光，会失去月亮", "闭眼", { need: "星光", remove: "月亮" }),
    ]),
    /触发|解除/,
  );
  await assert.rejects(
    compile([
      law("拍手获得星光", "拍手", { grant: "星光" }),
      law("跳舞失去星光", "跳舞", { remove: "星光", need: "星光" }),
      law("跳舞也需要月亮", "跳舞", { need: "月亮", grant: "帽子" }),
    ]),
    /前置/,
  );
});
test("同一事件作用于不同对象时允许一方得到，另一方失去", async () => {
  const w = await compile([
    law("唱歌获得羽毛", "唱歌", { grant: "羽毛" }),
    law("跳舞让伙伴获得羽毛", "跳舞", { grant: "羽毛", scope: "伙伴" }),
    law("跳舞会消除自己的羽毛", "跳舞", { remove: "羽毛", need: "羽毛" }),
  ]);
  assert.equal(w.coverage.length, 3);
  assert.equal(w.coverage[1].targets[0], 1 - w.coverage[1].seat);
  assert.equal(w.coverage[2].targets[0], w.coverage[2].seat);
});

test("同一解除动作由正反两条规则描述，按整次操作的前后状态核实", async () => {
  const w = await compile([
    law("打喷嚏会获得隐身", "打喷嚏", { grant: "隐身", undo: "拍手" }),
    law("拍手会失去隐身", "拍手", { remove: "隐身", need: "隐身" }),
  ]);
  assert.equal(w.coverage.length, 2);
});

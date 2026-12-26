import { test } from "node:test";
import assert from "node:assert/strict";
import { room } from "./engine.mjs";
import { play, replayWorld } from "./adventure.mjs";
import { catalogId, deps, jointIds, rules } from "./rules.mjs";
import { audit, build, simulate } from "./world.mjs";
import { design } from "./creative.mjs";

const ribbon = "队伍取得铜铃后才能拾取月光绸带";
const bell = "队伍取得月光绸带后才能拾取铜铃";
const ask = async (job, data) => {
  if (job === "review") return { ok: true };
  const base = {
    title: "月下相遇",
    story: "猫爪印落在石阶上。",
    tasks: [1, 2],
  };
  if (job === "build") return { ...base, ids: data.suggestedIds };
  assert.equal(job, "design");
  return {
    ...base,
    laws: data.proposals.map((text) => ({ text, on: "拍手", grant: "星星" })),
  };
};
async function setup(lines, model = ask) {
  const r = room(true);
  let n = 0;
  const go = (seat, op = "sync", arg) =>
    play(
      r,
      String(seat),
      { op, arg, epoch: 0, round: 1, uid: String(++n) },
      Date.now(),
      model,
    );
  for (let i = 0; i < 2; i++) go(i, "join", { name: "玩家" + i, avatar: i });
  for (let i = 0; i < 2; i++) go(i, "ready");
  for (let i = 0; i < 2; i++) go(i, "submit", lines[i]);
  await r.pending;
  await r.pending;
  return { r, go };
}
test("互锁保留原物品和拾取动作，双方看到同一理由，只能由原作者确认或拒绝", async () => {
  const { r, go } = await setup([[ribbon], [bell]]);
  const a = go(0),
    b = go(1);
  assert.equal(a.phase, "确认改写");
  assert.deepEqual(a.suggest, [ribbon]);
  assert.deepEqual(a.changes, b.changes);
  assert.equal(a.changes.length, 1);
  assert.match(b.changes[0].reason, /循环/);
  assert.match(b.suggest[0], /月光绸带.*拾取铜铃.*钟楼.*铜铃/);
  assert.doesNotMatch(b.suggest[0], /鱼干|徽章|出城/);
  assert.throws(() => go(0, "confirm", b.suggest));
  assert.throws(() => go(1, "confirm", ["出城还需鱼干"]));
  assert(!r.start && !r.world);
  go(1, "edit");
  assert.deepEqual(go(0).previous, [ribbon]);
  assert.deepEqual(go(1).previous, [bell]);
  assert.equal(go(0).changes, undefined);
  assert.equal(go(1).suggest, undefined);
});
test("例外只在会合时生效，归还后持有原前置物可单人拿取，最终双人出城", async () => {
  const { r, go } = await setup([[ribbon], [bell]]);
  const suggestion = go(1).suggest;
  go(1, "confirm", suggestion);
  await r.pending;
  assert.equal(r.phase, "探索");
  assert(r.world.public.rules.includes(suggestion[0]));
  go(0, "move", 1);
  assert.throws(() => go(0, "take", 1), /铜铃/);
  go(1, "move", 2);
  assert.throws(() => go(1, "take", 2), /钟楼/);
  go(0, "move", 2);
  go(1, "take", 2);
  go(0, "move", 1);
  go(0, "take", 1);
  go(1, "drop", 2);
  go(1, "take", 2);
  go(0, "move", 4);
  go(1, "move", 4);
  assert.equal(go(1, "escape").phase, "双人通关");
});
test("顺序反转、口语写法、三项循环和王宫隐含依赖都原地解环", async () => {
  for (const lines of [
    [bell, ribbon],
    ["先拿铜铃，才能拿月光绸带。", "先取得月光绸带才能取铜铃"],
    [rules[2], ribbon, "队伍取得鱼干后才能拾取铜铃"],
    ["队伍取得金猫徽章后才能拾取铜铃", "双方必须在城门会合"],
  ]) {
    const ids = await audit("新手", lines);
    assert.equal(ids.filter((x) => jointIds.has(x)).length, 1);
    ids.forEach((x, i) => assert.deepEqual(deps[x], deps[catalogId(lines[i])]));
    for (const [mode, kind] of [
      ["新手", "true"],
      ["普通", "hidden"],
      ["普通", "false"],
    ]) {
      const w = await build(mode, ids, ask, () => {}, kind);
      replayWorld(mode, w, w.proof.path);
      assert(ids.every((id) => w.public.rules.includes(rules[id])));
    }
  }
});
test("优先改一条能同时解开两个环的提案，合法重复和无关提案不动", async () => {
  const lines = [
    bell,
    ribbon,
    "队伍取得铜铃后才能拾取鱼干",
    "队伍取得鱼干后才能拾取月光绸带",
    rules[13],
  ];
  const ids = await audit("新手", lines);
  assert(jointIds.has(ids[0]));
  assert.deepEqual(ids.slice(1), lines.slice(1).map(catalogId));
  assert(simulate("新手", { ids, tasks: [1, 2] }));
  assert.deepEqual(await audit("新手", [bell, bell, rules[13]]), [
    catalogId(bell),
    catalogId(bell),
    13,
  ]);
});
test("混合原创规则保留原句，例外仍须双人实测及逐条验证", async () => {
  const a = "先拿铜铃才能拿月光绸带",
    b = "拍手会获得星星";
  const { r, go } = await setup([[a, b], [bell]]);
  assert.equal(r.phase, "确认改写");
  assert.deepEqual(go(0).suggest, [a, b]);
  go(1, "confirm", go(1).suggest);
  await r.pending;
  assert.equal(r.phase, "探索");
  assert.equal(r.world.coverage.length, 3);
  go(1, "move", 2);
  assert.throws(() => go(1, "take", 2), /钟楼/);
  go(0, "move", 2);
  go(1, "take", 2);
  assert(go(0, "event", "拍手").traits.includes("星星"));
});
test("模型擅自换物品、动作、对象、否定或无关预设时不发出建议", async () => {
  const text = "在钟楼拍手会让伙伴获得星星";
  for (const other of [
    "出城还需鱼干",
    "在钟楼拍手会让伙伴获得月亮",
    "在钟楼挥手会让伙伴获得星星",
    "在钟楼拍手会让自己获得星星",
    "在钟楼拍手不会让伙伴获得星星",
  ]) {
    await assert.rejects(
      design("新手", [text], async () => ({
        title: "星光",
        story: "月色",
        tasks: [1, 2],
        laws: [{ text: other, on: "拍手", grant: "星星" }],
      })),
      /原意/,
    );
  }
  const { r, go } = await setup(
    [["让小猫飞上天"], ["拍手会获得星星"]],
    async (job, data) => {
      const draft = await ask(job, data);
      draft.laws[0].text = "出城还需鱼干";
      return draft;
    },
  );
  assert.equal(r.phase, "未通过校验");
  assert.match(go(0).ruleIssue, /小猫飞上天/);
  assert.equal(go(0).suggest, undefined);
  assert(!r.world);
});
test("旧版房间残留的不相关建议不能被继续接受", async () => {
  const { r, go } = await setup([[ribbon], [bell]]);
  r.players[1].suggest = [rules[0]];
  const state = go(1, "confirm", [rules[0]]);
  assert.equal(state.phase, "未通过校验");
  assert(!state.suggest && !r.world && !r.accepted);
  go(1, "edit");
  assert.deepEqual(go(1).previous, [bell]);
});
test("复核能看见两人会合取铃，以及另一人随后凭全队铜铃取得绸带", async () => {
  const ids = await audit("新手", [ribbon, bell]);
  const w = await design(
    "新手",
    [ribbon, "拍手会获得星星", rules[ids[1]]],
    ask,
  );
  const trace = [];
  simulate("新手", w, trace);
  const copper = trace.find((x) => x.队伍新取得 === "铜铃");
  const silk = trace.find((x) => x.队伍新取得 === "月光绸带");
  assert.equal(copper.全队在此会合, true);
  assert.equal(copper.地点, "钟楼");
  assert(!copper.拾取前队伍物品.includes("月光绸带"));
  assert(silk.拾取前队伍物品.includes("铜铃"));
  assert.notEqual(silk.拾取者, copper.拾取者);
  assert(copper.步骤 < silk.步骤);
});

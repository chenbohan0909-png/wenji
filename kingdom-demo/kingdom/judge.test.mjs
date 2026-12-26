import { play } from "./adventure.mjs";
import { room } from "./engine.mjs";
import assert from "node:assert/strict";
function setup(mode) {
  const r = room(true),
    queue = [];
  let seq = 0;
  const ask = (job, x) =>
    new Promise((resolve) => {
      assert.equal(job, "judge");
      queue.push({ x, resolve });
    });
  const go = (i, op = "sync", arg, uid = String(++seq)) =>
    play(r, String(i), { op, arg, epoch: 0, round: 1, uid }, Date.now(), ask);
  for (const i of [0, 1]) go(i, "join", { name: "测试" + i, avatar: i });
  go(0, "mode", mode);
  go(0, "quick");
  go(0, "ready");
  go(1, "ready");
  function begin(i, text = "临场尝试", id) {
    go(i, "free", text, id);
    const { x, resolve } = queue.shift(),
      task = r.players[i].wait.task;
    return {
      x,
      async end(out) {
        resolve({ ok: true, basis: "测试判据", story: "测试尝试", ...out });
        await task;
        return go(i);
      },
    };
  }
  return { r, begin, go };
}
for (const mode of ["新手", "普通"]) {
  const { r, begin, go } = setup(mode);
  const x = begin(0, "突发奇想", "repeat");
  assert(!("options" in x.x) && !("key" in x.x));
  go(1, "move", 1);
  go(1, "inspect");
  assert.equal(go(1).players[1].pos, 1);
  await x.end({ ops: [["move", "钟楼"]] });
  assert.equal(go(0).players[0].pos, 2);
  go(0, "move", 0);
  go(1, "move", 0);
  go(0, "free", "重复请求", "repeat");
  assert(!r.players[0].wait);
  const initial = structuredClone([
    r.taken,
    r.players[0].bag,
    r.players[0].pos,
  ]);
  for (const proposal of [
    {
      ops: [
        ["take", "鱼干"],
        ["move", "王宫"],
      ],
    },
    { ops: [["move", "猫星"]] },
    { ops: [["take", "鱼干"]], objects: [["铜铃", "none", "self"]] },
    { objects: [["残片", "scene", "self"]] },
    { uses: ["鱼干"], facts: [["scene", "虚假", "已用"]] },
    { ok: false, ops: [["take", "鱼干"]], facts: [["self", "作弊", "成功"]] },
  ]) {
    const out = await begin(0).end(proposal);
    assert.match(out.note, /未执行/);
    assert.deepEqual([r.taken, r.players[0].bag, r.players[0].pos], initial);
    assert.deepEqual(out.facts, []);
  }
  const out = await begin(0).end({
    facts: [
      ["scene", "花坛", "被雨水浸湿"],
      ["self", "线索", "密语"],
      ["npc", "情绪", "期待"],
    ],
  });
  assert.equal(out.facts.length, 3);
  const next = begin(1);
  assert(!JSON.stringify(next.x).includes("密语"));
  assert(next.x.local.some((x) => x.includes("期待")));
  await next.end({ facts: [["scene", "花坛", "种下了一粒种子"]] });
  assert(go(0).facts.some((x) => x.includes("种下了一粒种子")));
  go(1, "move", 1);
  assert.equal(go(1).facts.length, 0);
  go(1, "move", 0);
  await begin(0).end({
    objects: [["玻璃风铃", "none", "self"]],
    facts: [["self", "持有物", "玻璃风铃"]],
  });
  assert.deepEqual(go(0).objects, [["玻璃风铃", "self"]]);
  assert.deepEqual(go(1).objects, []);
  await begin(0).end({ objects: [["玻璃风铃", "self", "scene"]] });
  const a = begin(0),
    b = begin(1);
  await b.end({ objects: [["玻璃风铃", "scene", "self"]] });
  assert.match(
    (await a.end({ objects: [["玻璃风铃", "scene", "self"]] })).note,
    /现场已变化/,
  );
  assert.deepEqual(go(1).objects, [["玻璃风铃", "self"]]);
  assert.equal(r.g.objects.length, 1);
  const late = begin(0);
  go(0, "inspect");
  await late.end({ ops: [["take", "鱼干"]] });
  assert.deepEqual(go(0).bag, []);
  go(0, "take", 0);
  await begin(0).end({
    ops: [["gift", "鱼干"]],
    objects: [["鱼干", "self", "npc"]],
  });
  assert.equal(go(0).fishAt, 0);
  assert.deepEqual(go(0).bag, []);
  assert.equal(r.g.objects.length, 1);
  go(0, "retrieve");
  for (const [i, op, n] of r.world.proof.path.slice(2)) go(i, op, n);
  assert.equal(r.phase, "双人通关");
  go(0, "retry");
  go(1, "retry");
  assert.deepEqual(go(0).facts, []);
  assert.deepEqual(go(1).objects, []);
  console.log(
    mode,
    "无动作菜单、双端异步、原子回滚、越权拦截、私有和场景隔离、物件争抢、改选取消、赠送去重及重置通过",
  );
}

// Regression from room 947716: an event and a secondary fact describe
// one transition. A failed validation still rolls back the entire action.
for (const mode of ["新手", "普通"]) {
  for (const [trait, grant, undo] of [
    ["猫耳", "说谎", "坦白真相"],
    ["夜视", "点亮星灯", "吹灭星灯"],
  ]) {
    const { r, begin, go } = setup(mode);
    r.world = {
      ...r.world,
      laws: [
        {
          on: grant,
          undo,
          grant: trait,
          remove: "",
          at: -1,
          scope: "自己",
          text: "测试状态",
        },
      ],
    };
    const active = () =>
      trait === "猫耳" ? go(0).mark === 1 : go(0).traits.includes(trait);
    const first = await begin(0).end({
      ops: [["event", grant]],
      facts: [["npc", "态度", "警惕"]],
    });
    assert(active());
    const result = await begin(0).end({
      ops: [["event", undo]],
      facts: [
        ["self", trait, null],
        ["npc", "态度", "释然"],
      ],
    });
    assert(!active(), result.note);
    assert.deepEqual(result.facts, [["npc", "态度", "释然"]]);
    const spoof = await begin(0).end({ facts: [["self", trait, "已获得"]] });
    assert.match(spoof.note, /未执行/);
    assert(!active());
    const applied = await begin(0).end({
      ops: [["event", grant]],
      facts: [["self", trait, "已获得"]],
    });
    assert(active());
    assert.deepEqual(applied.facts, result.facts);
    const failed = await begin(0).end({
      ops: [["event", undo]],
      facts: [
        ["self", trait, null],
        ["scene", "不存在的记录", null],
      ],
    });
    assert.match(failed.note, /未执行/);
    assert(active());
    // Some providers repeat a successful undo as text instead of null.
    const undoText = await begin(0).end({
      ops: [["event", undo]],
      facts: [["self", trait, "已解除"]],
    });
    assert(!active());
    assert(
      !undoText.facts.some(([scope, key]) => scope === "self" && key === trait),
    );
    assert.match(
      (await begin(0).end({ facts: [["self", trait, "已解除"]] })).note,
      /未执行/,
    );
    console.log(mode, trait, "重复状态更新、伪造拦截、无关删除回滚通过");
  }
}

for (const mode of ["新手", "普通"]) {
  const { begin, go } = setup(mode);
  await begin(0).end({ story: "先前的记忆" });
  const after = await begin(0, "我悄悄跟踪邮差，看看他去哪里").end({
    story: "你沿广场边缘跟着邮差去了猫咪商店。",
    facts: [["npc", "邮差行踪", "已经去了猫咪商店"]],
  });
  assert.match(after.note, /邮差/);
  assert.equal(after.memories.length, 2);
  assert.equal(after.memories.at(-1), after.note);
  assert.doesNotMatch(
    JSON.stringify([after.memories, go(1).facts]),
    /猫咪商店/,
  );
  assert.equal(after.players[0].pos, 0);
}
{
  const { begin, go } = setup("新手");
  const after = await begin(0, "我悄悄跟踪邮差，看看他去哪里").end({
    story: "跟到了商店。",
    ops: [
      ["move", "猫咪商店"],
      ["take", "月光绸带"],
    ],
    facts: [["npc", "邮差去向", "去了店里"]],
  });
  assert.equal(after.players[0].pos, 0);
  assert.equal(after.bag.length, 0);
  assert.equal(go(1).facts.length, 0);
  assert.match(after.memories.at(-1), /邮差/);
  const move = await begin(0, "我跟着邮差前往猫咪商店").end({
    ops: [["move", "猫咪商店"]],
  });
  assert.equal(move.players[0].pos, 1);
}
{
  const { begin, go, r } = setup("新手");
  r.world = {
    ...r.world,
    laws: [
      {
        text: "说谎长猫耳",
        on: "说谎",
        undo: "坦白真相",
        at: -1,
        grant: "猫耳",
        remove: "",
        scope: "自己",
      },
    ],
  };
  go(0, "free", "说谎");
  assert.equal(go(0).mark, 1);
  const after = await begin(0, "我向邮差坦白之前的谎话").end({
    ops: [
      ["event", "坦白真相"],
      ["take", "鱼干"],
    ],
    facts: [["self", "猫耳", "已解除"]],
  });
  assert.equal(after.mark, 0);
  assert.deepEqual(after.bag, []);
  assert.equal(after.available, true);
}

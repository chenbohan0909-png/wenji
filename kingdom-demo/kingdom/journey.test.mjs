import assert from "node:assert/strict";
import { play } from "./adventure.mjs";
import { room } from "./engine.mjs";
for (const mode of ["新手", "普通"]) {
  const r = room(true),
    queue = [];
  let uid = 0;
  const go = (i, op = "sync", arg) =>
    play(
      r,
      "" + i,
      { op, arg, round: 1, epoch: 0, uid: String(++uid) },
      Date.now(),
      () => new Promise((resolve) => queue.push(resolve)),
    );
  const words = (i, s) => go(i, "free", s);
  const start = (i, s) => {
    words(i, s);
    const { task } = r.players[i].wait,
      finish = queue.shift();
    return async (out) => {
      finish({ ok: true, basis: "检定", story: "你留下一道记号。", ...out });
      await task;
      return go(i);
    };
  };
  for (let i = 0; i < 2; i++)
    go(i, "join", { name: ["天青", "小叶"][i], avatar: i });
  go(0, "mode", mode);
  go(0, "quick");
  go(0, "ready");
  go(1, "ready");
  const saved = r.world.laws;
  r.world.laws = [
    { text: "挥手赠羽毛", on: "挥手", scope: "伙伴", at: 0, grant: "银色羽毛" },
  ];
  const wave = [start(0, "我挥挥手"), start(1, "我也挥手")];
  for (const finish of wave) await finish({ ops: [["event", "挥手"]] });
  for (const p of r.players) assert(p.traits.includes("银色羽毛"), p.note);
  const rule = {
    text: "在商店摸下巴会获得霞光结",
    on: "摸下巴",
    scope: "自己",
    at: 1,
    grant: "霞光结",
  };
  r.world.laws = [rule];
  r.world.public.rules.push(rule.text);
  for (const [i, line] of [
    "我去猫咪商店摸一下那只猫的下巴。",
    "我去猫咪商店摸摸猫下巴。",
  ].entries()) {
    words(i, line);
    assert(r.players[i].traits.includes(rule.grant), r.players[i].note);
    go(i, "move", 0);
  }
  r.world.public.rules.pop();
  const bow = {
    text: "在商店鞠躬会让伙伴获得紫藤星",
    on: "鞠躬",
    scope: "伙伴",
    at: 1,
    grant: "紫藤星",
  };
  r.world.laws = [bow];
  r.world.public.rules.push(bow.text);
  words(0, "我跑去猫咪商店，朝店里的猫鞠躬，看能不能自己搞到紫藤星。");
  assert(r.players[1].traits.includes("紫藤星"));
  assert(!r.players[0].traits.includes("紫藤星"));
  go(1, "move", 1);
  words(1, "我先自己在帘子前鞠个躬试试。");
  assert(r.players[0].traits.includes("紫藤星"));
  assert.match(go(1).note, /伙伴获得紫藤星/);
  words(1, "我翻一下背包，看看里面到底能不能看到紫藤星。");
  assert.match(go(1).note, /你已获得/);
  go(1, "move", 0);
  go(0, "move", 0);
  r.world.public.rules.pop();
  r.world.laws = saved;
  const one = start(0, "用树枝画一扇窗"),
    two = start(1, "在另一边画太阳");
  await one({ facts: [["scene", "窗户", "画好了"]] });
  assert.equal(
    (await two({ facts: [["scene", "太阳", "画好了"]] })).facts.length,
    2,
  );
  const p = start(0, "继续画"),
    q = start(1, "修改窗户");
  await p({ facts: [["scene", "窗户", "加了窗帘"]] });
  assert.match(
    (await q({ facts: [["scene", "窗户", "擦掉了"]] })).note,
    /现场已变化/,
  );
  const mark = await start(
    0,
    "用鞋尖画个螺旋路标，让伙伴也能看见",
  )({
    facts: [
      ["scene", "广场浮尘", "画了螺旋路标，伙伴也能看见"],
      ["scene", "假象", "伙伴就在中央广场"],
      ["scene", "广场铜铃", "在地面"],
    ],
  });
  assert(JSON.stringify(go(1).facts).includes("螺旋路标"));
  assert(!/假象|广场铜铃/.test(JSON.stringify(mark.facts)));
  const look = start(0, "伙伴在哪");
  go(1, "move", 1);
  const s = await look({
    story: "队友就在身旁。",
    facts: [["scene", "身影", "伙伴在你身旁"]],
  });
  assert.match(s.note, /猫咪商店/);
  assert(!JSON.stringify(s.facts).includes("身影"));
  const fish = await start(
    1,
    "我的鱼干呢",
  )({ story: "鱼干就在你口袋。", facts: [["self", "鱼干", "在口袋里"]] });
  assert.match(fish.note, /中央广场/);
  assert(!JSON.stringify(fish.memories).includes("鱼干"));
  await start(
    1,
    "我在猫咪商店的货架边再转转，看能不能淘点出门用得上的小东西。",
  )({ story: "货架上有些旧线团。" });
  const bell = await start(
    1,
    "柜台上有铜铃吗",
  )({ story: "铜铃需要认主", facts: [["scene", "柜台铜铃", "需要认主"]] });
  assert.match(bell.note, /钟楼/);
  assert(!JSON.stringify(bell.facts).includes("认主"));
  for (const line of [
    "我先看看脚边的鱼干，顺手抓起来。",
    "我按屏幕上的拾取鱼干按钮再试一次。",
    "拾取鱼干",
  ]) {
    words(0, line);
    assert(go(0).bag.includes(0), line);
    go(0, "drop", 0);
  }
  const readOnly = "我弯腰看看脚边那条鱼干。";
  words(0, readOnly);
  assert.match(go(0).note, /尚未拾取/);
  assert.deepEqual(go(0).bag, []);
  const inspect = await start(
    0,
    "我先看看脚边有什么能捡的",
  )({ ops: [["take", "鱼干"]] });
  assert.deepEqual(inspect.bag, []);
  const unsure = await start(
    0,
    "我蹲下来看看脚边那包鱼干，犹豫要不要先捡起来。",
  )({ ops: [["take", "鱼干"]] });
  assert.deepEqual(unsure.bag, []);
  words(0, "我先蹲下来看看脚边那袋鱼干，然后随手捡一条试试。");
  assert(go(0).bag.includes(0));
  words(0, "我把小鱼干递给邮差橘子，客气地问能不能给点钟楼的线索。");
  assert.match(go(0).note, /收下.*钟楼/);
  assert(!go(0).bag.includes(0));
  words(0, "取回鱼干");
  words(0, "我把鱼干递给邮差橘子，看看它要什么。");
  assert(!go(0).bag.includes(0));
  go(0, "move", 2);
  words(0, readOnly);
  assert.match(go(0).note, /邮差橘子/);
  words(0, "我从钟楼往中央广场走，去找邮差橘子取回鱼干。");
  assert(go(0).bag.includes(0));
  words(0, "我把小鱼干递给守门人栗子，看他接不接。");
  assert.match(go(0).note, /王国城门/);
  assert(go(0).bag.includes(0));
  go(0, "gift", 0);
  words(0, "我走到橘子面前，笑着问能不能把鱼干还给我。");
  assert(go(0).bag.includes(0));
  go(0, "move", 1);
  words(0, "我把店里的月光绸带拾起来看看。");
  assert(go(0).bag.includes(1));
  const giveTrip = "我去钟楼跟小叶会合，把月光绸带交给他。";
  words(0, giveTrip);
  assert.equal(r.players[0].pos, 1);
  assert(!go(1).offer);
  go(1, "move", 2);
  words(0, giveTrip);
  assert.equal(r.players[0].pos, 2);
  assert(go(1).offer);
  words(0, "收下");
  assert.match(go(0).note, /等待伙伴/);
  assert(go(1).offer);
  words(1, "我拒绝这次交接");
  assert(!go(0).offer);
  words(0, "绸带交给队友");
  words(0, "取消交接");
  assert(!go(1).offer);
  words(0, "我把绸带交给伙伴");
  words(1, "我接过天青手里的月光绸带");
  assert(go(1).bag.includes(1));
  assert(!go(0).bag.includes(1));
  go(0, "move", 2);
  await start(
    0,
    "先把钟楼里的铜铃拿上，然后看看能不能在这里给雨果留句提醒。",
  )({ ops: [["take", "铜铃"]] });
  assert(go(0).bag.includes(2));
  go(1, "move", 1);
  words(0, "我先下楼去猫咪商店找小叶，把铜铃带给他看。");
  assert.equal(r.players[0].pos, 1);
  assert(r.players[0].shared.includes(2) && go(0).bag.includes(2));
  assert(!go(1).offer);
  go(1, "move", 3);
  go(1, "take", 3);
  words(0, "我先点开王国城门，过去等小叶。");
  assert.equal(r.players[0].pos, 4);
  go(1, "move", 4);
  words(0, "我把小鱼干递给守门人栗子，看他接不接。");
  assert(!go(0).bag.includes(0));
  words(0, "我取回鱼干");
  assert(go(0).bag.includes(0));
  assert(go(0).guide.ready);
  assert.match(go(1).guide.tip, /一起出城/);
  await start(
    0,
    "我先开口问问守门人栗子，是不是直接点一起出城就行？",
  )({ ops: [["escape", 0]] });
  assert.equal(go(1).phase, "探索");
  assert.equal(go(1, "escape").phase, "双人通关");
  console.log(mode, "位置、鱼干、假铃、并发合并、同键冲突、口语交接及会合通过");
}

import { mismatch } from "./semantic.mjs";
const clear = {
  text: "在钟楼眨眼会消除蜜糖光晕",
  at: 2,
  on: "眨眼",
  scope: "自己",
  remove: "蜜糖光晕",
};
for (const need of ["", "蜜糖光晕"])
  assert.equal(mismatch([{ ...clear, need }]), "");
for (const bad of [
  { need: "另一状态" },
  { remove: "无关效果" },
  { scope: "伙伴" },
  { at: 1 },
])
  assert(mismatch([{ ...clear, ...bad }]));

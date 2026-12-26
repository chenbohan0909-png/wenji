import { items, places } from "./engine.mjs";
export const residents = [
  "邮差橘子",
  "掌柜花卷",
  "守钟人墨爪",
  "王后银雪",
  "守门人栗子",
];
export const clues = [
  "广场的鱼干或许能换来别处的信任。",
  "月光绸带能系住远处的铃声。",
  "钟声响起之后，王宫才肯开门。",
  "金猫徽章藏在王座下，看看守则是否需要它。",
  "连独行侠也得等伙伴。出城前，先确认两人带齐了信物。",
];
export function choices(p) {
  return [
    ...places.map((x, i) => ["move", i, "前往" + x]),
    ...items.map((x, i) => ["take", i, "拾取" + x]),
    ["npc", 0, "与" + residents[p.pos] + "交谈"],
    ["inspect", 0, "调查周围"],
    ["help", 0, "向主持人求助"],
    ["rescue", 0, "帮助伙伴恢复人形"],
    ...items.map((x, i) => ["share", i, "展示" + x + "的信息"]),
    ["gift", 0, "把小鱼干送给" + residents[p.pos]],
    ["retrieve", 0, "取回鱼干"],
  ];
}
export function literal(t, list) {
  const line = t.trim().replace(/[。！!]$/, "");
  const i = list.findIndex((x) => x[2] === line);
  if (i >= 0) return list[i];
  for (const [op, names, re] of [
    ["move", places, /^(?:我想|我要|我)?(?:去|走到|跑到|前往)(.+)$/],
    ["take", items, /^(?:我想|我要|我)?(?:拿起|捡起|拾取|拿走)(.+)$/],
  ]) {
    const m = line.match(re);
    if (m && names.includes(m[1])) return [op, names.indexOf(m[1])];
  }
}

// Separate a courtesy question from a completed offer. Never infer an offer
// from a conditional question about whether giving would help.
export function giftAndAsk(text, pos) {
  const m = text
    .trim()
    .match(
      /^([^，,。！？?]+)[，,](?:再|顺便|然后|并)?(?:客气地|礼貌地|轻声|小声|笑着)?(?:问问|询问|问|打听一下|打听)([^，,。！？?]+)[。！？?]?$/,
    );
  if (
    !m ||
    !/线索|消息|提示|怎么走|在哪|在哪儿|有什么用|有什么反应|情报|怎么拿|怎么去|怎么出城/.test(
      m[2],
    )
  )
    return;
  const cmd = giftIntent(m[1], pos);
  if (cmd?.[0] === "gift") return ["giftAsk", cmd[1]];
}

// Resolve a pronoun against the resident displayed in the current scene.
export function giftIntent(text, pos) {
  const line = text
    .replace(/\s/g, "")
    .replace(/[。！!]$/, "")
    .replace(/^我(?:想要|想|要|决定)?/, "")
    // A reaction after an explicit handover is not a second item transfer.
    .replace(
      /[，,]看(?:看)?[它他她](?:要什么|接不接|收不收|有什么反应|的反应|会不会收下)$/,
      "",
    )
    .replace("小鱼干", "鱼干");
  const object =
    "(?:我的|背包里的|一条|一份|这条|这份)?(鱼干|月光绸带|铜铃|金猫徽章)";
  const target =
    "(邮差橘子|邮差|橘子|掌柜花卷|掌柜|花卷|守钟人墨爪|守钟人|墨爪|王后银雪|王后|银雪|守门人栗子|守门人|栗子|他|她|它|这个NPC|伙伴|队友)";
  const verb = "(?:送给|交给|递给|赠给|给|喂给|送|喂)";
  const a = line.match(
    new RegExp("^(?:把|将)?" + object + verb + target + "$"),
  );
  const b = line.match(new RegExp("^" + verb + target + object + "$"));
  if (!a && !b) return;
  const who = a ? a[2] : b[1],
    item = items.indexOf(a ? a[1] : b[2]);
  if (["伙伴", "队友"].includes(who)) return ["give", item];
  const found = residents.findIndex((x) => x.includes(who));
  if (found !== -1 && found !== pos)
    throw Error(residents[found] + "在" + places[found] + "，请先去那里。");
  return ["gift", item];
}

// Only single, affirmative commands. Questions, negations and compound plans go to the judge.
export function directAction(text) {
  const t = text.trim().replace(/[。！!]$/, "");
  const object = "(小?鱼干|月光绸带|绸带|铜铃|铃铛|金猫徽章|金色徽章|徽章)";
  // Looking first does not cancel an explicit pickup in the same sentence.
  const pickup =
    "(?:拾起|捡起|拿起|抓起|取下|拎起|拿下)(?:来)?|拾取|捡一(?:条|个|枚|块|只)|收起|拿走|拿下(?:来)?";
  const spoken = t
    .replace(/[，,、]/g, "")
    .replace(
      /^(?:我)?(?:先)?(?:弯腰|伸手|蹲下(?:来)?)?(?:看看|看一眼)?(?:把|将)?/,
      "",
    );
  const target =
    "(?:(?:店里|商店里|柜台上|脚边|地上|广场上|货架上|身旁|钟楼里)的?)?(?:这|那)?(?:一)?(?:个|条|枚|块|袋|只|包|把)?" +
    object;
  const button = t.match(
    new RegExp(
      "^(?:我)?(?:点击|点|按|按下)(?:屏幕上|界面上|地图上)?(?:的)?[“「]?(?:拾取|捡起|拿起)" +
        object +
        "[”」]?(?:按钮)?(?:再试一次|试试)?$",
    ),
  );
  if (button)
    return [
      "take",
      ["鱼干", "绸带", "铃", "徽章"].findIndex((x) => button[1].includes(x)),
    ];
  const suffix = "(?:看一看|看看|试试|放进背包|收进背包|装进背包|吧)?";
  const take =
    spoken.match(
      new RegExp(
        "^" +
          target +
          "(?:再|然后)?(?:顺手|随手|伸手)?(?:" +
          pickup +
          ")" +
          suffix +
          "$",
      ),
    ) ||
    spoken.match(new RegExp("^(?:" + pickup + ")" + target + suffix + "$"));
  if (take)
    return [
      "take",
      ["鱼干", "绸带", "铃", "徽章"].findIndex((x) => take[1].includes(x)),
    ];
  const action = "(?:拿起|拿走|捡起|拾起|拾取|捡走|收好|收起|带上|拿上|收下)";
  const det = "(?:地上|广场)?(?:的)?(?:这|那)?(?:个|条|枚|只)?";
  const prefix = "^(?:我)?(?:要|先|想|想要)?";
  for (const pattern of [
    action + det + object,
    "(?:把|将)?" +
      det +
      object +
      "(?:我)?(?:拿了|收了|装进(?:我的)?背包|揣兜里|收入囊中|收起来|带走)",
  ]) {
    const hit = t.match(new RegExp(prefix + pattern + "$"));
    if (hit)
      return [
        "take",
        ["鱼干", "绸带", "铃", "徽章"].findIndex((name) =>
          hit[1].includes(name),
        ),
      ];
  }
  const meet = t.match(
    /^(?:我)?(?:要|想)?(?:去|到|在|前往)(?:王国)?(?:城门口?|出口)(?:跟|和|与|等|等候)(?:队友|伙伴|搭档)(?:会合|汇合|碰头|见面)?$/,
  );
  if (meet) return ["move", 4];
  const find = t.match(/^(?:我)?(?:要|想)?去找(?:开店的)?(.{2,6})$/);
  if (find) {
    const pos = residents.findIndex((x) => x.includes(find[1]));
    if (pos >= 0) return ["move", pos];
  }
}

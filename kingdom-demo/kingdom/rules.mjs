export const names = ["鱼干", "月光绸带", "铜铃", "金猫徽章"];
export const rules = ["出城还需鱼干", "出城还需金猫徽章"];
export const deps = [null, null];
for (let target = 0; target < 4; target++)
  for (let need = 0; need < 4; need++) {
    if (target === need || (target === 3 && need === 2)) continue;
    deps.push([target, need]);
    rules.push("队伍取得" + names[need] + "后才能拾取" + names[target]);
  }
rules.push(
  "双方必须在城门会合",
  "王宫在取得铜铃后开放",
  "普通物品只能同场交接",
  "出城须带齐月光绸带和铜铃",
);
export const catalog = {
  rules: { ...rules },
  names: { ...names },
  base: "取物地点依次为广场、商店、钟楼、王宫。铜铃开王宫。双人在城门会合并带齐月光绸带和铜铃出城。只能同场交接。依赖按队伍计算。",
};

// Preserve all existing IDs. Variants are offered only for an actual cycle,
// never as filler rules or unsolicited alternatives from the model.
export const jointPickup = new Map();
export const jointIds = new Set();
export const itemPlaces = ["中央广场", "猫咪商店", "钟楼", "王宫"];
for (const [id, pair] of [...deps].entries()) {
  if (!pair) continue;
  const [target, need] = pair;
  const joint = rules.length;
  jointPickup.set(id, joint);
  jointIds.add(joint);
  rules.push(
    "队伍取得" +
      names[need] +
      "后才能单独拾取" +
      names[target] +
      "。两人在" +
      itemPlaces[target] +
      "会合时，可以先取" +
      names[target] +
      "。",
  );
  deps[joint] = pair;
}
export function catalogId(text) {
  const id = rules.indexOf(text);
  if (id >= 0) return id;
  // Only recognize full, unqualified, team-wide pickup conditions.
  const m = text
    .normalize("NFKC")
    .replace(/[\s,。!]/g, "")
    .match(
      /^(?:队伍|全队)?(?:只有|必须)?(?:先)?(?:取得|获得|拿到|拾取|捡到|拿)(鱼干|月光绸带|铜铃|金猫徽章)(?:以?后)?(?:才能|才可以|才可)(?:拾取|拿到|拿|取|捡起|获得)(鱼干|月光绸带|铜铃|金猫徽章)$/,
    );
  if (!m) return -1;
  return rules.indexOf("队伍取得" + m[1] + "后才能拾取" + m[2]);
}
export function jointAllowed(r, id) {
  return (
    jointIds.has(id) &&
    r.players.length === 2 &&
    r.players.every((p) => !p.watching && p.pos === deps[id][0])
  );
}

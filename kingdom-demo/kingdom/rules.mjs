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

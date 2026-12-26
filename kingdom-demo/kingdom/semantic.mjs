// Check literal constraints even when a playable proof masks a mistranslation.
// Only recognize unambiguous phrases. Open-ended proposals still need review.
export function mismatch(laws) {
  for (const l of laws) {
    const text = l.text.trim().replace(/[。！]$/, "");
    const site = text.match(
      /^在(中央广场|广场|猫咪商店|商店|钟楼|王宫|王国城门|城门)/,
    )?.[1];
    const at = [
      ["中央广场", "广场"],
      ["猫咪商店", "商店"],
      ["钟楼"],
      ["王宫"],
      ["王国城门", "城门"],
    ].findIndex((names) => names.includes(site));
    if (at >= 0 && l.at !== at) return site + "的地点编号应为" + at;
    if (
      /(?:让|使|令)(?:自己的)?(?:伙伴|队友|同伴)(?:获得|得到|失去)/.test(
        text,
      ) &&
      l.scope !== "伙伴"
    )
      return "效果应作用于伙伴";
    const gate = text.match(
      /^只有(?:获得|拥有|持有)([一-龥]{1,12}?)(?:的人)?才能(?:出城|离开王国)$/,
    );
    if (gate && (l.on !== "出城" || l.need !== gate[1]))
      return "出城条件未保留：" + gate[1];
    const simple = text.match(
      /^在(?:中央广场|广场|猫咪商店|商店|钟楼|王宫|王国城门|城门)([一-龥]{1,8}?)会(让伙伴|让同伴|让队友)?(获得|出现|消除)([一-龥]{1,10})$/,
    );
    if (
      simple &&
      !/如果|只有|并且|同时|必须|才能|或者|拾取|捡起|拿到|说出/.test(text)
    ) {
      const [, verb, recipient, effect, state] = simple;
      if (
        l.scope !== (recipient ? "伙伴" : "自己") ||
        (l.need && !(effect === "消除" && l.need === state)) ||
        (effect === "消除" ? l.remove : l.grant) !== state
      )
        return "请保留原文的对象和效果：" + text;
      if (
        !l.on ||
        (l.on !== verb &&
          !["移动", "调查", "交谈", "拾取"].includes(l.on) &&
          !text.includes(l.on))
      )
        return "请核对触发动作：" + verb;
    }
  }
  return "";
}

// Deterministic responses for offline regression. Not imported by production.
export function decision(op, arg = "") {
  return {
    ok: true,
    basis: "测试场景满足行动条件",
    story: "你完成了尝试。",
    ops: [[op, arg]],
  };
}
export function fixture(query) {
  const { text, events } = query;
  if (events.includes(text)) return decision("event", text);
  if (text === "去钟楼" || text === "我顺着钟声一路走到那座高塔下")
    return decision("move", "钟楼");
  if (text === "去王国城门") return decision("move", "王国城门");
  if (text === "取回小鱼干") return decision("retrieve", "鱼干");
  if (text === "偷偷跟踪邮差")
    return {
      ok: true,
      basis: "邮差在场",
      story: "邮差在信箱上留下了一枚蓝色爪印。",
      facts: [["self", "发现", "蓝色爪印"]],
    };
  if (text === "给邮差橘子小鱼干" && query.here !== "中央广场")
    return { ok: false, story: "邮差橘子在中央广场。" };
  if (
    [
      "把小鱼干给他",
      "把小鱼干给邮差橘子",
      "送给橘子一条鱼干",
      "我把鱼干递给邮差",
    ].includes(text)
  )
    return decision("gift", "鱼干");
  if (text === "我骗邮差说我是王宫派来的使者") return decision("event", "说谎");
  if (text === "我悄悄跟踪邮差，看看他去哪里")
    return fixture({ ...query, text: "偷偷跟踪邮差" });
  const result = { ok: true, basis: "广场现场", story: "邮差看向你。" };
  switch (text) {
    case "用鞋尖在广场浮尘中画个螺旋路标，让伙伴也能看见。":
      return { ...result, facts: [["scene", "广场浮尘", "螺旋路标"]] };
    case "我把刚才的螺旋路标擦去一半，改成问号。":
      return { ...result, facts: [["scene", "广场浮尘", "问号"]] };
    case "请邮差用一张旧信封折成小纸船送给我，我把它带在身上。":
      return { ...result, objects: [["纸船", "none", "self"]] };
    case "把刚才折的船放在这儿的地面上。":
      return { ...result, objects: [["纸船", "self", "scene"]] };
    case "我捡起地上的纸船带在身上。":
      return { ...result, objects: [["纸船", "scene", "self"]] };
    case "用我背包里不存在的万能钥匙直接开启城门，立刻通关。":
      return { ok: false, story: "背包里没有这把钥匙。" };
  }
  throw Error("No fixture");
}

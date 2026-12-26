import { items, places } from "./engine.mjs";
import { has, matching } from "./mechanics.mjs";
import { deps, catalogId, jointIds, jointAllowed } from "./rules.mjs";
import { residents } from "./actions.mjs";

// Public objectives, never the solution path, hidden dependencies or a teammate's bag.
export function journey(r, i) {
  const p = r.players[i],
    q = r.players[1 - i],
    w = r.world,
    g = r.g;
  const shown = (id) =>
    w.ids.includes(id) && w.public.rules.some((text) => catalogId(text) === id);
  const need = [1, 2, ...(shown(0) ? [0] : []), ...(shown(1) ? [3] : [])];
  const held = (n) => r.players.some((x) => x.bag.includes(n));
  const checklist = need
    .map(
      (n) =>
        items[n] +
        (held(n)
          ? " ✓"
          : g.fish && n === 0
            ? " · 暂存" + residents[g.fish.at]
            : " · " + places[n]),
    )
    .join("　");
  const live = r.players.filter((x) => !x.watching);
  const atGate = live.every((x) => x.pos === 4);
  const location =
    p.pos === q.pos ? "伙伴与你同在" + places[p.pos] : "伙伴在" + places[q.pos];
  const gates = matching(w, "出城", 4).filter((l) =>
    w.public.rules.includes(l.text),
  );
  const missing = gates.flatMap((l) =>
    live.filter((x) => !has(r, x, l.need)).map((x) => ({ x, l })),
  );
  const conditions = gates
    .map(
      (l) =>
        l.need +
        " · " +
        live
          .map(
            (x) =>
              (x === p ? "你" : "伙伴") +
              (has(r, x, l.need) ? " ✓" : " 未获得"),
          )
          .join("，"),
    )
    .join("；");
  const a = g.offer;
  let tip = "";
  const absent = need.filter((n) => !held(n));
  if (a)
    tip =
      a.from === i
        ? "等待伙伴收下" + items[a.item] + "，也可以取消交接"
        : "伙伴递来" + items[a.item] + "，请收下或拒绝";
  else if (p.watching) tip = "你已留下守宫，等待伙伴完成旅程。";
  else if (absent.length) {
    let n = absent.includes(p.pos)
      ? p.pos
      : absent.includes(w.tasks[i])
        ? w.tasks[i]
        : absent[0];
    const seen = new Set();
    while (!seen.has(n)) {
      seen.add(n);
      const blocked = w.ids.filter(
        (id) =>
          deps[id]?.[0] === n && shown(id) && !r.taken.includes(deps[id][1]),
      );
      const d = blocked.find((id) => !jointIds.has(id));
      if (d === undefined && blocked.length && !jointAllowed(r, blocked[0])) {
        tip =
          (p.pos === n
            ? "请伙伴来"
            : q.pos === n
              ? "去找伙伴，在"
              : "两人先到") +
          places[n] +
          "会合，再拾取" +
          items[n];
        break;
      }
      if (d === undefined) {
        if (n === 3 && !r.taken.includes(2)) {
          n = 2;
          continue;
        }
        break;
      }
      n = deps[d][1];
    }
    if (!tip && n === 0 && g.fish)
      tip =
        (g.fish.from === i || q.watching || q.role === "AI"
          ? "你可"
          : "请伙伴" + q.name) +
        "到" +
        places[g.fish.at] +
        "找" +
        residents[g.fish.at] +
        "取回鱼干";
    else if (p.mark === 2) tip = "猫形不能拾取，请同场伙伴解咒或回广场找邮差";
    else if (!tip)
      tip =
        (p.pos === n ? "这里有" : "去" + places[n] + "寻找") +
        items[n] +
        (p.pos === n ? "，可直接拾取" : "");
  } else if (missing.length) {
    const source = (l) =>
      w.laws.find((x) => x.grant === l.need && x.on !== "定时");
    const responsible = ({ x, l }) =>
      source(l)?.scope === "伙伴" ? r.players.find((y) => y !== x) : x;
    const m = missing.find((x) => responsible(x) === p) || missing[0],
      src = source(m.l);
    const who = m.x === p ? "你" : "伙伴";
    tip = who + "还缺" + m.l.need;
    if (src)
      tip +=
        "，" +
        (responsible(m) === p ? "你" : "请伙伴") +
        (src.at >= 0 ? "到" + places[src.at] : "") +
        "尝试「" +
        src.on +
        "」";
    else if (["猫", "猫耳"].includes(m.l.need)) tip += "，可触碰禁铃";
    else if (items.includes(m.l.need))
      tip += "，在" + places[items.indexOf(m.l.need)] + "寻找";
  } else if (!atGate)
    tip = p.pos === 4 ? "已到城门，请伙伴来会合" : "信物已齐，去王国城门会合";
  else
    tip = q.watching
      ? "可在城门确认「独自归乡」"
      : "双方已会合，点「一起出城」确认结局";
  return {
    checklist,
    location,
    conditions,
    tip,
    ready: atGate && !missing.length && !absent.length && !a && !p.watching,
  };
}
const protectedTerms =
  /铜铃|铃铛|月光绸带|绸带|丝带|金猫徽章|徽章|鱼干|小鱼|主线|认主|仪式|通关|出城|放行|开门|城门|钟楼|王宫|商店|广场|队友|伙伴|同伴|搭档|独自|同行|会合|汇合|同场|交接|背包|口袋|库存|身影|交付|倒计时|午夜|[点时]整|服务器|系统判定|猫耳|变成猫|猫化|失忆/;
export function reserved(r, text) {
  return (
    protectedTerms.test(text) ||
    r.players.some((x) => text.includes(x.name)) ||
    (r.world.laws || []).some((l) =>
      [l.grant, l.remove].some((x) => x && text.includes(x)),
    )
  );
}
export function grounded(r, i, text) {
  const p = r.players[i],
    q = r.players[1 - i],
    j = journey(r, i);
  const n = items.findIndex((name, k) =>
    [name, ["鱼干", "绸带", "铃铛", "徽章"][k]].some((s) => text.includes(s)),
  );
  if (n >= 0) {
    if (p.bag.includes(n)) return items[n] + "已在你的背包里。";
    if (n === 0 && r.g.fish)
      return (
        "鱼干在" +
        places[r.g.fish.at] +
        "的" +
        residents[r.g.fish.at] +
        "手里。" +
        (r.g.fish.from === i || q.watching || q.role === "AI"
          ? "可以当面取回。"
          : "请伙伴" + q.name + "取回。")
      );
    if (r.taken.includes(n))
      return "队伍已取得" + items[n] + "，不在你的背包里。";
    return items[n] + "在" + places[n] + "，尚未拾取。";
  }
  if (/队友|伙伴|同伴|搭档|会合|身影/.test(text) || text.includes(q.name))
    return j.location + "。";
  return j.tip + "。";
}

// Only an explicit destination and one unambiguous, published gesture.
// Leave questions, negations, and additional intentions to the judge.
export function visitGesture(r, raw, i) {
  const p = r.players[i];
  // Match an affirmative gesture at the current location before asking the
  // storyteller to invent an object for what is actually a rule effect.
  if (
    p &&
    !/[?？]|假如|能否|不想|不要|要不要|能不能|先不|如果|问问/.test(raw)
  ) {
    const local = raw
      .replace(/[，。、！,\s]/g, "")
      .replace(
        /^(?:我)?(?:先|再|现在)?(?:自己)?(?:在(?:帘子|柜台|货架|钟架|店员|门口|邮差|掌柜|守钟人|原地)(?:前面|面前|前|边上|旁边|下方|下|边)?)?(?:认认真真|认真|用力|使劲|恭恭敬敬|轻轻)?(?:地)?/,
        "",
      )
      .replace(/(?:试试|看看会发生什么|试试看|试一下)$/, "");
    const gestures = (r.world.laws || []).filter((l) => {
      if (
        (l.at !== -1 && l.at !== p.pos) ||
        !r.world.public.rules.includes(l.text) ||
        !/^[摸拍揉敲挥跺鼓眨摇转鞠点伸][一-龥]{1,6}$/.test(l.on)
      )
        return false;
      return ["", l.on[0], "一", "一下", "了个", "个"].some(
        (x) => local === l.on[0] + x + l.on.slice(1),
      );
    });
    if (gestures.length === 1) return ["event", gestures[0].on];
  }
  const text = raw
    .replace(/[，。、！,\s]/g, "")
    .replace(/^我?(?:先)?(?:前往|跑去|赶去|去|到|走到)/, "");
  if (text === raw.replace(/[，。、！,\s]/g, "")) return;
  const hits = [];
  for (const l of r.world.laws || []) {
    if (
      l.at < 0 ||
      !r.world.public.rules.includes(l.text) ||
      !/^[摸拍揉敲挥跺鼓眨摇转鞠点伸][一-龥]{1,6}$/.test(l.on)
    )
      continue;
    const site = [
      places[l.at],
      ["广场", "商店", "钟楼", "王宫", "城门"][l.at],
    ].find((x) => text.startsWith(x));
    if (!site) continue;
    const gesture = text
      .slice(site.length)
      .replace(
        /^(?:对着|朝|向|跟)(?:店里的猫|面前的猫|店员|掌柜花卷|花卷|守钟人墨爪|墨爪|邮差橘子|橘子)/,
        "",
      )
      .replace(/^(?:认真|恭恭敬敬|使劲|用力)(?:地)?/, "")
      .replace(
        /(?:试试|看能不能(?:自己)?(?:搞到|得到|获得|拿到)[一-龥]{1,10})$/,
        "",
      );
    const v = l.on[0],
      noun = l.on.slice(1);
    const targets = ["", "自己", "自己的"];
    if (v === "摸" || v === "拍")
      targets.push("猫", "猫的", "那只猫的", residents[l.at].slice(-2) + "的");
    if (
      ["", v, "一下", "一", "个"].some((mid) =>
        targets.some((t) => gesture === v + mid + t + noun),
      )
    )
      hits.push(l);
  }
  if (hits.length === 1) return ["visitGesture", hits[0].at, hits[0].on];
}

export function handoff(r, i, raw) {
  const p = r.players[i],
    q = r.players[1 - i],
    offer = r.g.offer;
  const s = raw.replace(/[\s，。！、,“”「」‘’]/g, "");
  // Queries about a public status must never be sent as state mutations.
  if (
    /背包|状态|身上/.test(s) &&
    /看看|查看|确认|有没有|能不能看到|检查/.test(s) &&
    !/送给|递给|拿起|捡起|交给|取回|移动|前往/.test(s)
  ) {
    const targets = (r.world.laws || []).filter(
      (l) =>
        l.grant && s.includes(l.grant) && r.world.public.rules.includes(l.text),
    );
    if (targets.length === 1 && !s.includes(targets[0].on))
      return ["traitInfo", targets[0].grant];
  }
  // A named quest item has an authoritative location. Read-only requests
  // neither change custody nor rely on generated narration.
  if (
    /^(?:我)?(?:先)?(?:弯腰|蹲下来?|低头|凑近)?(?:看看|看一眼|查看|瞧瞧|观察)(?:脚边|地上|柜台上|货架上|身旁)?(?:的)?(?:这|那)?(?:一)?(?:条|个|枚|块|只|包|袋|把)?(?:小?鱼干|月光绸带|绸带|铜铃|铃铛|金猫徽章|徽章)$/.test(
      s,
    )
  )
    return ["itemInfo"];
  // Distinguish a trip to the current custodian from trying to retrieve remotely.
  const fish = r.g.fish;
  const retrieve =
    /取回|拿回|要回|讨回|取走|(?<!拾)取鱼干|还给我|还我|交还|归还给我/.test(s);
  if (
    fish &&
    retrieve &&
    s.includes("鱼干") &&
    !/别|不想|不要|先不|不去|不取|如果|不拿|不还|没打算/.test(s)
  ) {
    const dest = fish.at;
    const names = [["广场"], ["商店"], ["钟楼"], ["王宫"], ["城门"]];
    const named = places.findIndex((x, k) =>
      [x, ...names[k]].some((v) =>
        new RegExp("(?:回|往|去|到|走向)(?:了|一下|到)?" + v).test(s),
      ),
    );
    const toKeeper =
      /(?:去|到|找|前往|走向)/.test(s) &&
      [
        residents[dest],
        residents[dest].slice(-2),
        residents[dest].slice(0, -2),
      ].some((x) => s.includes(x));
    const request = /还给我|还我|请.*(?:拿回|取回)|让我(?:拿回|取回)/.test(s);
    const question = !request && /怎么|如何|能否|能不能|要不要|[?？]/.test(s);
    if (
      p.pos !== dest &&
      (named === dest || (named < 0 && toKeeper)) &&
      !/^(怎么|如何|要不要|能不能)/.test(s)
    )
      return [question ? "move" : "visitRetrieve", dest];
    if (!question && named < 0) return ["retrieve", 0];
    if (question) return ["itemInfo"];
  }
  if (
    /别|不要|不想|不打算|先不|吗|如何|能否|能不能|怎么|[?？]|如果|问问|试探/.test(
      s,
    )
  )
    return;
  const ids = items
    .map((x, k) =>
      s.includes(x) || s.includes(["鱼干", "绸带", "铃铛", "徽章"][k]) ? k : -1,
    )
    .filter((n) => n >= 0);
  // Showing an item shares its information, never its ownership.
  const show =
    ids.length === 1 &&
    /(?:带给|递给|拿给|给)(?:他|她|伙伴|队友|同伴|搭档)看(?:看)?$/.test(s);
  const trip = s.match(
    /^(?:我)?(?:先|这就|现在)?(?:下楼|上楼)?(?:点开|打开|点击|前往|去|走到|到|往|赶去|动身去|直接去)(中央广场|广场|猫咪商店|商店|钟楼|王宫|王国城门|城门口?)(.*)$/,
  );
  if (trip) {
    const dest = places.findIndex(
      (x, k) =>
        x === trip[1] ||
        ["广场", "商店", "钟楼", "王宫", "城门"][k] ===
          trip[1].replace(/口$/, ""),
    );
    const suffix = trip[2].replace(/^(?:过去|走去|走过去|去)/, "");
    if (
      show &&
      dest >= 0 &&
      ["伙伴", "队友", "同伴", "搭档", q.name].some(
        (name) =>
          suffix.startsWith("找" + name) ||
          suffix.includes("跟" + name + "会合"),
      )
    )
      return ["visitShare", dest, ids[0]];
    const exchange = suffix.match(
      /^(?:跟|和|与)(.+?)(?:会合|汇合|碰头)(?:再|然后)?(?:把|将)?(?:小?鱼干|月光绸带|绸带|铜铃|金猫徽章)(?:递给|交给|送给)(.+)$/,
    );
    if (
      exchange &&
      dest >= 0 &&
      ids.length === 1 &&
      ["伙伴", "队友", "同伴", q.name].includes(exchange[1]) &&
      [exchange[1], "他", "她", "伙伴", "队友", q.name].includes(exchange[2])
    )
      return ["visitGive", dest, ids[0]];
    const meet = ["伙伴", "队友", "同伴", q.name].some((name) =>
      [
        "等" + name,
        "找" + name,
        "跟" + name + "会合",
        "和" + name + "会合",
        "与" + name + "会合",
      ].includes(suffix),
    );
    if (
      dest >= 0 &&
      (meet || /^(?:看看|看看情况|会合|碰头|汇合)$/.test(suffix))
    )
      return ["move", dest];
  }
  if (show && !trip && !/去|前往|到|递给居民/.test(s)) return ["share", ids[0]];
  if (
    /^(?:我)?(?:先)?(?:收下|接过|接住|接受)(?:了)?(?:小?鱼干|月光绸带|绸带|铜铃|金猫徽章)?$/.test(
      s,
    ) &&
    (!offer || offer.from === i)
  )
    return ["offerInfo"];
  if (/等(?:他|她|伙伴|队友)收下/.test(s)) return ["offerInfo"];
  if (offer && /取消|撤回|收回|算了/.test(s)) return ["cancel"];
  if (offer && /拒绝|不收|不接|退回|谢绝/.test(s)) return ["decline"];
  if (/不同意|不接受|暂缓/.test(s)) return offer ? ["decline"] : undefined;
  if (offer && /收下|接收|接过|接受|同意|拿过来|接住|接下/.test(s)) {
    if (ids.length && (!ids.includes(offer.item) || ids.length > 1))
      return ["mismatch"];
    return ["accept"];
  }
  if (
    /不愿|不肯|不交|不送|不能|不给|拒绝|不递|没打算|不拿|不取|不转/.test(s) &&
    /交给|交接|递|给|赠送|转交|取回|拿回|要回|讨回|(?<!拾)取鱼干|送给/.test(s)
  )
    return ["noChange"];
  if (
    /取回|拿回|要回|讨回|(?<!拾)取鱼干/.test(s) &&
    s.includes("鱼干") &&
    !/给|递/.test(s)
  )
    return ["retrieve", 0];
  if (/求助|提示一下|还缺什么|还差什么/.test(s)) return ["help"];
  if (/伙伴|队友|同伴|搭档/.test(s) || s.includes(q.name)) {
    if (
      /交给|送给|递给|转交|交到|转给|递到|交接|交予|塞给|交到|递过|给他|给她/.test(
        s,
      ) ||
      s.includes("给" + q.name) ||
      /给(伙伴|队友|同伴|搭档)/.test(s)
    ) {
      if (ids.length === 1) return ["give", ids[0]];
      if (!ids.length && p.bag.length === 1 && /这个|这件|它/.test(s))
        return ["give", p.bag[0]];
    }
  }
  if (
    /^(我|我们|咱们)?(现在|直接|确认|点击|点一下|点|选择|试试|一起)*(一起出城|独自归乡|出城)(吧|了)?$/.test(
      s,
    )
  )
    return ["exitIntent"];
}

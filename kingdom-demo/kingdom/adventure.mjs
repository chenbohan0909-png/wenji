import { proveRules } from "./rule-proof.mjs";
import { journey, handoff, grounded, visitGesture } from "./journey.mjs";
import { context, commit, view, fork } from "./adjudicate.mjs";
import {
  secondBell,
  verbs,
  matching,
  has,
  trigger,
  requireLaw,
  timers,
} from "./mechanics.mjs";
import { act, room, places, items } from "./engine.mjs";
import { dispatch } from "./flow.mjs";
import { simulate } from "./world.mjs";
import { official } from "./model.mjs";
import {
  directAction,
  giftAndAsk,
  giftIntent,
  residents,
  clues,
} from "./actions.mjs";
import { rules, deps } from "./rules.mjs";
import { readFileSync } from "node:fs";
const presets = Object.fromEntries(
  ["新手", "普通"].map((m) => [
    m,
    JSON.parse(
      readFileSync(new URL("./verified/" + m + ".json", import.meta.url)),
    ).w,
  ]),
);
const check = (ok, msg = "当前无法这样做") => {
  if (!ok) throw Error(msg);
};
const active = (r) => r.phase === "探索";
const live = (p) => !p.watching;
function begin(r, w, now) {
  simulate(r.mode, w);
  r.world = structuredClone(w);
  r.start = now;
  r.end = now + (r.mode === "新手" ? 600000 : 1200000);
  r.phase = "探索";
  init(r, now);
}
function init(r, now) {
  r.g = {
    last: now,
    extended: 0,
    paused: 0,
    log: [],
    chat: [],
    seen: new Set(),
    truth: [],
    ratings: [],
    sequence: 0,
    progress: now,
  };
  for (const p of r.players)
    Object.assign(p, {
      last: now,
      hints: 0,
      mark: 0,
      visited: [],
      epoch: 0,
      role: "玩家",
      note: "",
      allow: r.mode === "新手",
    });
  broadcast(r, r.world.public.story, now);
  r.version++;
}
function broadcast(r, text, now) {
  const g = r.g;
  const seats = r.players.map(
    (p) => !!p.listen && p.role === "玩家" && !p.gone,
  );
  if (!active(r) || !text || !seats.some(Boolean)) return;
  g.cue = {
    id: (r.round || 1) + "-" + ++g.sequence,
    text,
    seats,
    until: now + 30000,
  };
  r.version++;
}
function record(r, msg) {
  r.g.log.push(msg);
  if (r.g.log.length > 20) r.g.log.shift();
}
function finish(r, name, now) {
  r.phase = name;
  r.endAt = now;
  r.version++;
  for (const p of r.players) delete p.wait;
  delete r.g.offer;
}
function restart(r, mode, now) {
  const { world, players, version, host, ai } = r;
  const round = (r.round || 1) + 1;
  for (const k of Object.keys(r)) delete r[k];
  Object.assign(r, room(ai), {
    round,
    version: version + 1,
    host,
    mode: mode.difficulty,
    phase: "提案",
    players: players.map(({ name, key, avatar, listen }) => ({
      listen,
      name,
      key,
      avatar,
      ready: true,
      pos: 0,
      bag: [],
      shared: [],
    })),
  });
  if (mode.vote === "retry") begin(r, world, now);
}
function hand(r, i, n, now) {
  const p = r.players[i],
    q = r.players[1 - i];
  check(
    !q.watching && p.pos === q.pos && p.bag.includes(n),
    "请携带物品并先会合",
  );
  act(r, p.key, { op: "give", arg: n }, now);
  if (n === r.world.tasks[1 - i]) q.found = true;
  p.note = "已交给伙伴：" + items[n];
  q.note = "已收到：" + items[n];
}
function bot(r, p, now) {
  if (p.next > now) return;
  if (r.taken.length === 4 && p.pos === 4) {
    for (const l of matching(r.world, "出城", 4)) {
      if (has(r, p, l.need)) continue;
      if (["猫耳", "猫"].includes(l.need)) {
        p.mark = l.need === "猫" ? 2 : 1;
        r.version++;
      } else {
        const source = r.world.laws.find(
          (x) => x.grant === l.need && verbs(r.world).includes(x.on),
        );
        if (source)
          try {
            act(r, p.key, { op: "event", arg: source.on }, now);
          } catch {}
      }
    }
    return;
  }
  if (p.mark === 2) {
    if (p.pos === 0) {
      p.mark = 0;
      p.recap.push("广场解咒");
    } else
      try {
        act(r, p.key, { op: "move", arg: 0 }, now);
      } catch {
        return;
      }
    p.next = now + 2100;
    r.version++;
    return;
  }
  p.next = now + 2100;
  const missing = r.world.proof.path.filter(
    (x) => x[1] === "take" && !r.taken.includes(x[2]),
  );
  const target = missing[0]?.[2] ?? 4;
  if (target === p.pos && target === 4) return;
  try {
    act(r, p.key, { op: target === p.pos ? "take" : "move", arg: target }, now);
    p.recap.push(
      p.bag.includes(target) ? "拾取" + items[target] : "前往" + places[target],
    );
  } catch {
    p.next = now + 3000;
  }
}
function tick(r, now) {
  if (!active(r)) return;
  const g = r.g,
    ps = r.players;
  // The deployed adapter persists heartbeats less often than the local server.
  const grace = r.presenceGraceMs ?? 5000;
  const absent = ps.filter(
    (p) => live(p) && p.role === "玩家" && now - p.last >= grace,
  );
  const since = absent.length
    ? Math.min(...absent.map((p) => p.last + grace))
    : now;
  const cut =
    g.cue ||
    g.offline ||
    ps.some((p) => p.wait) ||
    (g.offer && r.mode === "新手")
      ? g.last
      : Math.max(g.last, since);
  const extra = Math.max(0, now - cut);
  r.end += extra;
  g.paused += extra;
  g.last = now;
  if (g.cue && now >= g.cue.until) {
    delete g.cue;
    r.version++;
  }
  for (const p of absent)
    if (!p.gone) {
      p.gone = p.last + grace;
      delete p.wait;
      r.version++;
    }
  g.offline = absent.length > 0;
  if (now >= r.end) {
    finish(
      r,
      r.players.every((x) => x.pos === 4)
        ? "城门前的守夜人"
        : r.taken.length >= 2
          ? "留在王国的旅人"
          : "钟声响起，城门关闭",
      r.end,
    );
    return;
  }
  if (g.cue) return;
  timers(r, (now - r.start - g.paused) / 1000);
  if (g.offer && now - g.offer.at >= 60000) {
    for (const person of ps) person.note = "交接已超时，物品仍由原主保管。";
    delete g.offer;
    record(r, "守卫结束协商，物品仍由原主保管。");
    r.version++;
  }
  if (!g.offline) for (const p of ps) if (p.role === "AI") bot(r, p, now);
}
function interact(r, i, op, arg, now) {
  const p = r.players[i],
    q = r.players[1 - i],
    g = r.g,
    easy = r.mode === "新手";
  check(live(p), "观战中不能操作");
  if (
    op === "escape" &&
    g.fish &&
    (r.world.ids.includes(0) ||
      matching(r.world, "出城", 4).some((x) => x.need === "鱼干"))
  )
    throw Error("请先从" + residents[g.fish.at] + "那里取回鱼干。");
  if (
    g.offer &&
    ["give", "gift", "retrieve", "drop", "escape", "stay"].includes(op)
  )
    throw Error("请先处理交接");
  if (op === "gift") {
    check(Number.isInteger(arg) && items[arg], "请选择物品");
    check(
      p.bag.includes(arg),
      "你的背包里没有" +
        items[arg] +
        "。" +
        (r.taken.includes(arg) ? "" : "可去" + places[arg] + "拾取。"),
    );
    check(arg === 0, residents[p.pos] + "：这件信物你们出城还要用，请收好。");
    const npc = residents[p.pos];
    const event = verbs(r.world).find((x) => {
      try {
        return (
          giftIntent(x, p.pos)?.[0] === "gift" &&
          giftIntent(x, p.pos)[1] === arg
        );
      } catch {
        return false;
      }
    });
    if (event) requireLaw(r, p, event, p.pos);
    p.bag.splice(p.bag.indexOf(arg), 1);
    p.shared = p.shared.filter((x) => x !== arg);
    g.fish = { at: p.pos, from: i };
    p.note =
      npc +
      "收下了小鱼干。" +
      (p.pos === 0
        ? "橘子从邮包里翻出一封信：“去商店找月光绸带，它和钟楼的铃是一对。”"
        : "“谢谢你！需要时可以回来取回。”");
    p.clue = clues[p.pos === 0 ? 1 : p.pos];
    if (event) trigger(r, p, event, p.pos);
  } else if (op === "retrieve") {
    check(g.fish?.at === p.pos, "这里没有可以取回的鱼干。");
    check(
      g.fish.from === i || q.watching || q.role === "AI",
      "请让伙伴" + q.name + "来取回鱼干。",
    );
    p.bag.push(0);
    delete g.fish;
    p.note = residents[p.pos] + "把小鱼干交还给你了。";
  } else if (op === "event") {
    check(verbs(r.world).includes(arg), "当前世界没有这个动作");
    const transfer = giftIntent(arg, p.pos);
    if (transfer) return interact(r, i, transfer[0], transfer[1], now);
    act(r, p.key, { op, arg }, now);
    const effect = matching(r.world, arg, p.pos).find(
      (x) => x.scope === "伙伴",
    );
    p.note =
      "你尝试了「" +
      arg +
      "」" +
      (effect
        ? " · 伙伴" + (q.lastEffect || "已触发守则")
        : p.lastEffect
          ? " · " + p.lastEffect
          : "");
  } else if (op === "npc" || op === "inspect") {
    const event = op === "npc" ? "交谈" : "调查";
    requireLaw(r, p, event, p.pos);
    const repeat = p.visited.includes(p.pos);
    if (op === "inspect" && !repeat) p.visited.push(p.pos);
    p.note =
      op === "npc"
        ? residents[p.pos] + "：" + clues[p.pos]
        : repeat
          ? "石缝里只剩几根猫毛，没有新发现。"
          : clues[p.pos];
    p.clue = clues[p.pos];
    trigger(r, p, event, p.pos);
    if (p.forgot) p.clue = "";
    if (p.traits?.includes("说人话")) p.note += " 你听懂了猫群的低语。";
  } else if (op === "broadcast") {
    check(p.clue);
    g.chat.push(i + 1 + "号分享：" + p.clue);
  } else if (op === "help") {
    check(easy || p.hints < 3, "求助次数已用完");
    const guide = journey(r, i);
    p.note = "主持人：" + guide.location + "。" + guide.tip + "。";
    p.hints++;
  } else if (op === "risk") {
    check(p.mark < 2, "请先恢复人形");
    if (p.mark === 1 && matching(r.world, secondBell, p.pos).length) {
      requireLaw(r, p, secondBell, p.pos);
      trigger(r, p, secondBell, p.pos);
    } else p.mark++;
    p.note =
      p.mark === 1
        ? "碰了禁铃，长出了猫耳。"
        : "你变成了猫，无法拾取。请伙伴同场解咒，或找广场邮差。";
    record(
      r,
      i + 1 + "号触碰禁铃，" + (p.mark === 1 ? "长出猫耳" : "变成了猫"),
    );
  } else if (op === "rescue") {
    check(q.mark && p.pos === q.pos && !q.watching, "请与受咒伙伴会合");
    q.mark = 0;
    q.note = "伙伴替你解除了咒语。";
    p.note = "解咒成功";
  } else if (op === "heal") {
    check(p.mark && p.pos === 0, "请去广场找邮差解咒");
    p.mark = 0;
    p.note = "邮差用银线解开了诅咒。";
  } else if (op === "extend") {
    check(r.end - now <= 60000, "最后一分钟才能延时");
    check(easy || g.extended < 2, "本局延时次数已用完");
    check(p.mark < 2, "请先解除猫化");
    const minutes = easy ? 3 : 5;
    r.end += minutes * 60000;
    g.extended++;
    p.mark++;
    record(r, i + 1 + "号承担一层猫咒，延时" + minutes + "分钟");
  } else if (op === "give") {
    check(
      !q.watching && p.bag.includes(arg) && p.pos === q.pos,
      "请携带物品并先会合",
    );
    if ((arg === 0 && !r.world.ids.includes(0)) || q.role === "AI")
      hand(r, i, arg, now);
    else {
      g.offer = { from: i, item: arg, at: now };
      p.note = "已提出交接" + items[arg] + "，等待伙伴确认，可说「取消交接」。";
      q.note = "伙伴想交给你" + items[arg] + "，可说「收下」或「拒绝」。";
    }
  } else if (op === "cancel") {
    check(g.offer?.from === i, "没有你发起的交接");
    delete g.offer;
    p.note = "已取消交接。";
    q.note = "伙伴取消了交接。";
  } else if (op === "accept" || op === "decline") {
    const a = g.offer;
    check(a && a.from !== i, "没有待接收物品");
    if (op === "accept") hand(r, a.from, a.item, now);
    else {
      p.note = "已拒绝交接。";
      q.note = "伙伴拒绝了交接，物品仍在你的背包。";
    }
    delete g.offer;
  } else if (op === "drop") {
    check(p.bag.includes(arg) && p.pos === arg, "请回物品原址归还");
    check(
      arg !== 2 || !r.players.some((x) => x.pos === 3),
      "王宫仍有人，不能归还铜铃",
    );
    // Returning a unique item is safe only if its original prerequisites still hold.
    check(
      r.world.ids.every(
        (id) =>
          !deps[id] || deps[id][0] !== arg || r.taken.includes(deps[id][1]),
      ),
      "守卫阻止了归还",
    );
    p.bag.splice(p.bag.indexOf(arg), 1);
    p.shared = p.shared.filter((x) => x !== arg);
    r.taken.splice(r.taken.indexOf(arg), 1);
    if (arg === 2) r.events = [];
    p.note = items[arg] + "已归还原处。";
  } else if (op === "stay") {
    check(p.pos === 3 && arg === 1, "请在王宫确认留下");
    for (const n of p.bag) q.bag.push(n);
    p.bag = [];
    p.shared = [];
    p.watching = true;
    p.note = "你成为王宫守护者，余下旅程交给伙伴。";
    record(r, i + 1 + "号留在王宫，守卫将背包转交伙伴。");
    if (q.watching || q.role === "AI") finish(r, "王国守护者", now);
  } else if (op === "escape" && q.watching) {
    check(
      p.pos === 4 &&
        [
          1,
          2,
          ...r.world.ids.filter((x) => x < 2).map((x) => (x ? 3 : 0)),
        ].every((n) => p.bag.includes(n)),
      "需到城门带齐信物",
    );
    requireLaw(r, p, "出城", 4);
    finish(r, "一人归乡，一人守城", now);
  } else {
    check(["move", "take", "share", "escape"].includes(op), "无法执行此动作");
    if (op === "take") check(p.mark < 2, "猫化时无法拾取，请先解咒");
    if (op === "move" && g.offer) throw Error("协商期间暂不能移动");
    act(r, p.key, { op, arg }, now);
    if (op === "take") {
      g.progress = now;
      for (const id of r.world.ids)
        if (deps[id]?.[0] === arg && !g.truth.includes(id)) g.truth.push(id);
    }
    if (op === "escape") {
      for (const id of r.world.ids) if (id < 2) g.truth.push(id);
      finish(r, "双人通关", now);
    }
    p.note =
      op === "move"
        ? "抵达" + places[arg]
        : op === "take"
          ? "获得" + items[arg]
          : op === "share"
            ? "物品信息已分享"
            : "城门打开了。";
  }
  r.version++;
}
function think(r, i, text, ask, now) {
  const p = r.players[i];
  check(!p.wait, "上一项行动还在推演，可直接改选标准动作。");
  // Do not let the model invent an action for noise or a bare placeholder.
  const normalized = text
    .normalize("NFKC")
    .replace(/[\s\p{P}\p{S}\p{Cf}]/gu, "");
  if (
    !verbs(r.world).includes(text) &&
    (!/\p{L}/u.test(normalized) ||
      /^(?:[0-9]+[a-z]{1,4}|[a-z]{1,4}[0-9]+|(.)\1{2,}|那个|嗯|呃|随便|不知道|呃那个)$/iu.test(
        normalized,
      ))
  ) {
    p.basis = "";
    p.note =
      "未执行 · 没听清你的打算。可以写想做什么、对谁做，或从更多行动里选择。";
    r.version++;
    return;
  }
  let direct;
  // A complete rule command has one known effect. Do not let a model
  // append a pickup, movement or any other unsolicited operation.
  if (verbs(r.world).includes(text)) {
    direct = ["event", text];
  } else {
    try {
      direct =
        giftAndAsk(text, p.pos) ||
        handoff(r, i, text) ||
        visitGesture(r, text, i) ||
        giftIntent(text, p.pos) ||
        directAction(text);
    } catch (e) {
      p.note = "未执行 · " + e.message;
      p.basis = "";
      r.version++;
      return;
    }
  }
  if (direct) {
    try {
      const [verb, arg] = direct;
      check(verb !== "mismatch", "待接收的物品和你说的不一致。");
      if (verb === "traitInfo") {
        p.note =
          arg +
          "是个人状态，" +
          (has(r, p, arg) ? "你已获得。" : "你还没有获得。") +
          "可在任务面板查看，不能当作物品交接。";
        r.version++;
      } else if (verb === "giftAsk") {
        interact(r, i, "gift", arg, now);
        p.note += " · " + residents[p.pos] + "：" + p.clue;
      } else if (verb === "offerInfo") {
        p.note = r.g.offer
          ? journey(r, i).tip
          : p.note?.startsWith("已交给伙伴") || p.note?.startsWith("已收到：")
            ? p.note
            : "目前没有待接收的物品，请等伙伴先递出。";
        r.version++;
      } else if (verb === "itemInfo") {
        p.note = grounded(r, i, text);
        r.version++;
      } else if (
        ["visitRetrieve", "visitGesture", "visitGive", "visitShare"].includes(
          verb,
        )
      ) {
        const run = (room) => {
          interact(room, i, "move", arg, now);
          if (verb === "visitShare") interact(room, i, "share", direct[2], now);
          else if (verb === "visitGesture")
            interact(room, i, "event", direct[2], now);
          else if (verb === "visitGive")
            interact(room, i, "give", direct[2], now);
          else interact(room, i, "retrieve", 0, now);
        };
        run(fork(r));
        run(r);
        p.note = "抵达" + places[arg] + " · " + p.note;
      } else if (verb === "noChange") {
        p.note = "没有交接或取回物品。";
        r.version++;
      } else if (verb === "exitIntent") {
        check(p.pos === 4, "请先抵达王国城门。");
        interact(fork(r), i, "escape", 0, now);
        p.note = "条件已满足，请点击城门的出城按钮确认结局。";
        r.version++;
      } else interact(r, i, verb, arg, now);
      p.basis = "按明确的单步行动检查当前位置和队伍条件。";
    } catch (error) {
      p.note = "未执行 · " + error.message;
      p.basis = "";
      r.version++;
    }
    return;
  }
  const query = structuredClone(context(r, i, text, now));
  // Ask the same rule engine on a copy. Never send the other bag or hidden rules.
  const allowed = (op, arg) => {
    try {
      interact(fork(r), i, op, arg, now);
      return true;
    } catch {
      return false;
    }
  };
  query.serverChecks = {
    objective: journey(r, i),
    partnerName: r.players[1 - i].name,
    canCollectHere: Boolean(query.available && allowed("take", p.pos)),
    palaceOpen: allowed("move", 3),
    teamHasExitPair: [1, 2].every((n) =>
      r.players.some((x) => x.bag.includes(n)),
    ),
  };
  const ticket = { at: now, epoch: p.epoch };
  p.wait = ticket;
  p.basis = "";
  r.version++;
  ticket.task = (async () => {
    let feedback;
    for (let n = 0; n < 2; n++) {
      let answer;
      try {
        answer = await ask(
          "judge",
          feedback ? { ...query, validationError: feedback } : query,
          () =>
            p.wait === ticket &&
            r.players[i] === p &&
            active(r) &&
            ticket.epoch === p.epoch &&
            !r.g.offline &&
            p.role === "玩家" &&
            live(p),
        );
      } catch (error) {
        if (p.wait !== ticket) return;
        if (error.stopRetry) {
          p.note = error.budget
            ? error.message
            : "推演暂不可用，本次未执行，请改选标准动作。";
          break;
        }
      }
      if (p.wait !== ticket || r.players[i] !== p || !active(r)) return;
      const t = Math.max(Date.now(), r.g.last);
      tick(r, t);
      if (p.wait !== ticket || !active(r)) return;
      if (
        r.g.offline ||
        p.role !== "玩家" ||
        ticket.epoch !== p.epoch ||
        !live(p)
      ) {
        p.note = "控制权或连接变化，行动已取消。";
        break;
      }
      if (!answer) {
        if (!n) continue;
        p.note = "推演暂不可用，可以重试或改选标准动作。";
        break;
      }
      try {
        commit(r, i, query, answer, t, interact);
        break;
      } catch (e) {
        if (!n && e.message.startsWith("行动结果不完整")) {
          feedback = "上次字段或编号不合法，仅按声明格式重新判定。";
          continue;
        }
        p.note = "未执行 · " + e.message;
        break;
      }
    }
    if (p.wait === ticket) {
      delete p.wait;
      r.version++;
    }
  })();
}
function snapshot(r, i, now) {
  const p = r.players[i],
    q = r.players[1 - i],
    g = r.g;
  const s = act(r, p.key, { op: "sync" }, now);
  const elapsed = (r.endAt || now) - r.start;
  const ended = !active(r);
  const event = [...s.events, ...g.log].join("|");
  if (event !== g.publicEvent && !g.cue) {
    g.publicEvent = event;
    if (event)
      broadcast(
        r,
        g.log.at(-1) !== g.lastLog ? g.log.at(-1) : s.events.at(-1),
        now,
      );
    g.lastLog = g.log.at(-1);
  }
  return {
    ...s,
    round: r.round || 1,
    adventure: true,
    guide: journey(r, i),
    rated: !!g.ratings[i],
    cue: g.cue
      ? { id: g.cue.id, text: g.cue.text, pending: g.cue.seats[i] }
      : null,
    ...view(r, i),
    basis: p.basis,
    customEvents: verbs(r.world),
    traits: [...(p.traits || []), ...(p.forgot ? ["失忆"] : [])],
    memories: p.memories || [],
    effect: p.lastEffect,
    ended,
    epoch: p.epoch,
    watch: p.watching,
    partnerWatch: q.watching,
    allow: p.allow,
    statuses: r.players.map((x) =>
      [
        x.role,
        x.gone
          ? "断线"
          : x.watching
            ? "观战"
            : ["人形", "猫耳", "猫化"][x.mark],
      ].join(" · "),
    ),
    mark: p.mark,
    otherMark: q.mark,
    npc: residents[p.pos],
    fishAt:
      g.fish && (g.fish.from === i || q.watching || q.role === "AI")
        ? g.fish.at
        : null,
    clue: p.clue,
    note: p.note,
    log: g.log.slice(-3),
    chat: g.chat.slice(-6),
    hints: r.mode === "新手" ? "不限" : 3 - p.hints,
    stuck: r.mode === "新手" && now - g.progress >= 90000,
    wait: p.wait ? now - p.wait.at + 1 : 0,
    extended: g.extended,
    offer: g.offer ? { ...g.offer, age: now - g.offer.at } : null,
    offline: q.gone
      ? Math.max(0, Math.ceil((q.gone + 60000 - now) / 1000))
      : null,
    vote: p.vote,
    otherVote: q.vote,
    ending: ended
      ? {
          title: p.watching
            ? "王宫守护者"
            : p.found
              ? "月夜寻宝家"
              : p.mark
                ? "猫耳旅人"
                : "午夜旅人",
          story: p.watching
            ? "王宫为你点亮了长明灯。"
            : r.phase === "双人通关"
              ? "铜铃与绸带相碰，你和伙伴穿过了城门。"
              : r.phase.includes("归乡")
                ? "你带着伙伴的祝福踏上归途。"
                : "午夜钟声落下，你的足迹留在了猫咪王国。",
          real: Math.floor(elapsed / 1000),
          effective: Math.floor((elapsed - g.paused) / 1000),
          truth: [
            ...(g.triggered || []).map((x) => "已触发：" + x),
            ...g.truth.map((x) => "已验证：" + rules[x]),
            ...r.players.flatMap((x, j) =>
              x.found
                ? [j + 1 + "号完成任务：取得" + items[r.world.tasks[j]]]
                : [],
            ),
          ],
        }
      : null,
  };
}
export function play(r, key, a, now = Date.now(), ask = official) {
  const { op, arg } = a;
  const i = r.players.findIndex((x) => x.key === key);
  const p = r.players[i],
    q = r.players[1 - i];
  if (op === "listen") {
    check(p && typeof arg === "boolean");
    p.listen = arg;
    if (!arg && r.g?.cue) r.g.cue.seats[i] = false;
    return play(r, key, { op: "sync" }, now, ask);
  }
  if (!r.world) {
    if (r.round > 1 && !["sync", "join"].includes(op))
      check(a.round === r.round, "上一局的指令已失效");
    if (r.ai && r.phase === "准备" && op === "quick") {
      check(p && i === 0, "仅房主可设置");
      r.quick = !r.quick;
      r.players.forEach((x) => (x.ready = false));
      r.version++;
    } else {
      const s = dispatch(r, key, a, ask, replayWorld);
      if (r.quick && r.phase === "提案") begin(r, presets[r.mode], now);
      if (!r.world)
        return { ...s, quick: r.quick, round: r.round || 1, creative: r.ai };
      return play(r, key, { op: "sync" }, Math.max(now, r.start), ask);
    }
    if (!r.world)
      return {
        ...act(r, key, { op: "sync" }, now),
        quick: r.quick,
        creative: true,
      };
  }
  check(p, "请重新入房");
  if (!r.g) init(r, r.start);
  now = Math.max(now, r.g.last);
  tick(r, now);
  const g = r.g,
    sync = op === "sync" || op === "join";
  if (sync) {
    if (p.role === "AI") {
      p.role = "玩家";
      p.epoch++;
      p.note =
        "已交还控制权。代管记录：" +
        (p.recap.join("、") || "原地等候") +
        "。背包：" +
        (p.bag.map((x) => items[x]).join("、") || "空");
      r.version++;
    }
    if (p.gone) {
      delete p.gone;
      r.version++;
    }
    p.last = now;
    g.offline = r.players.some((x) => x.gone && live(x));
  }
  if (g.cue && !g.cue.seats.some(Boolean)) {
    delete g.cue;
    r.version++;
  }
  if (sync) return snapshot(r, i, now);
  check(
    a.round === (r.round || 1) &&
      a.epoch === p.epoch &&
      p.role === "玩家" &&
      !p.gone,
    "控制权已变更，请同步",
  );
  check(
    typeof a.uid === "string" && a.uid.length > 0 && a.uid.length <= 80,
    "缺少行动编号",
  );
  // Active players can be tapping continuously while the client skips polling.
  p.last = now;
  const id = i + "-" + a.uid;
  if (g.seen.has(id)) return snapshot(r, i, now);
  if (op === "heard") {
    if (g.cue?.id === arg) {
      g.cue.seats[i] = false;
      if (!g.cue.seats.some(Boolean)) delete g.cue;
      r.version++;
    }
    return snapshot(r, i, now);
  }
  check(!g.cue || op === "chat", "共同旁白中，等待双方听完或跳过");
  if (!active(r) && op === "rate") {
    check(
      !g.ratings[i] &&
        Number.isInteger(arg?.score) &&
        arg.score >= 0 &&
        arg.score <= 5 &&
        typeof arg.text === "string" &&
        arg.text.length <= 300,
      "反馈无效或已提交",
    );
    g.ratings[i] = true;
    r.version++;
  } else if (!active(r)) {
    check(op === "retry" || op === "recreate", "本局已结束");
    p.vote = op;
    r.version++;
    if (q.vote === op) {
      restart(r, { difficulty: r.mode, vote: op }, now);
      if (!r.g) return { ...dispatch(r, key, { op: "sync" }), round: r.round };
    }
  } else if (op === "takeover" || op === "loss") {
    check(
      q.gone && now - q.gone >= 60000 && (live(p) || op === "loss"),
      "尚未达到接管时限",
    );
    if (op === "loss") finish(r, "失散在月夜", now);
    else {
      q.role = "AI";
      q.epoch++;
      q.recap = [];
      delete q.gone;
      delete q.wait;
      delete g.offer;
      g.offline = false;
      record(r, "守卫接管了离线伙伴，寻找信物后会前往城门。");
      r.version++;
    }
  } else if (op === "chat") {
    check(
      typeof arg === "string" && arg.trim() && arg.length <= 100,
      "请输入 1～100 字",
    );
    check(!p.watching || q.allow, "伙伴未接受观战提醒");
    g.chat.push(i + 1 + "号：" + arg.trim());
    r.version++;
  } else if (op === "allow") {
    check(!p.watching && q.watching);
    p.allow = !p.allow;
    r.version++;
  } else {
    check(!g.offline, "伙伴断线，已暂停");
    check(live(p), "观战中不能操作");
    if (op === "free") {
      check(
        typeof arg === "string" && arg.trim() && arg.length <= 400,
        "请描述行动，最多 400 字",
      );
      think(r, i, arg.trim(), ask, now);
    } else {
      interact(r, i, op, arg, now);
      p.basis = "";
      delete p.wait;
    }
  }
  g.seen.add(id);
  if (g.chat.length > 40) g.chat.shift();
  return snapshot(r, i, now);
}

// Validate the planner's proposed steps with the full multiplayer inventory and ending logic.
export function replayWorld(mode, world, path) {
  const test = room(true);
  test.mode = mode;
  for (const key of ["a", "b"])
    act(test, key, { op: "join", arg: { name: key, avatar: 0 } }, 0);
  begin(test, world, 0);
  return proveRules(test, path, tick, interact);
}

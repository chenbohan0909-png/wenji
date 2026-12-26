import { verbs, requireLaw, trigger } from "./mechanics.mjs";
import { deps, rules, jointAllowed, itemPlaces } from "./rules.mjs";
import cast from "../engine/roles.js";
export const hosts = cast.map((x) => x[0]);
export const places = [...itemPlaces, "王国城门"];
export const items = ["鱼干", "月光绸带", "铜铃", "金猫徽章"];
export function room(ai = false) {
  return {
    phase: "准备",
    ai,
    players: [],
    host: 0,
    mode: "新手",
    taken: [],
    events: [],
    version: 0,
  };
}
function check(ok, msg = "操作不可用") {
  if (!ok) throw Error(msg);
}
export function act(r, key, { op, arg }, now = Date.now()) {
  let p = r.players.find((x) => x.key === key);
  if (r.phase === "探索" && now >= r.end) {
    r.phase = "钟声响起，城门关闭";
    r.version++;
  }
  if (op === "join" && !p) {
    check(r.players.length < 2, "房间已满");
    check(
      typeof arg?.name === "string" &&
        arg.name.trim() &&
        arg.name.length <= 12 &&
        [0, 1, 2, 3].includes(arg.avatar),
      "请填写昵称并选择形象",
    );
    p = {
      key,
      name: arg.name.trim(),
      avatar: arg.avatar,
      pos: 0,
      ready: false,
      bag: [],
      shared: [],
    };
    r.players.push(p);
  }
  check(p, "请重新入房");
  const i = r.players.indexOf(p),
    q = r.players[1 - i];
  if (!["join", "sync"].includes(op)) {
    if (r.phase === "准备") {
      if (op === "ready") p.ready = !p.ready;
      else {
        check(i === 0, "仅房主可设置");
        if (op === "mode" && ["普通", "新手"].includes(arg)) r.mode = arg;
        else if (op === "host" && Number.isInteger(arg) && hosts[arg])
          r.host = arg;
        else throw Error("设置无效");
        r.players.forEach((x) => (x.ready = false));
      }
      if (q?.ready && p.ready) {
        if (r.ai) r.phase = "提案";
        else {
          r.phase = "探索";
          r.start = now;
          r.end = now + (r.mode === "新手" ? 600000 : 1200000);
        }
      }
    } else {
      check(r.phase === "探索", "本局已结束");
      const together = p.pos === q.pos;
      if (op === "event") {
        check(verbs(r.world).includes(arg), "当前世界没有这个动作");
        requireLaw(r, p, arg, p.pos);
        trigger(r, p, arg, p.pos);
      } else if (op === "move") {
        check(Number.isInteger(arg) && places[arg]);
        check(arg !== 3 || r.taken.includes(2), "先在钟楼找到铜铃");
        requireLaw(r, p, "移动", arg);
        p.pos = arg;
        trigger(r, p, "移动", arg);
      } else if (op === "take") {
        check(arg === p.pos && items[arg], "此处没有物品");
        check(!r.taken.includes(arg), "已被取走");
        check(r.mode === "新手" || p.bag.length < 6, "背包已满");
        for (const id of r.world?.ids || []) {
          const d = deps[id];
          if (d && d[0] === arg)
            check(r.taken.includes(d[1]) || jointAllowed(r, id), rules[id]);
        }
        check(p.mark !== 2, "猫化时无法拾取");
        requireLaw(r, p, "拾取", arg);
        if (arg === (r.world?.tasks[i] ?? (i ? 2 : 1))) p.found = true;
        r.taken.push(arg);
        p.bag.push(arg);
        trigger(r, p, "拾取", arg);
        if (arg === 2) r.events.push("钟声传来，王宫开放。");
      } else if (op === "share" || op === "give") {
        check(p.bag.includes(arg), "背包里没有此物");
        if (op === "share") {
          if (!p.shared.includes(arg)) p.shared.push(arg);
        } else {
          check(together, "请先会合");
          check(r.mode === "新手" || q.bag.length < 6, "对方背包已满");
          p.bag.splice(p.bag.indexOf(arg), 1);
          p.shared = p.shared.filter((x) => x !== arg);
          q.bag.push(arg);
        }
      } else if (op === "escape") {
        check(together && p.pos === 4, "请两人在王国城门会合");
        check(
          [1, 2].every((id) => p.bag.includes(id) || q.bag.includes(id)),
          "还缺月光绸带或铜铃",
        );
        for (const id of r.world?.ids || [])
          if (id < 2) check(r.taken.includes(id === 0 ? 0 : 3), rules[id]);
        requireLaw(r, p, "出城", 4);
        r.phase = "双人通关";
        r.endAt = now;
      } else throw Error("未知操作");
    }
  }
  if (op !== "sync") r.version++;
  return {
    phase: r.phase,
    version: r.version,
    host: r.host,
    hosts,
    mode: r.mode,
    places,
    items,
    events: r.events,
    me: i,
    bag: p.bag,
    world: r.world?.public,
    mission: r.world
      ? "亲手拾取" + items[r.world.tasks[i]]
      : i
        ? "亲手拾取钟楼的铜铃"
        : "亲手拾取商店的月光绸带",
    done: p.found || false,
    available: !!items[p.pos] && !r.taken.includes(p.pos),
    players: r.players.map(({ name, avatar, pos, ready, shared }) => ({
      name,
      avatar,
      pos,
      ready,
      shared,
    })),
    seconds: Math.max(0, Math.ceil(((r.end || 0) - (r.endAt || now)) / 1000)),
  };
}

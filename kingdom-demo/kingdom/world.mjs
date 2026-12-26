import {
  matching,
  has,
  timers,
  verbs,
  requireLaw,
  trigger,
} from "./mechanics.mjs";
import { giftIntent } from "./actions.mjs";
import { act, room, places, items } from "./engine.mjs";
import { RuleIssue } from "./rule-check.mjs";
import {
  catalog,
  rules,
  catalogId,
  deps,
  jointPickup,
  jointIds,
  jointAllowed,
} from "./rules.mjs";
import { randomInt } from "node:crypto";
const valid = (id) => Number.isInteger(id) && !!rules[id];
function ensure(ok, msg) {
  if (!ok) throw Error(msg);
}
export function simulate(mode, w, trace) {
  const r = room();
  for (const key of ["A", "B"])
    act(r, key, { op: "join", arg: { name: key, avatar: 0 } }, 0);
  r.mode = mode;
  r.world = w;
  for (const key of ["A", "B"]) act(r, key, { op: "ready" }, 0);
  const path = [];
  function step(i, op, arg, depth = 0) {
    if (depth > 10 || path.length > 160) throw Error("条件循环或时间不足");
    const p = r.players[i];
    const event = { move: "移动", take: "拾取", escape: "出城", event: arg }[
      op
    ];
    for (const l of matching(w, event, op === "event" ? p.pos : arg)) {
      for (const j of op === "escape" ? [0, 1] : [i]) {
        const actor = r.players[j];
        if (has(r, actor, l.need) || jointAllowed(r, l.pickupId)) continue;
        if (l.need === "猫" || l.need === "猫耳") {
          if (op === "take" && l.need === "猫") throw Error("猫化无法拾取");
          // Prefer an unconditional player-defined transformation at the gate.
          // This gives the semantic reviewer a direct witness on the exit path.
          const transform =
            op === "escape" &&
            w.laws.find((x) => {
              if (
                x.grant !== l.need ||
                x.need ||
                x.remove ||
                x.at !== -1 ||
                x.scope !== "自己" ||
                !verbs(w).includes(x.on) ||
                matching(w, x.on, actor.pos).length !== 1 ||
                w.laws.some((y) => y.undo === x.on)
              )
                return false;
              try {
                return !giftIntent(x.on, actor.pos);
              } catch {
                return false;
              }
            });
          if (transform) step(j, "event", transform.on, depth + 1);
          while (!has(r, actor, l.need)) step(j, "risk", 0, depth + 1);
        } else {
          const source = w.laws.find(
            (x) => x.grant === l.need && verbs(w).includes(x.on),
          );
          if (!source) throw Error("缺少前提");
          const giver = source.scope === "伙伴" ? 1 - j : j;
          // A gift cannot be triggered at the gate from another player's inventory.
          const place = [0, 1, 2, 3, 4].find((pos) => {
            try {
              return (
                (source.at < 0 || source.at === pos) &&
                giftIntent(source.on, pos)?.[0] === "gift"
              );
            } catch {
              return false;
            }
          });
          if (place !== undefined) {
            ensure(giftIntent(source.on, place)[1] === 0, "该信物不能赠给居民");
            const owner = r.players.findIndex((x) => x.bag.includes(0));
            ensure(owner >= 0, "先取得鱼干");
            const back = r.players[owner].pos;
            if (r.players[giver].pos !== place)
              step(giver, "move", place, depth + 1);
            if (owner !== giver) {
              if (back !== place) step(owner, "move", place, depth + 1);
              step(owner, "give", 0, depth + 1);
              if (w.ids.includes(0)) path.push([giver, "accept", 0]);
              if (back !== place) step(owner, "move", back, depth + 1);
            }
          } else if (source.at >= 0 && r.players[giver].pos !== source.at)
            step(giver, "move", source.at, depth + 1);
          step(giver, "event", source.on, depth + 1);
          // The planner keeps the fish in hand; the live replay must explicitly reclaim it.
          if (place !== undefined) path.push([giver, "retrieve", 0]);
          if (op === "escape" && r.players[giver].pos !== 4)
            step(giver, "move", 4, depth + 1);
        }
      }
    }
    timers(r, (path.length + 1) * 5);
    const statuses = (x) => [
      ...(x.traits || []),
      ...(x.mark === 2 ? ["猫"] : x.mark === 1 ? ["猫耳"] : []),
    ];
    const before = trace && r.players.map(statuses);
    const inventory =
      trace &&
      op === "take" &&
      w.laws?.some((l) => l.on === "拾取" || items.includes(l.need))
        ? r.taken.map((n) => items[n])
        : null;
    if (op === "risk") p.mark = (p.mark || 0) + 1;
    else act(r, i ? "B" : "A", { op, arg }, (path.length + 1) * 5000);
    path.push([i, op, arg]);
    if (trace) {
      if (inventory)
        trace.push({
          步骤: path.length,
          拾取前队伍物品: inventory,
          全队在此会合: r.players.every((x) => x.pos === arg),
          地点: places[arg],
          拾取者: i,
          队伍新取得: items[arg],
        });
      if (op === "risk")
        trace.push(
          "第" +
            path.length +
            "步 玩家" +
            i +
            "触碰禁铃，变为" +
            (p.mark === 2 ? "猫" : "猫耳形态"),
        );
      const changes = r.players.flatMap((x, j) => {
        const after = statuses(x),
          who = (i === j ? "本人" : "伙伴") + "玩家" + j;
        return [
          ...after
            .filter((t) => !before[j].includes(t))
            .map((t) => who + "新增" + t),
          ...before[j]
            .filter((t) => !after.includes(t))
            .map((t) => who + "失去" + t),
        ];
      });
      if (op !== "risk" && (op === "event" || changes.length))
        trace.push(
          "第" +
            path.length +
            "步 玩家" +
            i +
            "在" +
            places[p.pos] +
            "执行" +
            (op === "event" ? arg : op) +
            "，" +
            changes.join("，"),
        );
      if (op === "escape")
        trace.push({
          result: r.phase,
          队伍已取得: r.taken.map((k) => items[k]),
          exitChecks: matching(w, "出城", 4).map((l) => ({
            need: l.need,
            passedByPlayer: r.players.map((x) => has(r, x, l.need)),
          })),
          players: r.players.map((x, j) => ({
            player: j,
            location: places[x.pos],
            个人收集任务完成: x.found === true,
            形态: ["人形", "猫耳", "猫"][x.mark || 0],
            附加状态: [...(x.traits || []), ...(x.forgot ? ["失忆"] : [])],
          })),
        });
    }
  }
  // All dependencies are monotonic team inventory checks. Try every remaining source until no progress.
  while (r.taken.length < 4) {
    const before = r.taken.length;
    for (let item = 0; item < 4; item++) {
      if (r.taken.includes(item)) continue;
      const i = w.tasks.includes(item) ? w.tasks.indexOf(item) : item % 2;
      try {
        step(i, "move", item);
        if (
          w.ids.some(
            (id) =>
              jointIds.has(id) &&
              deps[id][0] === item &&
              !r.taken.includes(deps[id][1]),
          ) &&
          r.players[1 - i].pos !== item
        )
          step(1 - i, "move", item);
        step(i, "take", item);
      } catch {}
    }
    ensure(r.taken.length > before, "取物死锁，已取得 " + r.taken.join(","));
  }
  step(0, "move", 4);
  step(1, "move", 4);
  step(0, "escape", 4);
  ensure(
    r.phase === "双人通关" && r.players.every((p) => p.found),
    "双人任务失败",
  );
  return { path, seconds: path.length * 5, limit: r.end / 1000 };
}
export function compile(mode, required, kind, draft) {
  ensure(
    mode === "新手"
      ? kind === "true"
      : mode === "普通" && ["false", "hidden"].includes(kind),
    "难度不匹配",
  );
  const { ids, title, story, tasks } = draft;
  ensure(
    Array.isArray(ids) &&
      ids.every(valid) &&
      ids.every(
        (id) =>
          (!jointIds.has(id) || required.includes(id)) &&
          !ids.includes(jointPickup.get(id)),
      ) &&
      new Set(ids).size === ids.length &&
      ids.length === count(kind) &&
      required.every((id) => ids.includes(id)),
    "规则数量或提案不符",
  );
  ensure(
    [title, story].every(
      (x) => typeof x === "string" && x.trim() && x.length <= 160,
    ) &&
      Array.isArray(tasks) &&
      tasks.length === 2 &&
      new Set(tasks).size === 2 &&
      tasks.every((x) => Number.isInteger(x) && x >= 0 && x <= 3),
    "任务或叙事无效",
  );
  const visible = ids.map((id) => rules[id]);
  if (kind === "hidden") {
    const optional = ids.filter((x) => !required.includes(x));
    ensure(optional.length >= 2, "不能隐藏提案");
    for (const id of optional.slice(-2))
      visible.splice(visible.indexOf(rules[id]), 1);
  }
  if (kind === "false")
    visible.splice(randomInt(8), 0, "一人到达城门即可独自出城");
  const w = { ids, tasks, public: { title, story, rules: visible } };
  w.proof = simulate(mode, w);
  return w;
}
const count = (kind) => (kind === "hidden" ? 10 : kind === "false" ? 7 : 6);
// At most six proposals. Minimize the number of changed lines across
// the entire dependency graph, including the palace's built-in bell lock.
// For ties prefer retaining earlier lines. Never substitute a different item.
export function resolvePickups(mode, ids) {
  const bits = (n) => n.toString(2).split("1").length - 1;
  const masks = Array.from({ length: 1 << ids.length }, (_, i) => i).sort(
    (a, b) => bits(a) - bits(b) || b - a,
  );
  for (const mask of masks) {
    const candidate = ids.map((id, i) =>
      mask & (1 << i) ? jointPickup.get(id) : id,
    );
    if (
      candidate.includes(undefined) ||
      candidate.some((id) => candidate.includes(jointPickup.get(id)))
    )
      continue;
    try {
      simulate(mode, { ids: candidate.filter(valid), tasks: [1, 2] });
      return candidate;
    } catch {
      // No path with this set of exceptions. The original is never discarded.
    }
  }
  throw new RuleIssue(
    "这些拾取条件互相依赖，无法在保留原物品的前提下解开。请选一件允许先拿的物品，重新提案。",
  );
}
export async function audit(mode, proposals) {
  const ids = proposals.map(catalogId);
  if (!ids.every(valid))
    throw new RuleIssue("请按原文提交原创规则，不能用其他预设替换。");
  return resolvePickups(mode, ids);
}
export async function build(
  mode,
  accepted,
  ask,
  progress = () => {},
  kind = mode === "新手" ? "true" : randomInt(2) ? "false" : "hidden",
) {
  const required = [...new Set(accepted)];
  const available = { ...catalog, rules: { ...catalog.rules } };
  for (const id of required)
    if (jointIds.has(id)) {
      available.rules[id] = rules[id];
      for (const [original, alt] of jointPickup)
        if (alt === id) delete available.rules[original];
    }
  // Give the designer a solvable completion rather than making it guess
  // a dependency graph from scratch. The result still passes compile + review.
  const suggestedIds = [...required];
  for (const id of new Set([
    13,
    14,
    15,
    16,
    0,
    1,
    ...Object.keys(available.rules).map(Number),
  ])) {
    if (suggestedIds.length === count(kind)) break;
    if (suggestedIds.includes(id)) continue;
    try {
      simulate(mode, { ids: [...suggestedIds, id], tasks: [1, 2] });
      suggestedIds.push(id);
    } catch {
      /* skip cyclic additions */
    }
  }
  let failure = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      progress(attempt ? "修复并重验" : "生成世界");
      const draft = await ask("build", {
        ...available,
        mode,
        required,
        count: count(kind),
        suggestedIds,
        previousFailure: failure,
      });
      progress("双人模拟");
      const w = compile(mode, required, kind, draft);
      progress("独立复核");
      const result = await ask("review", {
        ...available,
        mode,
        required,
        kind,
        world: w,
        step: "[席位0或1,操作,地点或物品编号]，4为城门，每步预估5秒。服务器已经逐步执行成功。按队伍判断物品依赖，双人会合拾取是单人前置条件的例外，同地时任意一人可取，escape是两人共同出城，任一人发起即可。普通模式的假规则或隐藏规则以kind为准。",
      });
      ensure(
        result?.ok === true,
        "语义未通过：" +
          String(result?.reason || "请重新检查因果").slice(0, 120),
      );
      w.proof = simulate(mode, w);
      return w;
    } catch (e) {
      if (e.stopRetry) throw e;
      failure = e.message;
    }
  }
  throw Error("生成或复核失败");
}

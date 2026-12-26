import { has, observeLaws, secondBell } from "./mechanics.mjs";
import { RuleIssue, checkEffects } from "./rule-check.mjs";

// Branch only from states reached by actual multiplayer transitions. The main
// winning trace stays separate: optional actions need not be compulsory.
export function proveRules(start, path, tick, interact) {
  const laws = start.world.laws || [];
  checkEffects(laws, start.mode);
  const evidence = Array(laws.length).fill(null),
    undos = new Set();
  const branch = (r) => {
    const { world, ...mutable } = r;
    return { ...structuredClone(mutable), world };
  };
  function holds(r, p, state) {
    return /^(失忆|失去记忆|遗忘)$/.test(state)
      ? !has(r, p, "记忆")
      : has(r, p, state);
  }
  function observe(r, step) {
    const hits = [];
    // An explicitly written action may also be the undo of another rule.
    // Both run in one transaction, so compare against the same initial state.
    const before = r.players.map(({ mark, forgot, traits }) => ({
      mark,
      forgot,
      traits: traits?.slice(),
    }));
    observeLaws(
      r,
      (l, p, actors, reverse) => {
        const index = laws.indexOf(l);
        if (index < 0 || !actors.length) return;
        const grant = reverse ? "" : l.grant,
          remove = reverse ? l.grant : l.remove;
        // A no-op cannot be a witness. Check the final state, including later
        // effects on the very same action, rather than trusting the UI message.
        if (
          !actors.every((x) => {
            const previous = before[r.players.indexOf(x)];
            return (
              (!grant || !holds(r, previous, grant)) &&
              (!remove || holds(r, previous, remove))
            );
          })
        )
          return;
        hits.push({ index, p, actors, grant, remove, reverse });
      },
      step,
    );
    for (const { index, p, actors, grant, remove, reverse } of hits) {
      if (
        !actors.every(
          (x) =>
            (!grant || holds(r, x, grant)) && (!remove || !holds(r, x, remove)),
        )
      )
        continue;
      if (reverse) undos.add(index);
      else
        evidence[index] ??= {
          seat: r.players.indexOf(p),
          targets: actors.map((x) => r.players.indexOf(x)),
          second: r.g.last / 1000,
        };
    }
  }
  const timers = laws.filter((l) => l.on === "定时");
  function advance(r, time) {
    while (r.g.last < time) {
      const t = Math.min(
        time,
        ...timers.map(
          (l) =>
            (Math.floor(r.g.last / (1000 * l.period)) + 1) * 1000 * l.period,
        ),
      );
      for (const p of r.players) p.last = t;
      observe(r, () => tick(r, t));
      if (r.phase !== "探索")
        throw new RuleIssue("规则触发或通关超时，请缩短定时周期。");
    }
  }
  function perform(r, [i, op, arg], ms) {
    advance(r, r.g.last + ms);
    if (op !== "wait") observe(r, () => interact(r, i, op, arg, r.g.last));
  }
  const checkpoints = [branch(start)];
  for (const action of path) {
    // All catalogue pickup dependencies and exit checks run on the main
    // route. Exercise the remaining co-located handoff rule on a copy.
    if (action[1] === "escape" && start.world.ids.includes(15)) {
      const copy = branch(start);
      const from = copy.players.findIndex((p) => p.bag.includes(1));
      if (from < 0) throw new RuleIssue("交接模拟缺少月光绸带。");
      perform(copy, [from, "give", 1], 1000);
      perform(copy, [1 - from, "accept"], 1000);
      if (
        !copy.players[1 - from].bag.includes(1) ||
        copy.players[from].bag.includes(1)
      )
        throw new RuleIssue("同场交接未能生效。");
    }
    perform(start, action, 5000);
    if (laws.length && start.phase === "探索") checkpoints.push(branch(start));
  }
  if (start.phase !== "双人通关")
    throw new RuleIssue("实际双人路径无法出城，请检查规则。");
  // Include producers of all necessary states, even when another player must
  // perform the action. Enumerate only actions relevant to this particular law.
  function candidates(goal) {
    const relevant = new Set([goal]),
      needs = new Set();
    for (const l of relevant) {
      for (const k of [l.need, l.remove]) if (k) needs.add(k);
      for (const src of laws)
        if (needs.has(src.grant) || src.on === l.on) relevant.add(src);
    }
    return function* steps(r) {
      for (const l of relevant)
        for (let i = 0; i < 2; i++) {
          const p = r.players[i];
          if (l.at >= 0 && p.pos !== l.at) {
            yield [i, "move", l.at];
            continue;
          }
          if (l.on === "定时") {
            const ms = l.period * 1000;
            if (r.g.last + ms - (r.g.last % ms) < r.end)
              yield [i, "wait", ms - (r.g.last % ms)];
          } else if (l.on === "移动") {
            for (let pos = 0; pos < 5; pos++)
              if (pos !== p.pos && (l.at < 0 || l.at === pos))
                yield [i, "move", pos];
          } else if (l.on === "拾取") yield [i, "take", p.pos];
          else if (l.on === "交谈") yield [i, "npc"];
          else if (l.on === "调查") yield [i, "inspect"];
          else if (l.on === secondBell) yield [i, "risk"];
          else if (l.on !== "出城") yield [i, "event", l.on];
          if (l.undo && has(r, p, l.grant)) yield [i, "event", l.undo];
        }
      if (needs.has("猫") || needs.has("猫耳"))
        for (let i = 0; i < 2; i++)
          if (r.players[i].mark < 2) yield [i, "risk"];
    };
  }
  function key(r) {
    return JSON.stringify([
      r.players.map((p) => [p.pos, p.bag, p.mark, !!p.forgot, p.traits]),
      r.taken,
      r.g.fish,
      r.pulses,
    ]);
  }
  let budget = 2400;
  for (const [index, goal] of laws.entries()) {
    const done = () => evidence[index] && (!goal.undo || undos.has(index));
    if (done()) continue;
    const steps = candidates(goal),
      visited = new Set();
    const queue = [];
    function add(r) {
      const k = key(r);
      if (!visited.has(k)) {
        visited.add(k);
        queue.push(r);
      }
    }
    checkpoints.forEach(add);
    search: for (const r of queue) {
      const tried = new Set();
      for (const action of steps(r)) {
        const id = JSON.stringify(action);
        if (tried.has(id)) continue;
        tried.add(id);
        if (--budget < 0) break search;
        const next = branch(r);
        try {
          perform(next, action, action[1] === "wait" ? action[2] : 1000);
        } catch {
          continue;
        }
        if (done()) break search;
        add(next);
      }
    }
    if (!done()) {
      const why =
        budget < 0
          ? "在模拟步数内未找到触发路径"
          : evidence[index]
            ? "无法执行解除动作「" + goal.undo + "」"
            : "未能实际触发「" + goal.on + "」并验证效果";
      throw new RuleIssue(
        "第" +
          (index + 1) +
          "条「" +
          goal.text +
          "」" +
          why +
          "。请检查前置条件、地点或状态来源。",
      );
    }
  }
  return evidence;
}

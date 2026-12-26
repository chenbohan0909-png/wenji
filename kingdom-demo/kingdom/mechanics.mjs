import { names, catalogId, deps, jointAllowed } from "./rules.mjs";
// Simulation observers never enter a room snapshot or a live request.
const observers = new WeakMap();
export function observeLaws(room, observer, step) {
  observers.set(room, observer);
  try {
    step();
  } finally {
    observers.delete(room);
  }
}
export const secondBell = "第二次触碰禁铃";
const builtins = ["移动", "拾取", "调查", "交谈", "出城", "定时", secondBell];
const isText = (s, n) =>
  typeof s === "string" && s.length <= n && !/[<>\x00-\x1f]/.test(s);
export function validate(data, lines) {
  const bad = () => {
    throw Error("规则结构不完整，请明确动作、条件或结果");
  };
  if (
    !Array.isArray(data?.laws) ||
    data.laws.length !== lines.length ||
    !isText(data.title, 40) ||
    !isText(data.story, 180)
  )
    bad();
  return data.laws.map((raw, i) => {
    const pickupId = catalogId(lines[i]);
    if (deps[pickupId]) {
      const [at, need] = deps[pickupId];
      return {
        text: lines[i],
        on: "拾取",
        at,
        need: names[need],
        grant: "",
        remove: "",
        scope: "自己",
        undo: "",
        period: 0,
        pickupId,
      };
    }
    // This is the game's built-in two-stage action, never an extra button
    // which grants full cat form on the first click.
    if (/^(?:连续)?触碰禁铃(?:两次|2次)(?:就)?会变成猫[。！]?$/.test(lines[i]))
      return {
        text: lines[i],
        on: secondBell,
        at: -1,
        need: "猫耳",
        grant: "猫",
        remove: "",
        scope: "自己",
        undo: "",
        period: 0,
      };
    const {
      text,
      on,
      at = -1,
      need = "",
      grant = "",
      remove = "",
      scope = "自己",
      undo = "",
      period = 0,
    } = raw;
    if (
      !isText(text, 100) ||
      !text.trim() ||
      ![on, need, grant, remove, undo].every((x) => isText(x, 30)) ||
      !on.trim() ||
      on === secondBell ||
      !Number.isInteger(at) ||
      at < -1 ||
      at > 4 ||
      !["自己", "双方", "伙伴"].includes(scope) ||
      (!grant && !need && !remove) ||
      [grant, remove].some((x) => names.includes(x)) ||
      (undo && (!grant || undo === on || builtins.includes(undo)))
    )
      bad();
    if (on === "出城" && (!need || grant || remove || (at > -1 && at !== 4)))
      bad();
    if (
      on === "定时" &&
      (!Number.isInteger(period) ||
        period < 1 ||
        period > 1200 ||
        !(grant || remove))
    )
      bad();
    if (!builtins.includes(on) && !(grant || remove)) bad();
    return { text, on, at, need, grant, remove, scope, undo, period };
  });
}
export function verbs(w) {
  return [
    ...new Set(
      (w?.laws || [])
        .flatMap((l) => [l.on, l.undo])
        .filter((x) => x && !builtins.includes(x)),
    ),
  ];
}
export function has(r, p, x) {
  if (!x) return true;
  if (x === "猫") return p.mark === 2;
  if (x === "猫耳") return p.mark >= 1;
  if (names.includes(x)) return r.taken.includes(names.indexOf(x));
  if (x === "记忆") return !p.forgot;
  return !!p.traits?.includes(x);
}
function change(p, x, gain) {
  if (!x) return;
  if (x === "猫耳" || x === "猫") {
    if (gain) p.mark = Math.max(p.mark || 0, x === "猫" ? 2 : 1);
    else if (x === "猫" || p.mark === 1) p.mark = 0;
  } else if (x === "记忆" || /^(失忆|失去记忆|遗忘)$/.test(x)) {
    p.forgot = x === "记忆" ? !gain : gain;
    if (p.forgot) {
      p.clue = "";
      p.visited = [];
      p.memories = [];
      p.facts = [];
    }
  } else {
    const t = new Set(p.traits || []);
    if (gain) t.add(x);
    else t.delete(x);
    p.traits = [...t];
  }
}
export function matching(w, event, at) {
  return (w?.laws || []).filter(
    (l) => l.on === event && (l.at === -1 || l.at === at),
  );
}
export function requireLaw(r, p, event, at) {
  for (const l of matching(r.world, event, at)) {
    for (const actor of event === "出城"
      ? r.players.filter((x) => !x.watching)
      : [p]) {
      if (!has(r, actor, l.need) && !jointAllowed(r, l.pickupId))
        throw Error(
          l.text +
            " · " +
            (event === "出城" ? "每位离开者都需要" : "需要") +
            l.need,
        );
    }
    if (!l.grant && !l.remove)
      observers.get(r)?.(
        l,
        p,
        event === "出城" ? r.players.filter((x) => !x.watching) : [p],
        false,
      );
  }
}
function effect(r, p, l, reverse = false) {
  const targets = reverse
    ? [p]
    : l.scope === "双方"
      ? r.players
      : l.scope === "伙伴"
        ? r.players.filter((x) => x !== p)
        : [p];
  observers.get(r)?.(l, p, targets, reverse);
  for (const actor of targets) {
    if (actor.watching) continue;
    if (reverse) change(actor, l.grant, false);
    else {
      change(actor, l.remove, false);
      change(actor, l.grant, true);
    }
    actor.lastEffect = reverse
      ? "解除：" + l.grant
      : [l.remove ? "失去" + l.remove : "", l.grant ? "获得" + l.grant : ""]
          .filter(Boolean)
          .join("，");
  }
  if (r.g) {
    r.g.triggered ??= [];
    if (!r.g.triggered.includes(l.text)) r.g.triggered.push(l.text);
  }
}
export function trigger(r, p, event, at) {
  const laws = matching(r.world, event, at);
  const undo = (r.world?.laws || []).filter(
    (l) => l.undo === event && has(r, p, l.grant),
  );
  if (!builtins.includes(event) && !laws.length && !undo.length)
    throw Error("此处没有可触发或解除的对应状态");
  for (const l of laws) effect(r, p, l);
  for (const l of undo) effect(r, p, l, true);
}
export function timers(r, seconds) {
  for (const [i, l] of (r.world?.laws || []).entries()) {
    if (l.on !== "定时") continue;
    const n = Math.floor(seconds / l.period);
    if (!n || r.pulses?.[i] >= n) continue;
    r.pulses ??= {};
    r.pulses[i] = n;
    for (const p of r.players) {
      if ((l.at === -1 || l.at === p.pos) && has(r, p, l.need)) {
        effect(r, p, l);
        if (l.scope === "双方") break;
      }
    }
    if (r.g) {
      r.g.log.push("钟声 · " + l.text);
      r.g.log = r.g.log.slice(-20);
    }
    r.version++;
  }
}

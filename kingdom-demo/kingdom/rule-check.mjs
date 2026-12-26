import { names } from "./rules.mjs";
// Only messages from this class may be displayed to both players.
export class RuleIssue extends Error {}
function conflict(a, b, why) {
  const which =
    a === b ? "第" + (a + 1) + "条" : "第" + (a + 1) + "、" + (b + 1) + "条";
  throw new RuleIssue(which + "规则冲突。" + why);
}
const clean = (x) => x.normalize("NFKC").replace(/[\s。！!，,、“”「」]/gu, "");
// Catch explicit contradictions even if a model rephrases or drops a constraint.
// Restrict this pass to unconditional statements. Compiled effects are checked below.
export function checkProposals(lines) {
  const texts = lines.map(clean);
  const find = (re) => texts.findIndex((x) => re.test(x));
  const cat = find(
    /^(?:只有|必须|需要)(?:变成|变为|成为|是)?猫(?:咪)?(?:的人)?(?:才能|才可以|才可)(?:出城|离开王国)$/,
  );
  const noCat = find(
    /^(?:变成|成为|是)?猫(?:咪)?(?:的人|形态|玩家)?(?:绝对|永远|一律)?(?:禁止|不能|不许|不得|无法)(?:出城|离开王国)$/,
  );
  if (cat >= 0 && noCat >= 0)
    conflict(cat, noCat, "出城既要求猫形态，又禁止猫形态。请统一出城条件。");
  const solo = find(
    /^(?:所有|每个|两名|两个)?(?:玩家|人)?(?:必须|只能|只可)(?:独自|单独|独自一人|一个人)(?:出城|离开王国)/,
  );
  const team = find(
    /^(?:两个玩家|两名玩家|两人|双方|玩家|双人)(?:必须|只能|需要)(?:同时)?(?:结伴|一起|共同|同时|双人)(?:出城|离开王国)/,
  );
  if (solo >= 0 && team >= 0)
    conflict(
      solo,
      team,
      "不能既要求单独离开又要求一起离开。请保留双人会合条件。",
    );
  // Generic paired entrance requirements, including user-invented attributes.
  const required = new Map(),
    forbidden = new Map();
  for (const [i, text] of texts.entries()) {
    const positive = text.match(
      /^只有(?:持有|拥有|获得|戴上|处于|有)?([一-龥]{1,14}?)(?:的玩家|的人|者)?才能(?:出城|离开王国)$/,
    );
    const negative = text.match(
      /^(?:持有|拥有|获得|戴上|处于|有)?([一-龥]{1,14}?)(?:的玩家|的人|者)?(?:绝对|一律)?(?:不得|不能|不许|无法)(?:出城|离开王国)$/,
    );
    if (positive) required.set(positive[1], i);
    if (negative) forbidden.set(negative[1], i);
  }
  for (const [state, i] of required)
    if (forbidden.has(state))
      conflict(
        i,
        forbidden.get(state),
        "出城同时要求和禁止「" + state + "」。请统一出城条件。",
      );
  const seen = new Map();
  for (const [i, text] of texts.entries()) {
    const m = text.match(
      /^(?:每个玩家|所有玩家|玩家)?([^会]{1,24}?)(?:都|就)?会(?:立即|立刻|马上)?(获得|得到|失去|消除|变成|变回)([^会]{1,16})$/,
    );
    if (
      !m ||
      /如果|只有|除非|第一次|第二次|有时|否则|的时候|当|或者/.test(text)
    )
      continue;
    let [, verb, op, state] = m;
    if (op.startsWith("变")) {
      if (!/^(猫|猫咪|人类|人形)$/.test(state)) continue;
      op = state.startsWith("猫") ? "获得" : "失去";
      state = "猫";
    }
    const key = JSON.stringify([verb, state]),
      gain = /获得|得到/.test(op),
      prior = seen.get(key);
    if (prior && prior.gain !== gain)
      conflict(
        prior.i,
        i,
        "「" +
          verb +
          "」会同时获得和失去「" +
          state +
          "」。请给相反效果设置不同动作或地点。",
      );
    seen.set(key, { i, gain });
  }
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const norm = (s) => clean(s).replace(/^(我|自己|玩家)(?:要|想)?/, "");
export function checkEffects(laws, mode) {
  checkProposals(laws.map((l) => l.text));
  const effects = [];
  for (const [i, l] of laws.entries()) {
    function add(state, gain, undo = false) {
      if (!state) return;
      if (/^(失忆|失去记忆|遗忘)$/.test(state)) {
        state = "记忆";
        gain = !gain;
      }
      const action = undo ? l.undo : l.on;
      effects.push({
        i,
        action: norm(action),
        at: undo ? -1 : l.at,
        mask: undo ? 1 : { 自己: 1, 伙伴: 2, 双方: 3 }[l.scope],
        period: l.period,
        state: clean(state),
        gain,
      });
    }
    add(l.grant, true);
    add(l.remove, false);
    if (l.undo) add(l.grant, false, true);
  }
  for (const [n, b] of effects.entries())
    for (const a of effects.slice(0, n)) {
      if (a.action !== b.action || a.gain === b.gain) continue;
      if (a.at >= 0 && b.at >= 0 && a.at !== b.at) continue;
      if (a.action === "定时") {
        if (
          (a.period * b.period) / gcd(a.period, b.period) >=
          (mode === "新手" ? 600 : 1200)
        )
          continue;
      } else if (!(a.mask & b.mask)) continue;
      if (
        a.state !== b.state &&
        ![a.state, b.state].every((x) => x === "猫" || x === "猫耳")
      )
        continue;
      conflict(
        a.i,
        b.i,
        "「" +
          b.action +
          "」对同一玩家的状态有相反效果。请分开触发动作或地点。",
      );
    }
  // A closed set of prerequisites cannot bootstrap itself, even off the main path.
  const available = new Set([...names, "记忆", "猫", "猫耳", ""]);
  for (let pass = 0; pass < laws.length; pass++)
    for (const l of laws) if (available.has(l.need)) available.add(l.grant);
  const blocked = laws.find((l) => !available.has(l.need));
  if (blocked)
    throw new RuleIssue(
      "「" +
        blocked.text +
        "」无法触发。前置状态「" +
        blocked.need +
        "」没有可达来源或被循环依赖，请给出一个不需要该状态的起点。",
    );
}

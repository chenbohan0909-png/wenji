import { checkProposals, RuleIssue } from "./rule-check.mjs";
import { design, verify, wording } from "./creative.mjs";
import { act } from "./engine.mjs";
import { audit, build, simulate, resolvePickups } from "./world.mjs";
import {
  rules,
  catalogId,
  jointIds,
  jointPickup,
  deps,
  names,
} from "./rules.mjs";
import { official } from "./model.mjs";
import { readFileSync } from "node:fs";
const samples = ["新手", "普通"].map((mode) =>
  JSON.parse(
    readFileSync(new URL("./verified/" + mode + ".json", import.meta.url)),
  ),
);
const approved = ["新手", "普通"].map((mode, i) =>
  JSON.parse(
    readFileSync(new URL("./creative-" + i + ".json", import.meta.url)),
  ),
);
function backup(r) {
  if (
    !r.world &&
    r.original &&
    !r.draft &&
    (r.phase === "未通过校验" || Date.now() - r.since >= 30000)
  ) {
    const w = approved[r.mode === "新手" ? 0 : 1];
    if (
      JSON.stringify(w.laws.map((x) => x.text)) === JSON.stringify(r.original)
    )
      return w;
  }
  if (
    !r.accepted ||
    r.world ||
    r.phase === "确认改写" ||
    (r.phase !== "未通过校验" && Date.now() - r.since < 30000)
  )
    return;
  return samples.find(
    (x) =>
      x.mode === r.mode &&
      r.accepted.every(
        (id) => x.w.public.rules.includes(rules[id]) && x.w.ids.includes(id),
      ),
  )?.w;
}
function phase(r, name) {
  r.phase = name;
  r.version++;
}
function requireState(ok) {
  if (!ok) throw Error("当前操作不可用");
}
function fail(r, e) {
  if (e instanceof RuleIssue) r.ruleIssue = e.message;
  phase(r, "未通过校验");
}
const validators = new WeakMap();
function publish(r, w) {
  // Preserve the actual accepted wording, including common pickup synonyms.
  if (r.accepted && !w.laws && r.players.every((p) => p.suggest)) {
    const labels = r.players.flatMap((p) => p.suggest);
    w.public.rules = w.public.rules.map((text) => {
      const index = r.accepted.indexOf(rules.indexOf(text));
      return index < 0 ? text : labels[index];
    });
  }
  const proof = simulate(r.mode, w);
  const coverage = validators.get(r)?.(r.mode, w, proof.path);
  if (w.laws?.length && coverage) w.coverage = coverage;
  if (w.laws?.length && w.coverage?.length !== w.laws.length)
    throw new RuleIssue("未能逐条验证原创规则，世界尚未开启。");
  r.world = w;
  r.start = Date.now();
  r.end = r.start + (r.mode === "新手" ? 600000 : 1200000);
  phase(r, "探索");
}
function generate(r, ask) {
  phase(r, "生成世界");
  const active = () => !r.world;
  r.pending = build(
    r.mode,
    r.accepted,
    (...args) => {
      requireState(active());
      return ask(...args);
    },
    (s) => {
      if (active()) phase(r, s);
    },
  )
    .then((w) => {
      if (active()) publish(r, w);
    })
    .catch(() => {
      if (active()) fail(r);
    });
}
async function custom(r, ask, lines) {
  r.original = r.players.flatMap((p) => p.lines);
  let feedback = "",
    issue;
  for (let n = 0; n < 2; n++) {
    try {
      phase(r, n ? "修复并重验" : "理解原创规则");
      const w = await design(r.mode, lines, ask, feedback);
      if (r.world) return;
      {
        let offset = 0;
        for (const p of r.players) {
          p.suggest = p.lines.map(() => w.laws[offset++].text);
          p.confirmed = p.lines.every((x, i) => x === p.suggest[i]);
        }
        if (!r.players.every((p) => p.confirmed)) {
          r.draft = w;
          phase(r, "确认改写");
          return;
        }
      }
      if (w.laws.some((l, i) => l.text !== lines[i]))
        throw Error("不能替换确认过的规则");
      phase(r, "双人模拟与复核");
      await verify(r.mode, w, ask);
      if (!r.world) publish(r, w);
      return;
    } catch (e) {
      if (r.world) return;
      if (e instanceof RuleIssue) issue = e;
      if (e.stopRetry) break;
      feedback = e.message;
    }
  }
  fail(r, issue);
}
function review(r, ask) {
  r.since = Date.now();
  phase(r, "审核提案");
  const proposals = r.players.flatMap((p) => p.lines);
  try {
    checkProposals(proposals);
  } catch (e) {
    if (!(e instanceof RuleIssue)) throw e;
    fail(r, e);
    return;
  }
  const originals = proposals.map(catalogId);
  // For mixed proposals, resolve only known pickup edges. Leave all
  // remaining player text intact for the custom compiler.
  if (originals.includes(-1)) {
    try {
      const resolved = resolvePickups(r.mode, originals);
      const lines = proposals.map((line, i) =>
        resolved[i] === originals[i] ? line : rules[resolved[i]],
      );
      r.pending = custom(r, ask, lines);
    } catch (e) {
      fail(r, e);
    }
    return;
  }
  r.pending = audit(r.mode, proposals, ask)
    .then((ids) => {
      r.accepted = ids;
      let offset = 0;
      for (const p of r.players) {
        p.suggest = p.lines.map((line) => {
          const id = ids[offset++];
          return id === catalogId(line) ? line : rules[id];
        });
        p.confirmed = p.lines.every((line, i) => line === p.suggest[i]);
      }
      if (r.players.every((p) => p.confirmed)) generate(r, ask);
      else phase(r, "确认改写");
    })
    .catch((e) => fail(r, e));
}
function changes(r) {
  if (r.phase !== "确认改写") return;
  return r.players.flatMap((author, seat) =>
    author.lines.flatMap((from, i) => {
      const to = author.suggest[i];
      if (from === to) return [];
      const id = catalogId(to);
      let reason = "只调整表述，原文和建议请逐条核对。";
      if (jointIds.has(id)) {
        const [target, need] = deps[id];
        reason =
          names[target] +
          "和" +
          names[need] +
          "的拾取条件形成循环。保留单人条件，增加双人会合的例外。";
      }
      return [{ seat, from, to, reason }];
    }),
  );
}
export function dispatch(r, key, action, ask = official, validatePath) {
  if (validatePath) validators.set(r, validatePath);
  const { op, arg } = action;
  const p = r.players.find((x) => x.key === key);
  if (!r.ai || r.world || r.phase === "准备") return act(r, key, action);
  requireState(p);
  // In-flight rooms from an older deployment may still carry a preset
  // unrelated to the original. Do not display or accept those suggestions.
  if (
    r.phase === "确认改写" &&
    r.players.some((author) =>
      author.lines.some((from, i) => {
        const to = author.suggest[i];
        return (
          wording(from) !== wording(to) &&
          jointPickup.get(catalogId(from)) !== catalogId(to)
        );
      }),
    )
  ) {
    for (const author of r.players) {
      delete author.suggest;
      delete author.confirmed;
    }
    delete r.draft;
    delete r.accepted;
    fail(
      r,
      new RuleIssue("旧版建议可能改变提案原意，已保留双方原文。请重新提案。"),
    );
    return dispatch(r, key, { op: "sync" }, ask, validatePath);
  }
  if (op === "submit") {
    requireState(r.phase === "提案" && !p.lines);
    if (
      !Array.isArray(arg) ||
      !arg.length ||
      arg.length > 3 ||
      !arg.every((x) => typeof x === "string" && x.trim() && x.length <= 80)
    )
      throw Error("请填写 1～3 条规则，每条最多 80 字");
    p.lines = arg.map((x) => x.trim());
    r.version++;
    if (r.players.every((x) => x.lines)) review(r, ask);
  } else if (op === "confirm") {
    requireState(
      r.phase === "确认改写" &&
        !p.confirmed &&
        JSON.stringify(arg) === JSON.stringify(p.suggest),
    );
    p.confirmed = true;
    r.version++;
    if (r.players.every((x) => x.confirmed)) {
      if (r.draft) {
        phase(r, "双人模拟与复核");
        r.pending = verify(r.mode, r.draft, ask)
          .then((w) => publish(r, w))
          .catch((e) => fail(r, e));
      } else generate(r, ask);
    }
  } else if (op === "presetVote") {
    requireState(r.phase === "未通过校验" && !backup(r) && !p.presetVote);
    p.presetVote = true;
    r.version++;
    if (r.players.every((x) => x.presetVote)) {
      const sample = samples.find((x) => x.mode === r.mode);
      publish(r, structuredClone(sample.w));
      return act(r, key, { op: "sync" });
    }
  } else if (op === "backup") {
    const w = backup(r);
    requireState(w && !p.agree);
    p.agree = true;
    r.version++;
    if (r.players.every((x) => x.agree)) {
      publish(r, structuredClone(w));
      return act(r, key, { op: "sync" });
    }
  } else if (op === "edit") {
    requireState(
      r.phase === "未通过校验" || (r.phase === "确认改写" && !p.confirmed),
    );
    for (const x of r.players) {
      delete x.agree;
      delete x.presetVote;
      x.previous = x.lines;
      delete x.lines;
      delete x.confirmed;
      delete x.suggest;
    }
    delete r.ruleIssue;
    delete r.original;
    delete r.draft;
    delete r.accepted;
    delete r.since;
    phase(r, "提案");
  } else requireState(["sync", "join"].includes(op));
  const state = act(r, key, { op: "sync" });
  return {
    ...state,
    ruleIssue: r.ruleIssue,
    canBackup: !!backup(r),
    agreed: p.agree,
    presetVote: !!p.presetVote,
    partnerVote: r.players.some((x) => x !== p && x.presetVote),
    lines: p.lines,
    previous: p.previous,
    suggest: p.suggest,
    changes: changes(r),
    confirmed: p.confirmed,
    elapsed: r.since ? Math.floor((Date.now() - r.since) / 1000) : 0,
    originals: r.players.every((x) => x.lines)
      ? r.players.map((x) => x.lines)
      : undefined,
  };
}

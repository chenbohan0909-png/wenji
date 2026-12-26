import { checkEffects, RuleIssue } from "./rule-check.mjs";
import { catalog, rules, catalogId } from "./rules.mjs";
import { validate } from "./mechanics.mjs";
import { simulate } from "./world.mjs";
// The compiler may polish surface wording, never change the objects,
// participants, polarity, location or trigger to make an easier world.
export const wording = (s) =>
  s
    .normalize("NFKC")
    .replace(/[\s。,!]/gu, "")
    .replaceAll("得到", "获得")
    .replaceAll("才可以", "才能")
    .replaceAll("还需要", "还需");
export async function design(mode, lines, ask, feedback = "") {
  const data = await ask("design", { mode, proposals: lines, feedback });
  const laws = validate(data, lines);
  for (const [i, l] of laws.entries()) {
    if (wording(l.text) !== wording(lines[i]))
      throw new RuleIssue(
        "第" +
          (i + 1) +
          "条「" +
          lines[i] +
          "」的改写可能改变原意，已保留原文。请明确触发条件和效果后重新提案。",
      );
  }
  checkEffects(laws, mode);
  const tasks = data.tasks;
  if (
    !Array.isArray(tasks) ||
    tasks.length !== 2 ||
    tasks[0] === tasks[1] ||
    !tasks.every((n) => Number.isInteger(n) && n >= 0 && n <= 3)
  )
    throw Error("任务异常");
  const visible = [...new Set(laws.map((x) => x.text))];
  const ids = visible.map(catalogId).filter((x) => x >= 0);
  for (const id of [13, 14, 15, 16, 0, 1]) {
    if (visible.length >= (mode === "新手" ? 6 : 7)) break;
    if (!visible.includes(rules[id])) {
      visible.push(rules[id]);
      ids.push(id);
    }
  }
  if (mode === "普通") {
    if (visible.length < 7) visible.push("触碰禁铃两次会变成猫");
    visible.splice(3, 0, "无需同伴，一个人也可以独自出城");
  }
  return {
    ids,
    tasks,
    laws,
    public: { title: data.title, story: data.story, rules: visible },
  };
}
export async function verify(mode, w, ask) {
  checkEffects(w.laws, mode);
  const trace = [];
  w.proof = simulate(mode, w, trace);
  // Load the actual game engine after module initialization (it also imports flow).
  const { replayWorld } = await import("./adventure.mjs");
  w.coverage = replayWorld(mode, w, w.proof.path);
  const review = await ask("review", {
    trace,
    mode,
    world: w,
    base: catalog.base,
    kind: mode === "新手" ? "true" : "false",
    step: "trace记录真实的状态增减与联合结算。0鱼干、1绸带、2铜铃、3徽章。escape是双人联合结算指令，任意一人发起，服务器同时检查两人到齐、所有离开者条件与队伍物品，两人一同离开，无第二条escape。每步5秒，[玩家,动作,参数]。risk表示触碰禁铃，第一次长猫耳，第二次变猫。猫耳不等于猫。event表示执行自创动作，定时按有效游戏秒触发。普通仅“无需同伴”是假规则。定时事件每次对每位满足条件的玩家分别生效，初始有记忆，移除记忆清除个人线索、探索记忆。定时按周期持续生效，非主线规则不必出现在最短通关路径。请检查玩家每条laws语义与效果。",
  });
  if (review?.ok !== true)
    throw Error(
      "语义复核未通过：" + String(review?.reason || "").slice(0, 240),
    );
  w.proof = simulate(mode, w);
  return w;
}

import assert from "node:assert/strict";
import { supervisor } from "./supervisor.mjs";
import { official, profile } from "./model.mjs";
const roles = [
  "director",
  "audit",
  "build",
  "design",
  "review",
  "intent",
  "memory",
  "judge",
  "improvise",
];
const env = {
  DEEPSEEK_API_KEY: "local-test",
  KINGDOM_JUDGE_MODEL: "other",
  KINGDOM_JUDGE_URL: "https://judge.invalid/chat/completions",
};
assert.equal(profile("judge", env).key, undefined);
assert.equal(profile("audit", env).model, "deepseek-flash");
assert.throws(() => profile("invalid", env));
for (const role of roles) {
  const prefix = "KINGDOM_" + role.toUpperCase();
  process.env[prefix + "_URL"] =
    "https://" + role + ".invalid/chat/completions";
  process.env[prefix + "_MODEL"] = role + "-model";
  process.env[prefix + "_KEY"] = role + "-secret";
}
const trace = [];
const input = {
  text: "我假装摔倒，像上次那样",
  here: "集市",
  npc: "守卫",
  memory: ["旧事", "跌倒"],
  bag: ["鱼干"],
};
const answer = {
  ok: true,
  story: "他看着你。",
  ops: [],
  facts: [],
  objects: [],
  uses: [],
  basis: "对话",
};
globalThis.fetch = async (url, opt) => {
  const req = JSON.parse(opt.body);
  const role = req.model.replace("-model", "");
  assert.ok(roles.includes(role));
  assert.equal(url, "https://" + role + ".invalid/chat/completions");
  assert.equal(opt.headers.Authorization, "Bearer " + role + "-secret");
  assert.equal(req.thinking, undefined);
  const data = JSON.parse(req.messages[1].content);
  trace.push(role);
  if (role === "judge")
    assert.deepEqual(data.hints, { intent: "假装摔倒", history: ["跌倒"] });
  if (role === "director" || role === "improvise")
    assert.ok(!data.bag && !data.memory);
  if (["design", "build"].includes(role))
    assert.equal(data.direction.focus, "协作");
  const result = {
    director:
      data.phase === "创世"
        ? { focus: "协作", brief: "配合完成" }
        : { helpers: ["intent", "memory", "memory", "improvise", "escape"] },
    intent: { summary: "假装摔倒" },
    memory: { indices: [1, 1, -1, 5] },
    judge: answer,
    improvise: { story: "守卫眨了眨眼。", ops: [["escape", 0]] },
  }[role] || { ok: true };
  return Response.json({
    model: req.model,
    choices: [{ message: { content: JSON.stringify(result) } }],
  });
};
assert.deepEqual(await official("judge", input), {
  ...answer,
  story: "守卫眨了眨眼。",
});
for (const job of ["audit", "build", "design", "review"])
  await official(job, {});
assert.deepEqual(trace, [
  "director",
  "intent",
  "memory",
  "judge",
  "improvise",
  "audit",
  "director",
  "build",
  "director",
  "design",
  "review",
]);
for (const helpers of [[], ["intent", "improvise"]]) {
  const called = [];
  const run = supervisor(async (job) => {
    called.push(job);
    if (job === "director") return { helpers };
    if (job === "intent") throw Error("offline");
    if (job === "judge") return { ...answer, ops: [["move", "王宫"]] };
    throw Error("unexpected");
  });
  assert.deepEqual((await run("judge", input)).ops, [["move", "王宫"]]);
  assert.deepEqual(
    called,
    helpers.length ? ["director", "intent", "judge"] : ["director", "judge"],
  );
}
console.log("主子调度、跨渠道密钥隔离、记忆索引、越权拦截、辅助故障降级通过");

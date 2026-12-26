const $ = (s) => document.querySelector(s),
  main = $("main"),
  avatars = ["南风", "霜铃", "墨团", "星桃"];
let id = new URLSearchParams(location.search).get("r") || "",
  state,
  busy = false,
  pendingInput,
  offline = false,
  timer;
if (!/^\d{6}$/.test(id)) id = "";
let key =
  localStorage.kingdomKey ||
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
localStorage.kingdomKey = key;
let actionError = false;
function notice(t, isActionError = false) {
  actionError = isActionError;
  $("aside").textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => ($("aside").textContent = ""), 2800);
}
const safe = (t) =>
  t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const btn = (label, op, arg = "", style = "", disabled = false) =>
  `<button class="${style}" data-op="${op}" data-arg="${arg}" ${disabled ? "disabled" : ""}>${label}</button>`;
function home() {
  entry();
}
const ideas = [
  "说谎的人会长出猫耳朵",
  "只有猫才能离开王国",
  "触碰红色物品的人会失去记忆",
  "每隔一分钟，所有猫都会说人话",
  "出城还需鱼干",
  "出城还需金猫徽章",
  "队伍取得鱼干后才能拾取铜铃",
  "双方必须在城门会合",
  "普通物品只能同场交接",
];
const generating = new Set([
  "审核提案",
  "理解原创规则",
  "生成世界",
  "双人模拟与复核",
  "独立复核",
  "修复并重验",
]);
function updateText(el, value) {
  if (el && el.textContent !== value) el.textContent = value;
}
function proposal(s) {
  const originals =
    s.originals
      ?.map(
        (lines, i) =>
          "<p>" +
          (s.me === i ? "你" : "伙伴") +
          " · " +
          lines.map(safe).join(" / ") +
          "</p>",
      )
      .join("") || "";
  const own =
    s.suggest
      ?.map(
        (x, i) =>
          "<p>" +
          safe(s.lines[i]) +
          (x !== s.lines[i] ? " → <b>" + safe(x) + "</b>" : " ✓") +
          "</p>",
      )
      .join("") || "";
  const content =
    s.phase === "提案"
      ? s.lines
        ? "<p>已提交，等待伙伴。双方提交后统一揭晓。</p>" +
          s.lines.map(safe).join("<br>")
        : "<p>每人自由写 1～3 条规则。可以创造新动作、身份、条件或定时事件。例：说谎的人会长出猫耳朵。</p>" +
          [0, 1, 2]
            .map(
              (i) =>
                '<input class="rule" maxlength="80" style="width:100%" placeholder="守则 ' +
                (i + 1) +
                (i ? " · 选填" : "") +
                '">',
            )
            .join("") +
          btn("给我灵感", "idea") +
          btn("提交规则", "submit", "", "gold")
      : s.phase === "确认改写"
        ? (s.changes?.length
            ? s.changes.map((c) =>
                "<p><b>" + (c.seat === s.me ? "你的提案" : "伙伴的提案") +
                "</b> · " + safe(c.reason) + "</p><p>原文　" + safe(c.from) +
                "</p><p>建议　<b>" + safe(c.to) + "</b></p>"
              ).join("")
            : own) +
          (s.confirmed
            ? "等待伙伴确认"
            : btn("接受我的改写", "confirm", "", "gold") +
              btn("拒绝并重新提案", "edit"))
        : s.phase === "未通过校验"
          ? "<p>" + safe(s.ruleIssue || "审核、生成或复核未通过，未开启世界。可尝试简化提案，避免物品互相依赖。") + "</p>" +
            btn("重新提案", "edit") +
            (s.canBackup
              ? ""
              : s.presetVote
                ? "<p>已同意快速试玩，等待伙伴。</p>"
                : "<p>" +
                  (s.partnerVote ? "伙伴想快速试玩。" : "") +
                  "双方同意后改用预设世界，本局不采用自创规则。</p>" +
                  btn("同意快速试玩", "presetVote", "", "gold"))
          : "<p>世界时钟尚未启动，双方可以继续交流。</p>";
  return (
    '<article><section><h2>共同创造 · <span id="buildPhase">' +
    s.phase +
    "</span></h2>" +
    content +
    "</section><section><h2>午夜前的约定</h2>" +
    (originals ||
      "<p>广场有鱼干，商店藏着绸带，钟楼悬着铜铃。带上铜铃才能进入王宫寻找徽章。</p>") +
    '<p id="progress"></p><div id="backup"></div></section></article>'
  );
}

function draw(s) {
  const comment = $("#comment")?.value;
  const hasFocus = document.activeElement?.id === "comment";
  if (s.adventure && !s.ended && s.phase === "探索") {
    switchView("play", s.players[s.me].pos);
    return drawStage(s);
  }
  switchView(
    s.ended ? "ending" : generating.has(s.phase) ? "opening" : "lobby",
    s.ended && s.phase === "双人通关" ? 5 : 0,
  );
  if (generating.has(s.phase)) {
    main.innerHTML =
      "<header>" +
      s.hosts[s.host] +
      " / " +
      s.mode +
      "　#" +
      s.id +
      "</header>" +
      prologue(s);
    return;
  }
  const p = s.players[s.me],
    prep = s.phase === "准备",
    play = s.phase === "探索",
    link = location.origin + "/cat?r=" + s.id;
  const seats = s.players
    .map(
      (x, i) =>
        `<div><span class="seat">${portraits(x.avatar, s.adventure ? (i === s.me ? s.mark : s.otherMark) || 0 : 0)}</span> ${avatars[x.avatar]} ${safe(x.name)} ${i ? "" : "· 房主"}${s.me === i ? "（我）" : ""}　<b>${prep ? (x.ready ? "已准备" : "待准备") : s.places[x.pos]}</b></div>`,
    )
    .join("");
  main.innerHTML =
    `<header><span>${royal(s,"hostFace")}问迹 · 猫咪王国　#${s.id}</span><span>${s.hosts[s.host]} / ${s.mode}　<span id="clock"></span></span></header>` +
    (prep
      ? `<article><section><img src="/api/room?channel=qr&r=${s.id}" alt="扫码入房"><h2>邀请伙伴</h2>${seats}${s.players.length === 1 ? "等待伙伴加入…" : ""}<p>③ 未开放　④ 未开放</p>${btn("复制链接", "copy")}<input readonly id="link" value="${link}"></section>
<section>${royal(s,"fullHost")}<h2>主持人 · ${s.me ? "由房主设置" : "房主设置"}</h2>${s.hosts.map((x, i) => btn(x, "host", i, i === s.host ? "on" : "", !!s.me)).join("")}<hr>${["新手", "简单", "普通", "困难"].map((x, i) => btn(x + (i % 2 ? " · 未开放" : ""), "mode", x, x === s.mode ? "on" : "", !!s.me || i % 2)).join("")}${s.creative ? btn(s.quick ? "已选 · 已验证世界" : "快速试玩已验证世界", "quick", "", s.quick ? "on" : "", !!s.me) : ""}<p>双方准备后各写守则，或选快速试玩。</p><details class="lesson"><summary>玩法引导 · 查看图解</summary><div class="tutorial">${sprite(0)}点居民调查线索，分头找绸带和铜铃。${sprite(7)}点地图到城门会合，满足守则再出城。</div></details>${btn(p.ready ? "取消准备" : "准备好了", "ready", "", "gold")}</section></article>`
      : s.ended
        ? ending(s, seats)
        : !play && !s.phase.includes("城门关闭") && s.phase !== "双人通关"
          ? proposal(s)
          : !play
            ? `<section><h1>${s.phase}</h1>${seats}<p>${s.phase === "双人通关" ? "绸带系上铜铃，城门应声而开。两人一起回到了人类世界。" : "没能在午夜前离开王国。"}</p><a style="color:white" href="/">返回入口</a></section>`
            : `<article><section><h2>王国地图</h2><i class="tile vista tile${p.pos}" role="img" aria-label="${s.places[p.pos]}"></i>${s.world ? "<details><summary>" + safe(s.world.title) + " · 查看守则</summary><p>" + safe(s.world.story) + "</p>" + s.world.rules.map((x, i) => "<div>" + (i + 1) + " · " + safe(x) + "</div>").join("") + (s.mode === "普通" ? "<small>眼前的守则，也许没有讲完整个故事。</small>" : "") + "</details>" : ""}${seats}<hr>${s.places.map((x, i) => btn(x + (i === 3 && !s.events.length ? " 🔒" : ""), "move", i, i === p.pos ? "on" : "", i === p.pos || (i === 3 && !s.events.length))).join("")}<p>${s.events[0] || "找到钟楼的铜铃可开放王宫。"}</p>${s.players[1 - s.me].shared.map((x) => "伙伴展示了 " + s.items[x]).join(" · ")}</section>
 <section><h2>${s.places[p.pos]} · 午夜出逃</h2><p>${s.partnerWatch ? "带齐信物，独自前往城门。" : "带齐绸带和铜铃，在城门会合。别忘了查看本局守则。"}</p>我的任务 · ${s.mission} ${s.done ? "✓" : ""}<br>
 ${p.pos === 4 ? btn(s.partnerWatch ? "独自归乡" : "一起出城", "escape", "", "gold") : s.available ? btn("拾取" + s.items[p.pos], "take", p.pos, "gold") : "此处已探索完毕"}<hr><b>背包 · ${s.bag.length} 件${s.adventure ? " · 随身小物 " + s.objects.filter((x) => x[1] === "self").length + (s.mode === "普通" ? " / 6" : "") : ""}</b>
 ${s.bag.map((x) => `<div>${s.items[x]} ${btn(p.shared.includes(x) ? "已分享" : "分享", "share", x, "", p.shared.includes(x))} ${btn("交给伙伴", "give", x)}${s.adventure ? btn("归还", "drop", x) : ""}</div>`).join("")}</section></article>`);
  if (s.phase === "提案" && !s.lines && s.previous)
    document
      .querySelectorAll(".rule")
      .forEach((el, i) => (el.value = s.previous[i] || ""));
  if (s.ended && comment && $("#comment")) {
    $("#comment").value = comment;
    if (hasFocus) $("#comment").focus({ preventScroll: true });
  }
}
async function run(op, arg) {
  if (busy) {
    // Keep one user gesture during polling. Separate retry timers could
    // submit the same tap twice or replay it in the next round.
    if (op !== "sync" && busy === "sync" && !pendingInput)
      pendingInput = {op, arg, id, round: state?.round, epoch: state?.epoch, phase: state?.phase};
    return;
  }
  if (op === "create" && !sessionStorage.wenjiPass) {
    const code=prompt("请输入内部试玩口令。加入已有房间只需房号。");
    if (!code?.trim()) return;
    sessionStorage.wenjiPass=code.trim();
  }
  busy = op;
  try {
    const resp = await fetch("/api/room", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        key,
        pass: op==="create" ? sessionStorage.wenjiPass : undefined,
        op,
        arg,
        minVersion: state?.version,
        round: state?.round,
        epoch: state?.epoch,
        uid: Date.now() + "-" + Math.random(),
      }),
      signal: AbortSignal.timeout(op === "sync" && state ? 4200 : 14000),
    });
    const s = await resp.json();
    if (s.error) {
      if (op==="create") sessionStorage.removeItem("wenjiPass");
      if (resp.status===503 || resp.status===429) {notice(s.error);return}
      if (s.error !== "请重新入房") notice(s.error, true);
      if (op === "sync") {
        state = null;
        shutdown();
        audioPanel.hidden = true;
        home();
      }
      return;
    }
    if (actionError && !["sync", "heard", "listen"].includes(op)) notice("");
    if (
      s.adventure &&
      op !== "sync" &&
      op !== "heard" &&
      op !== "listen" &&
      drawer
    )
      openDrawer("");
    if ((op === "free" || op === "chat") && $("#words")?.value === arg)
      $("#words").value = "";
    if (!state) {
      id = s.id;
      if (s.listening && !voiceOn) setTimeout(() => run("listen", false), 0);
      history.replaceState(null, "", "/cat?r=" + id);
    }
    if (offline) notice("已恢复连接");
    offline = false;
    const writing =
      state?.phase === "提案" && s.phase === "提案" && !state.lines && !s.lines;
    // During generation the submitted rules are immutable. Keep the header,
    // artwork and controls mounted across model retries and review steps.
    const waiting = generating.has(s.phase);
    if (waiting && generating.has(state?.phase) && $("#buildPhase")) {
      updateText($("#buildPhase"), s.phase);
    } else if (
      !writing &&
      (state?.version !== s.version ||
        state?.offline !== s.offline ||
        s.seconds <= 60 !== state?.seconds <= 60 ||
        s.stuck !== state?.stuck ||
        s.offer?.age >= 30000 !== state?.offer?.age >= 30000 ||
        state?.canBackup !== s.canBackup)
    )
      draw(s);
    const backup = $("#backup");
    if (backup) {
      if (!s.canBackup) {
        if (backup.hasChildNodes()) backup.replaceChildren();
      } else if (s.agreed) updateText(backup, "已同意，等待伙伴");
      else if (!backup.querySelector("button"))
        backup.innerHTML = btn("同意用匹配的预验证世界", "backup");
    }
    if (s.wait >= 3000)
      updateText($("#spoken"), "已超过 3 秒，可改选调查、交谈或移动");
    state = s;
    audioState(s);
    if (waiting || s.elapsed)
      updateText(
        $("#progress"),
        "已等待 " +
          (s.elapsed || 0) +
          " 秒" +
          (s.elapsed >= 30 ? " · 超过目标时间，可继续等待" : ""),
      );
    if (s.phase === "探索") updateText($("#clock"), clockText(s.seconds));
  } catch (err) {
    if (
      !["TypeError", "TimeoutError", "AbortError"].includes(err.name) ||
      err.stack?.includes("at draw")
    ) {
      console.error(err);
      notice("画面更新失败，请刷新");
      return;
    }
    offline = true;
    notice("连接中断，正在重试");
    if (!state) home();
  } finally {
    busy = false;
    const pending = pendingInput;
    pendingInput = undefined;
    if (pending && state && pending.id === id &&
        pending.round === state.round && pending.epoch === state.epoch &&
        pending.phase === state.phase)
      void run(pending.op, pending.arg);
  }
}
main.onclick = async (e) => {
  if (stageClick(e)) return;
  const el = e.target.closest("button");
  if (!el) return;
  if (el.dataset.pick !== undefined) {
    selectHero(+el.dataset.pick);
    return;
  }
  const { op, arg } = el.dataset;
  if (!op) return;
  if (op === "rate")
    return run(op, {
      score: Number(arg),
      text: Number(arg) ? $("#comment").value.trim() : "",
    });
  if (op === "free" || op === "chat") return run(op, $("#words").value);
  if (
    ["stay", "loss"].includes(op) &&
    !confirm(
      op === "stay"
        ? "留下后本局只能观战，背包交给伙伴。确认留下？"
        : "确认以失散结局结束本局？",
    )
  )
    return;
  if (
    op === "escape" &&
    state.adventure &&
    state.mode === "新手" &&
    !confirm("出城将立即结束探索，未完成的个人任务不会继续。确认离开？")
  )
    return;
  if (
    op === "risk" &&
    state.mode === "新手" &&
    !confirm("会增加一层猫咒，仍然触碰？")
  )
    return;

  if (op === "idea") {
    const inputs = [...document.querySelectorAll(".rule")];
    const el = inputs.find((x) => !x.value) || inputs[2];
    el.value = ideas
      .map((_, i) => ideas[(i + state.me) % ideas.length])
      .find((x) => !inputs.some((i) => i.value === x));
    return;
  }
  if (op === "submit")
    return run(
      op,
      [...document.querySelectorAll(".rule")]
        .map((x) => x.value.trim())
        .filter(Boolean),
    );
  if (op === "confirm") return run(op, state.suggest);
  if (op === "copy") {
    const link = $("#link");
    link.select();
    try {
      await navigator.clipboard.writeText(link.value);
    } catch {
      if (!document.execCommand("copy")) return notice("请长按链接复制");
    }
    return notice("链接已复制");
  }
  if (op === "join" || op === "create") {
    id = $("#code").value.trim();
    return run(op, {
      name: $("#name").value,
      avatar: $("select").selectedIndex,
    });
  }
  if (op === "event") return run(op, state.customEvents[Number(arg)]);
  run(op, op === "mode" ? arg : Number(arg));
};
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state) run("sync");
});
if (id) run("sync");
else home();
let lastResultPoll = 0;
setInterval(() => {
  if (!state) return;
  // A result screen only waits for the partner's replay vote.
  if (state.ended) {
    if (document.hidden || Date.now() - lastResultPoll < 4000) return;
    lastResultPoll = Date.now();
  }
  run("sync");
}, 1100);

function ending(s, seats) {
  const e = s.ending;
  const vote = (x) =>
    x === "retry" ? "原局挑战" : x === "recreate" ? "重新创造" : "尚未选择";
  const both = s.phase === "双人通关";
  const group = s.players
    .map((x, i) => portraits(x.avatar, i === s.me ? s.mark : s.otherMark))
    .join("");
  return `<div class="finale">${backdrop(both ? 5 : 4)}<div class="farewell"><h1>${safe(s.phase)}</h1><h2>${safe(e.title)}</h2><p>${safe(e.story)}</p><small>现实 ${e.real} 秒 · 有效探索 ${e.effective} 秒</small></div><div class="finalCast">${group}</div></div>
  <article><section>${s.rated ? "反馈已记录" : '本局体验如何？<br><input id="comment" maxlength="300" placeholder="选填意见，点击星级提交"><br>' + [1, 2, 3, 4, 5].map((n) => btn(n + " 星", "rate", n)).join("") + btn("跳过评价", "rate", 0)}</section><section><details><summary>第 ${s.round} 局 · 查看足迹与守则</summary>${seats}${[...e.truth, ...s.log].map((x) => "<div>" + safe(x) + "</div>").join("") || "尚有未解之谜"}</details>伙伴：${vote(s.otherVote)}<p>双方选择一致后开局。原局挑战保留世界，重新创造可重写规则。</p>${btn("原局挑战", "retry", "", s.vote === "retry" ? "on" : "")}${btn("重新创造", "recreate", "", s.vote === "recreate" ? "on" : "")} <a style="color:white" href="/">离开</a></section></article>`;
}

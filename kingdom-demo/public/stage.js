// Presentation uses only the current seat's authorized snapshot.
let drawer = "",
  messageCount = 0,
  seenFeed = "",
  stageRound = "";
const portraits = (i, row = 0) =>
  `<i aria-hidden="true" class="actor a${i} r${row}"></i>`;
const sprite = (i) => `<i aria-hidden="true" class="resident n${i}"></i>`;
const backdrop = (i) =>
  `<div class="painting view${i}" aria-hidden="true"></div>`;
const royal=(s,cls="")=>`<span role="img" class="royal ${cls}" data-host="${s.host}" aria-label="${s.hosts[s.host]} · 王国礼服"></span>`;
const hostArt = (s) =>
  `<div class="narrator">${royal(s)}</div>`;
const tab = (label, name, cls = "") =>
  `<button class="tab ${cls}" data-drawer="${name}" aria-expanded="${drawer === name}">${label}</button>`;
function switchView(name, pos = 0) {
  if (document.body.dataset.view !== name) {
    audioPanel.classList.remove("show");
    window.scrollTo(0, 0);
  }
  document.body.dataset.view = name;
  document.body.dataset.loc = pos;
  if (name !== "play") drawer = "";
}
function selectHero(i) {
  $("select").selectedIndex = i;
  for (const node of document.querySelectorAll("[data-pick]")) {
    const selected = +node.dataset.pick === i;
    node.classList.toggle("on", selected);
    node.setAttribute("aria-pressed", selected);
  }
  $("#heroArt").innerHTML =
    portraits(i, 3) +
    `<div class="forms">${[0, 1, 2].map((r) => portraits(i, r)).join("")}</div>`;
}
function entry() {
  switchView("entry");
  main.innerHTML = `<div id="heroArt"></div><section class="home"><small>规则之外　／　双人冒险</small><h1>猫咪王国</h1><p>各写一条守则，和伙伴在午夜前逃出城门。</p>
 <div class="roster">${avatars.map((a, i) => `<button data-pick="${i}">${portraits(i)}${a}</button>`).join("")}</div>
 <select hidden aria-label="个人形象">${avatars.map((a) => "<option>" + a + "</option>").join("")}</select>
 <div class="fields"><input id="name" placeholder="你的昵称" maxlength="12"><input id="code" inputmode="numeric" placeholder="六位房间号" value="${id}" maxlength="6"></div>
 <div class="fields">${btn("加入房间", "join", "", id || location.hash==="#join" ? "gold" : "")}${btn("创建房间", "create", "", id || location.hash==="#join" ? "" : "gold")}</div>
 <small>加入时填房号，创建时只需昵称。点击角色预览猫化。</small></section>`;
  selectHero(id ? 1 : 0);
}
const intros = [
  "先看看脚边有什么。你可以拿走它，也可以直接问问当地的猫。",
  "嘘，橘子好像藏着秘密。点它聊聊，或者试试你自己的办法。",
  "先看守则，再分头搜集信物。别忘了交换线索。",
  "看，广场上有只背着邮包的猫！要不要问问它？",
  "出发！分头找绸带和铜铃，拿到手就通知伙伴。",
  "听，钟声已经响了。守则会决定你们能否一起回家。",
];
function prologue(s) {
  return `<div class="prologue">${backdrop(0)}${hostArt(s)}<div class="glints"></div><div class="letter">✉</div>
 <div class="storyCard"><b>${s.hosts[s.host]}　·　序章</b><h2>午夜前的约定</h2>
 <p>日暮时分，两封署着你们名字的信飘进了猫都。午夜钟声落下，城门便会关闭。找到月光绸带与铜铃，还要守住你们亲手写下的约定。</p>
 ${s.originals?.map((lines, i) => `<div><b>${i === s.me ? "你" : "伙伴"}</b>　${lines.map(safe).join(" / ")}</div>`).join("") || ""}
 <hr><b id="buildPhase">${s.phase}</b>　<small>尚未开始计时</small><p id="progress"></p><div id="backup"></div>
 <button id="skipOpening" type="button">跳过演出</button></div></div>`;
}
function mapButtons(s) {
  let p = s.players[s.me],
    q = s.players[1 - s.me];
  return s.places
    .map((name, i) => {
      const locked = i === 3 && !s.events.length;
      return `<button aria-label="${name}" class="destination ${p.pos === i ? "on" : ""}" data-op="move" data-arg="${i}" ${locked || i === p.pos ? "disabled" : ""}>${backdrop(i)}<strong>${name}</strong><small>${locked ? "尚未开放" : (i === p.pos ? "你在这里 " : "") + (i === q.pos ? "伙伴在这里" : "") || "前往"}</small></button>`;
    })
    .join("");
}
function inventory(s) {
  const p = s.players[s.me],
    q = s.players[1 - s.me];
  return `<h2>背包 · ${s.bag.length} 件信物</h2>${s.bag.map((i) => `<div class="thing">${sprite(i + 5)} <strong>${s.items[i]}</strong> ${btn(p.shared.includes(i) ? "已分享" : "分享", "share", i, "", p.shared.includes(i))}${btn("交给伙伴", "give", i)}${btn("归还", "drop", i)}</div>`).join("") || "<p>背包是空的。点击场景中发光的物品拾取。</p>"}
 <p>分享只展示信息。交付实物需要和伙伴在同一地点。</p>${q.shared.map((i) => "伙伴展示了 " + s.items[i]).join(" · ")}
 <hr>随身小物 ${s.objects.filter((x) => x[1] === "self").length}${s.mode === "普通" ? " / 6" : ""}
 ${s.objects.map(([k, v]) => "<div>" + safe(k) + " · " + { self: "随身", npc: s.npc, scene: "现场" }[v] + "</div>").join("")}
 ${s.fishAt != null ? "<p>鱼干在" + s.places[s.fishAt] + "，可以回去取回。</p>" : ""}`;
}
function journal(s) {
  return `<h2>任务 · ${safe(s.world.title)}</h2><p>${safe(s.world.story)}</p><b>共同目标</b><p>${s.partnerWatch ? "独自抵达城门" : "集齐月光绸带与铜铃，依据当局守则在王国城门会合。"}</p>
 <b>队伍进度</b><p>${safe(s.guide.checklist)}</p><p>${safe(s.guide.location)} · ${safe(s.guide.conditions)}</p><strong>主持人 · ${safe(s.guide.tip)}</strong><hr><b>我的任务 · 仅自己可见</b><p>${safe(s.mission)} ${s.done ? "✓ 已完成" : ""}</p>
 ${s.clue ? "<p>调查线索 · " + safe(s.clue) + "</p>" + btn("分享线索", "broadcast") : ""}
 <p>${s.traits.map(safe).join(" · ")}</p>${s.facts.map(([scope, k, v]) => "<div>" + safe(k) + " · " + safe(v) + "</div>").join("")}
 ${s.objects
   .filter(([, v]) => v === "scene")
   .map(([k]) => "<p>在现场 · " + safe(k) + "</p>")
   .join("")}
 ${s.memories.length ? "<h3>记忆 · " + s.memories.length + " 条</h3>" + s.memories.map((x) => "<p>" + safe(x) + "</p>").join("") : ""}
 ${s.basis ? "<p>判定依据 · " + safe(s.basis) + "</p>" : ""}${s.note ? "<p>" + safe(s.note) + "</p>" : ""}
 ${btn("求助 · " + s.hints, "help")}`;
}
function extras(s) {
  const p = s.players[s.me];
  return `<h2>可尝试的行动</h2>${btn("调查周围", "inspect")}${btn("与" + s.npc + "交谈", "npc")}${btn("求助 · " + s.hints, "help")}
 ${s.clue ? btn("分享线索", "broadcast") : ""}
 ${s.bag.includes(0) ? btn("把小鱼干送给" + s.npc, "gift", 0) : ""}
 ${s.fishAt === p.pos ? btn("取回鱼干", "retrieve") : ""}
 <hr>${btn("触碰禁铃", "risk", "", "", s.mark === 2)}${s.mark ? btn("广场解咒", "heal") : ""}${s.otherMark ? btn("帮伙伴解咒", "rescue") : ""}${p.pos === 3 ? btn("留下守宫", "stay", 1) : ""}
 <p>禁铃会让人长出猫耳和尾巴，再次触碰会变猫，无法拾取。可请同场伙伴或广场邮差解咒。留在王宫会转入观战。</p>
 ${s.customEvents.length ? "<h3>守则行动</h3><p>可以直接尝试，也可在输入框描述做法。</p>" + s.customEvents.map((name, i) => btn(safe(name), "event", i)).join("") : ""}
 ${s.partnerWatch ? btn(s.allow ? "关闭观战提醒" : "接受观战提醒", "allow") : ""}`;
}
function records(s) {
  return `<h2>伙伴 · ${safe(s.players[1 - s.me].name)}</h2><p>${s.places[s.players[1 - s.me].pos]}　${s.statuses[1 - s.me]}</p>
 ${s.clue ? btn("分享线索", "broadcast") : ""}${s.allow === false && s.partnerWatch ? btn("接受观战提醒", "allow") : ""}
 <h3>会话与事件</h3>${
   [...s.log, ...s.chat]
     .reverse()
     .map((t) => "<p>" + safe(t) + "</p>")
     .join("") || "在底部输入文字，选择「发消息」即可闲聊。"
 }`;
}
function sheet(s) {
  const pages = {
    map: () =>
      '<h2>王国地图</h2><div class="locations">' +
      mapButtons(s) +
      "</div><p>" +
      safe(s.events.at(-1) || "听到钟声后，王宫才会开放。") +
      "</p>",
    bag: () => inventory(s),
    task: () => journal(s),
    rules: () =>
      "<h2>本局守则</h2>" +
      (s.mode === "普通" ? "<p>眼前的守则，也许没有讲完整个故事。</p>" : "") +
      s.world.rules
        .map((r, i) => "<p><b>" + (i + 1) + "</b>　" + safe(r) + "</p>")
        .join(""),
    more: () => extras(s),
    chat: () => records(s),
    line: () =>
      "<h2>刚才发生了什么</h2><p>" +
      safe(s.note || s.world.story) +
      "</p><p>" +
      safe(s.basis || "") +
      "</p>" +
      s.log
        .slice()
        .reverse()
        .map((x) => "<p>" + safe(x) + "</p>")
        .join(""),
    guide: () =>
      '<h2>怎样离开猫咪王国</h2><p>① 点地图分头走，点人物对话，点发光物品拾取。</p><p>② 打开守则查看本局约定。任务里的私人线索和背包里的道具，可主动分享给伙伴。</p><p>③ 直接描述行动，点「执行行动」请主持人判定。点「发消息」只会闲聊。</p><p>④ 带齐信物到城门会合。发生猫化时可请伙伴同场解咒。</p><a href="/hall">返回大厅</a>',
  };
  if (!pages[drawer]) return "";
  return `<div class="veil" data-dismiss></div><section class="sheet ${drawer}"><button class="close" aria-label="关闭面板" data-drawer="">×</button>${pages[drawer]()}</section>`;
}
function suggestions(s) {
  const p = s.players[s.me],
    same = p.pos === s.players[1 - s.me].pos;
  const choices = [];
  if (s.mark && p.pos === 0) choices.push(btn("广场解咒", "heal"));

  if (s.fishAt === p.pos) choices.push(btn("取回鱼干", "retrieve"));
  if (s.bag.includes(0)) choices.push(btn("把小鱼干送给" + s.npc, "gift", 0));
  if (s.clue) choices.push(btn("分享线索", "broadcast"));
  choices.push(
    btn("调查周围", "inspect"),
    btn("与" + s.npc + "交谈", "npc"),
    btn("求助 · " + s.hints, "help"),
    btn("触碰禁铃", "risk", "", "", s.mark === 2),
  );
  const visible = choices.slice(0, s.mode === "新手" ? 4 : 2);
  // Keep the bell and the first action in place when the partner changes form.
  if (s.otherMark && same) {
    const slot = visible.at(-1).includes('data-op="risk"') ? -2 : -1;
    visible[visible.length + slot] = btn("帮伙伴解咒", "rescue");
  }
  return visible.join("");
}
function drawStage(s) {
  const p = s.players[s.me],
    q = s.players[1 - s.me],
    pos = p.pos;
  const round = s.id + "/" + s.round;
  if (stageRound !== round) {
    stageRound = round;
    drawer = "";
    messageCount = 0;
    seenFeed = "";
  }
  const current = s.chat.at(-1) || "";
  if (
    current &&
    current !== seenFeed &&
    drawer !== "chat" &&
    !current.startsWith(s.me + 1 + "号")
  )
    messageCount++;
  seenFeed = current;
  const latest = s.log.at(-1);
  const same = pos === q.pos && !s.partnerWatch;
  const empty = !s.available && pos !== 4;
  const speaker = s.note?.startsWith(s.npc + "：") ? s.npc : s.hosts[s.host];
  const text = s.wait
    ? "正在推演你的行动，仍可改选其他操作。"
    : s.note || (s.stuck ? "试试先找不依赖其他物品的信物。" : intros[s.host]);
  const mark = s.mark || 0;
  const fig = (x, m, isSelf) =>
    `<button class="figure ${isSelf ? "self" : "mate"}" data-drawer="${isSelf ? "task" : "chat"}" data-form="${m}" aria-label="${isSelf ? "我的状态" : "伙伴状态"}">${portraits(x.avatar, m)}<span>${isSelf ? "我" : safe(x.name)} · ${["人形", "猫耳", "猫化"][m]}</span></button>`;
  const traces = s.facts
    .filter(([k]) => k === "scene")
    .map(([, k, v]) => safe(k) + " " + safe(v))
    .concat(
      s.objects
        .filter(([, k]) => k === "scene")
        .map(([v]) => safe(v) + " 在现场"),
    );
  const urgent =
    s.offline !== null
      ? "伙伴断线 · 暂停中 " +
        (s.offline
          ? "等待重连 " + s.offline + " 秒"
          : (s.watch ? "" : btn("AI 接管", "takeover")) +
            btn("结束失散旅程", "loss"))
      : s.watch
        ? "王宫守护者 · 正在观战"
        : s.offer
          ? "交接 " +
            s.items[s.offer.item] +
            (s.offer.from === s.me
              ? " · 等待伙伴确认" + btn("取消交接", "cancel")
              : btn("收下", "accept") + btn("拒绝", "decline")) +
            (s.offer.age >= 30000 ? " 一分钟后取消" : "")
          : s.seconds <= 60 && (s.mode === "新手" || s.extended < 2)
            ? btn(
                "承担一层猫咒，延时" + (s.mode === "新手" ? 3 : 5) + "分钟",
                "extend",
              )
            : "";
  const board = `<div class="field">${backdrop(pos)}${hostArt(s)}
 <div class="hud">${tab("王国地图　›　" + s.places[pos], "map", "mapTitle")}<span class="time" id="clock"></span>${tab("任务", "task")}${tab("守则", "rules")}${tab("背包 " + s.bag.length, "bag")}${tab("伙伴" + (messageCount ? " •" : ""), "chat")}<button data-sound>声音</button>${tab("？", "guide")}</div>
 ${fig(p, mark, true)}${same ? fig(q, s.otherMark || 0, false) : `<button class="away" data-drawer="map">${safe(q.name)} · ${s.places[q.pos]} · ${s.statuses[1 - s.me].split(" · ").at(-1)}</button>`}
 <button class="figure town" aria-label="拜访${s.npc}" data-op="npc">${sprite(pos)}<span>${s.npc}　···</span></button>
 ${pos === 4 ? btn(s.partnerWatch ? "独自归乡" : "一起出城", "escape", "", "exit gold") : s.available ? `<button class="loot" data-op="take" data-arg="${pos}" aria-label="拾取${s.items[pos]}">${sprite(pos + 5)}<span>拾取${s.items[pos]}</span></button>` : ""}
 ${traces.length ? tab(traces.join(" · "), "task", "traces") : ""}
 ${s.cue?.pending ? '<button id="skipCue">跳过旁白</button>' : ""}
 ${urgent ? '<div class="urgent">' + urgent + "</div>" : ""}
 ${messageCount || latest ? '<button data-drawer="chat" class="whisper">' + safe(messageCount ? current : "纪事 · " + latest) + "</button>" : ""}
 </div>
 <div class="console">
 <button class="utterance" data-drawer="line"><b>${speaker}</b><span id="spoken" ${s.wait ? 'class="waiting"' : ""}>${safe(text)}</span> <em>›</em></button>
 <div class="options"><button class="goalTip" data-drawer="task">${safe(s.guide.tip)}</button>${empty ? "<small>此处已探索完毕</small>" : ""}${s.watch || s.offline !== null ? "" : suggestions(s)}${tab("更多行动", "more", "moreButton")}</div>
 <div class="compose"><input id="words" autocomplete="off" maxlength="400" placeholder="自由描述行动，或给伙伴留言…"><button id="dictate" aria-label="听写行动" title="语音转文字">听写</button>${s.watch ? "" : btn(s.wait ? "推演中…" : "执行行动", "free", "", "gold", !!s.wait || !!s.cue || s.offline !== null)}${btn("发消息", "chat")}</div></div><div id="sheets">${sheet(s)}</div>`;
  const old = $("#words"),
    focus = old && document.activeElement === old;
  const scroll = $(".sheet")?.scrollTop || 0;
  if (!$(".field")) main.innerHTML = board;
  else {
    // Preserve the keyboard, input method and draft across partner updates.
    const temp = document.createElement("template");
    temp.innerHTML = board;
    for (const sel of [".field", ".utterance", ".options", "#sheets"]) {
      const before = $(sel),
        after = temp.content.querySelector(sel);
      if (sel === ".field") {
        for (const part of [
          ".painting",
          ".narrator",
          ".self",
          ".mate",
          ".town",
          ".loot",
        ]) {
          const one = before.querySelector(part),
            two = after.querySelector(part);
          if (one && two && one.isEqualNode(two)) two.replaceWith(one);
        }
      }
      if (!before.isEqualNode(after)) before.replaceWith(after);
    }
    const free = $(".compose [data-op=free]"),
      next = temp.content.querySelector("[data-op=free]");
    if (!!free !== !!next)
      $(".compose").replaceWith(temp.content.querySelector(".compose"));
    else if (free && !free.isEqualNode(next)) free.replaceWith(next);
  }
  if (old && old !== $("#words")) {
    $("#words").value = old.value;
    if (focus) $("#words").focus({ preventScroll: true });
  }
  if ($(".sheet")) $(".sheet").scrollTop = scroll;
  if ($("#clock")) $("#clock").textContent = clockText(s.seconds);
}
const clockText = (n) =>
  [Math.floor(n / 60), n % 60].map((x) => String(x).padStart(2, "0")).join(":");
function openDrawer(name) {
  drawer = name;
  if (name === "chat") {
    messageCount = 0;
    $(".whisper")?.remove();
    const t = $(".hud [data-drawer=chat]");
    if (t) t.textContent = "伙伴";
  }
  audioPanel.classList.remove("show");
  if ($("#sheets")) $("#sheets").innerHTML = sheet(state);
  for (const el of document.querySelectorAll(".tab"))
    el.setAttribute("aria-expanded", String(name === el.dataset.drawer));
}
// Keep the composer above a phone keyboard when the visual viewport shrinks.
function fitKeyboard() {
  const v = window.visualViewport;
  if (!v) return;
  const open =
    document.activeElement?.id === "words" && v.height < innerHeight * 0.8;
  document.body.classList.toggle("typing", open);
  if (open)
    document.documentElement.style.setProperty(
      "--visible-bottom",
      v.offsetTop + v.height + "px",
    );
}
for (const event of ["resize", "scroll"])
  window.visualViewport?.addEventListener(event, fitKeyboard);
for (const event of ["focusin", "focusout"])
  document.addEventListener(event, () => requestAnimationFrame(fitKeyboard));
let dictation;
function dictate() {
  if (dictation) {
    dictation.stop();
    return;
  }
  const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognizer) return notice("此浏览器不支持听写，请使用键盘麦克风。");
  if (localStream?.getAudioTracks().some((x) => x.enabled))
    return notice("请先静音通话，再听写行动。");
  if (
    !confirm(
      "浏览器可能会将语音发送到其识别服务。只填入文字，由你确认是否执行。开始听写？",
    )
  )
    return;
  const rec = (dictation = new Recognizer());
  rec.lang = "zh-CN";
  rec.onresult = (e) => {
    if ($("#words"))
      $("#words").value = e.results[0][0].transcript.slice(0, 400);
  };
  rec.onerror = () => notice("未能听写，请用键盘输入。");
  rec.onend = () => {
    dictation = null;
    updateText($("#dictate"), "听写");
  };
  try {
    rec.start();
    updateText($("#dictate"), "停止");
  } catch {
    rec.onend();
    rec.onerror();
  }
}
function stageClick(e) {
  const el = e.target.closest("button");
  if (e.target.hasAttribute("data-dismiss")) {
    openDrawer("");
    return true;
  }
  if (!el) return false;
  if (
    el.dataset.op &&
    state?.adventure &&
    !state.ended &&
    !["chat", "takeover", "loss"].includes(el.dataset.op)
  ) {
    if (state.cue || state.offline !== null || state.watch) {
      notice(
        state.cue
          ? "听完或跳过共同旁白后继续"
          : state.watch
            ? "观战中仍可以和伙伴聊天"
            : "等待伙伴重连后继续",
      );
      return true;
    }
  }
  if (el.id === "skipCue") {
    by("skip").click();
    return true;
  }
  if (el.id === "dictate") {
    dictate();
    return true;
  }
  if (el.id === "skipOpening") {
    el.closest(".prologue").classList.add("still");
    el.remove();
    window.speechSynthesis?.cancel();
    return true;
  }
  if (el.hasAttribute("data-sound")) {
    if (!$(".field")) {
      audioPanel.classList.toggle("show");
      return true;
    }
    const shown = audioPanel.classList.contains("show");
    openDrawer("");
    audioPanel.classList.toggle("show", !shown);
    return true;
  }
  if (el.hasAttribute("data-drawer")) {
    openDrawer(el.dataset.drawer === drawer ? "" : el.dataset.drawer);
    return true;
  }
  return false;
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("#sheets")) openDrawer("");
});

const audioPanel = document.querySelector("#sound"),
  by = (id) => document.getElementById(id);
const remote = new Audio(),
  sample = new Audio(),
  music = new Audio("/bgm/N.mp3");
music.loop = true;
remote.autoplay = true;
let localStream,
  pc,
  polling = false,
  previous = "",
  voiceOn = false,
  trackRoom = "";
const channel = async (arg) => {
  const r = await fetch("/api/room?channel=signal", {
    method: "POST",
    keepalive: arg?.kind === "bye",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, key, arg }),
  });
  if (!r.ok) throw Error("信令失败");
  return r.json();
};
let callGeneration = 0, micPending = false;
function shutdown() {
  callGeneration++;
  micPending = false;
  by("mic").disabled = false;
  outbox.length = 0;
  pc?.close();
  pc = null;
  localStream?.getTracks().forEach((t) => t.stop());
  localStream = null;
  remote.srcObject = null;
  by("mic").textContent = "开启通话";
  by("status").textContent = "未连接";
}
function makePeer() {
  pc?.close();
  const peer = (pc = new RTCPeerConnection({ iceServers: [] }));
  localStream.getTracks().forEach((t) => peer.addTrack(t, localStream));
  peer.ontrack = (e) => {
    if (peer !== pc) return;
    remote.srcObject = e.streams[0];
    remote
      .play()
      .catch(() => notice("点一下静音键以允许播放，再点一次恢复麦克风"));
  };
  peer.onconnectionstatechange = () => {
    if (peer === pc)
      by("status").textContent =
        {
          connected: "已通话",
          connecting: "连接中",
          failed: "未连通，请重试",
          disconnected: "伙伴已离线",
        }[peer.connectionState] || "等待伙伴";
  };
  return peer;
}
const outbox = [];
async function describe(peer, kind) {
  await peer.setLocalDescription(
    kind === "offer" ? await peer.createOffer() : await peer.createAnswer(),
  );
  if (peer.iceGatheringState !== "complete")
    await new Promise((resolve) => {
      const timeout = setTimeout(resolve, 3000);
      peer.onicegatheringstatechange = () => {
        if (peer.iceGatheringState === "complete") {
          clearTimeout(timeout);
          resolve();
        }
      };
    });
  if (peer === pc) outbox.push({ kind, sdp: peer.localDescription.sdp });
}
let lastSignalPoll = 0;
async function poll() {
  if (!localStream || polling) return;
  // Media is peer-to-peer. Keep negotiation fast, but avoid reading the
  // entire room every 350 ms while both peers are already connected.
  if (pc?.connectionState === "connected" && !outbox.length &&
      Date.now() - lastSignalPoll < 2500) return;
  lastSignalPoll = Date.now();
  polling = true;
  const generation = callGeneration;
  try {
    const messages = await channel(outbox[0] || null);
    if (generation !== callGeneration) return;
    outbox.shift();
    for (const m of messages) {
      if (!localStream || generation !== callGeneration) return;
      if (m.kind === "bye") {
        pc?.close();
        pc = null;
        by("status").textContent = "伙伴已退出";
      }
      if (
        !state.me &&
        m.kind === "hello" &&
        (!pc || ["disconnected", "failed"].includes(pc.connectionState))
      )
        await describe(makePeer(), "offer");
      if (state.me && m.kind === "offer") {
        const peer = makePeer();
        await peer.setRemoteDescription({ type: "offer", sdp: m.sdp });
        await describe(peer, "answer");
      }
      if (
        !state.me &&
        m.kind === "answer" &&
        pc?.signalingState === "have-local-offer"
      )
        await pc.setRemoteDescription({ type: "answer", sdp: m.sdp });
    }
  } catch {
    if (generation === callGeneration) by("status").textContent = "重连中";
  } finally {
    polling = false;
  }
}
setInterval(poll, 350);
setInterval(() => {
  if (
    localStream &&
    state?.me &&
    (!pc || ["failed", "disconnected"].includes(pc.connectionState)) &&
    !outbox.length
  )
    outbox.push({ kind: "hello" });
}, 3500);
by("mic").onclick = async () => {
  if (localStream) {
    if (remote.srcObject && remote.paused)
      remote.play().catch(() => notice("请检查媒体播放权限"));
    const t = localStream.getAudioTracks()[0];
    t.enabled = !t.enabled;
    by("mic").textContent = t.enabled ? "静音" : "取消静音";
    return;
  }
  if (state?.players.length !== 2) return notice("两人入房后可开启通话");
  if (!navigator.mediaDevices?.getUserMedia)
    return notice("浏览器需要受信任的 HTTPS 才能使用麦克风");
  if (by("mic").disabled) return;
  const generation = ++callGeneration;
  micPending = true;
  by("mic").disabled = true;
  by("status").textContent = "等待麦克风授权";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true },
      video: false,
    });
    if (generation !== callGeneration) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    localStream = stream;
    micPending = false;
    by("mic").disabled = false;
    by("mic").textContent = "静音";
    by("status").textContent = "等待伙伴";
    outbox.length = 0;
    if (state.me) outbox.push({ kind: "hello" });

    await poll();
  } catch {
    if (generation !== callGeneration) return;
    shutdown();
    notice("无法开启麦克风，请检查授权");
  }
};
by("hang").onclick = () => {
  if (localStream) channel({ kind: "bye" }).catch(() => {});
  shutdown();
};
window.addEventListener("pagehide", () => {
  if (localStream) channel({ kind: "bye" }).catch(() => {});
  shutdown();
  window.speechSynthesis?.cancel();
});
let cueId, ack, fx;
function speak(text, host, done) {
  if (!voiceOn || !text || !window.speechSynthesis) return done?.();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "zh-CN";
  u.pitch = [0.9, 1.2, 0.76, 1.32, 1, 1.09][host];
  u.rate = [0.95, 1.08, 0.9, 0.93, 1.12, 0.98][host];
  u.volume = +by("hostVol").value;
  const voices = speechSynthesis
    .getVoices()
    .filter((v) => v.localService && v.lang.startsWith("zh"));
  if (voices.length) u.voice = voices[host % voices.length];
  speechSynthesis.cancel();
  u.onend = u.onerror = () => done?.();
  speechSynthesis.speak(u);
}
function audioState(s) {
  if (audioPanel.hidden) audioPanel.hidden = false;
  if (trackRoom !== s.id) {
    if (trackRoom) shutdown();
    trackRoom = s.id;
    previous = "";
  }
  if (s.players.length !== 2 && (micPending || localStream)) shutdown();
  const disabled = micPending || s.players.length !== 2;
  if (by("mic").disabled !== disabled) by("mic").disabled = disabled;
  const c = s.cue;
  updateText(
    by("broadcast"),
    c ? (c.pending ? "共同旁白 · " : "等待伙伴听完 · ") + c.text : "",
  );
  if (c) {
    if (c.pending && cueId !== c.id) {
      cueId = c.id;
      ack = () => {
        if (state?.cue?.id === c.id && state.cue.pending) run("heard", c.id);
      };
      speak(c.text, s.host, ack);
    }
    return;
  }
  if (cueId) {
    cueId = ack = null;
    window.speechSynthesis?.cancel();
  }
  const n = s.narration;
  if (!n) {
    if (generating.has(s.phase) && previous !== "intro") {
      previous = "intro";
      speak(document.querySelector(".storyCard p")?.textContent, s.host);
      return;
    }
    if (generating.has(s.phase)) return;
    previous = "";
    return;
  }
  const current = JSON.stringify([s.round, n]);
  if (previous !== current) {
    const fresh =
      !previous || previous === "intro" || JSON.parse(previous)[0] !== s.round;
    previous = current;
    const text = s.ended
      ? s.ending.story
      : fresh
        ? "你的个人任务是" + n.personal
        : n.message;
    if (text && !text.startsWith(s.npc + "：")) speak(text, s.host);
  }
}
by("read").onclick = () => {
  voiceOn = !voiceOn;
  run("listen", voiceOn);
  by("read").textContent = voiceOn ? "关闭旁白" : "开启旁白";
  if (!voiceOn) window.speechSynthesis?.cancel();
  else if (state?.narration)
    speak(
      "你的个人任务是" + state.mission + "。" + state.world.story,
      state.host,
    );
  else notice("已开启局内旁白");
};
by("skip").onclick = () => {
  window.speechSynthesis?.cancel();
  sample.pause();
  ack?.();
};
by("preview").onclick = async () => {
  try {
    const r = await fetch("/api/game?op=speech", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sample: state.host }),
    });
    if (!r.ok) throw Error();
    if (sample.src) URL.revokeObjectURL(sample.src);
    sample.src = URL.createObjectURL(await r.blob());
    await sample.play();
  } catch {
    notice("试听暂时不可用");
  }
};
by("music").onclick = () => {
  if (music.paused) music.play().catch(() => notice("无法播放"));
  else music.pause();
};
for (const [el, a] of [
  ["musicVol", music],
  ["hostVol", sample],
  ["peerVol", remote],
]) {
  by(el).oninput = () => (a.volume = +by(el).value);
  by(el).oninput();
}

document.addEventListener("click", (e) => {
  if (
    !e.target.closest("button") ||
    !window.AudioContext ||
    !+by("fxVol").value
  )
    return;
  fx ??= new AudioContext();
  const osc = fx.createOscillator(),
    gain = fx.createGain();
  osc.frequency.setValueAtTime(900, fx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(160, fx.currentTime + 0.04);
  gain.gain.setValueAtTime(0.25 * by("fxVol").value, fx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, fx.currentTime + 0.045);
  osc.connect(gain).connect(fx.destination);
  osc.start();
  osc.stop(fx.currentTime + 0.05);
});

/* 同频 · 声音引擎（全部实时合成，无任何外部音频文件） */
const SFX = (() => {
  let ctx = null, master = null, drone = null, hbTimer = null, boxTimer = null, whisperTimer = null, staticNode = null;
  let unlocked = false;          // iOS / 微信：必须在用户手势里 resume 过才算解锁
  let muted = false;

  const now = () => ctx.currentTime;

  /* iOS Safari / 微信内置浏览器要求音频上下文在真实触摸事件里创建或恢复，
     否则一直 suspended，全程静音。这里同时挂 touchstart，且在每次手势里重试。 */
  function init() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.85;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; return; }
    }
    if (ctx.state === 'suspended') {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => { });
    }
    if (ctx.state === 'running') unlocked = true;
    /* iOS 老版本：播放一个静音 buffer 把上下文「烫」醒 */
    if (!unlocked) {
      try {
        const b = ctx.createBuffer(1, 1, 22050);
        const s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
        unlocked = true;
      } catch (e) { }
    }
  }

  /* 反复尝试解锁，直到真的 running —— 有些机器上第一次手势还不够 */
  function armUnlock() {
    const tryUnlock = () => {
      init();
      if (ctx && ctx.state === 'running') {
        document.removeEventListener('touchstart', tryUnlock, true);
        document.removeEventListener('touchend', tryUnlock, true);
        document.removeEventListener('click', tryUnlock, true);
        document.removeEventListener('pointerdown', tryUnlock, true);
      }
    };
    ['touchstart', 'touchend', 'pointerdown', 'click'].forEach(ev =>
      document.addEventListener(ev, tryUnlock, { capture: true, passive: true }));
    tryUnlock();
  }

  const ok = () => !!ctx && !muted;
  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.85;
  }
  function isMuted() { return muted; }

  function noiseBuf(sec = 2) {
    const b = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * sec), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function tone(freq, t, dur, vol, type = 'sine', slideTo) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, .0002), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .05);
  }
  function noiseHit(t, dur, vol, freq = 800, type = 'lowpass') {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf(dur + .1); f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + .05);
  }

  /* 消息提示音：正常是清爽的双音；bad=true 时音准被拉歪、尾音下坠 */
  function ding(bad) {
    if (!ok()) return; const t = now();
    if (!bad) {
      tone(880, t, .16, .18); tone(1174.7, t + .09, .28, .15);
    } else {
      tone(880, t, .5, .2, 'sine', 620); tone(1050, t + .13, 1.1, .14, 'sine', 430);
    }
  }
  /* 对方正在输入：细碎的键盘点 */
  function typing(n = 5) {
    if (!ok()) return; const t0 = now();
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (.09 + Math.random() * .08);
      noiseHit(t, .028, .1 + Math.random() * .06, 2600 + Math.random() * 2200, 'bandpass');
    }
  }
  /* 发送：短促上滑 */
  function send() { if (!ok()) return; const t = now(); tone(660, t, .1, .12, 'triangle', 990); }
  /* 收到好友申请 / 心动 */
  function heart() {
    if (!ok()) return; const t = now();
    tone(58, t, .2, .5, 'sine', 42); tone(52, t + .22, .24, .38, 'sine', 38);
  }
  /* 心跳（可以变速） */
  function heartbeat(bpm = 70) {
    if (!ok()) return; clearTimeout(hbTimer);
    const beat = () => {
      const t = now();
      tone(56, t, .15, .8, 'sine', 40); tone(50, t + .19, .2, .62, 'sine', 34);
      hbTimer = setTimeout(beat, 60000 / bpm);
    };
    beat();
  }
  function heartStop() { clearTimeout(hbTimer); hbTimer = null; }

  /* 低频压迫 */
  function droneOn(level = 1) {
    if (!ok()) return;
    if (!drone) {
      const g = ctx.createGain(); g.gain.value = 0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160;
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator();
      o1.type = 'sawtooth'; o1.frequency.value = 43.6;
      o2.type = 'sawtooth'; o2.frequency.value = 44.2;
      o3.type = 'sine'; o3.frequency.value = 65.4;
      const n = ctx.createBufferSource(); n.buffer = noiseBuf(4); n.loop = true;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 320; bp.Q.value = .8;
      const ng = ctx.createGain(); ng.gain.value = .22;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .06; lg.gain.value = 80;
      lfo.connect(lg); lg.connect(lp.frequency);
      [o1, o2, o3].forEach(o => o.connect(lp));
      n.connect(bp); bp.connect(ng); ng.connect(lp);
      lp.connect(g); g.connect(master);
      [o1, o2, o3, n, lfo].forEach(x => x.start());
      drone = { g, nodes: [o1, o2, o3, n, lfo] };
    }
    drone.g.gain.cancelScheduledValues(now());
    drone.g.gain.linearRampToValueAtTime(.055 * level, now() + 4);
  }
  function droneOff(fast) {
    if (!drone) return;
    drone.g.gain.cancelScheduledValues(now());
    drone.g.gain.linearRampToValueAtTime(0, now() + (fast ? .05 : 2));
  }

  /* 气声耳语 */
  function whisper(dur = 1.6, vol = .16) {
    if (!ok()) return; const t = now();
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(dur + .2);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    for (let i = 0; i < dur * 8; i++) {
      f.frequency.setValueAtTime(1100 + Math.random() * 2800, t + i / 8);
      g.gain.linearRampToValueAtTime(Math.random() * vol, t + i / 8 + .06);
    }
    g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(f); f.connect(g);
    if (p) { p.pan.setValueAtTime(Math.random() > .5 ? -.9 : .9, t); g.connect(p); p.connect(master); }
    else g.connect(master);
    s.start(t); s.stop(t + dur + .1);
  }
  function whispers(on, every = 5200) {
    clearInterval(whisperTimer);
    if (on) whisperTimer = setInterval(() => whisper(1 + Math.random() * 1.4), every);
  }

  /* 变调的八音盒：自己写的旋律，每次循环整体降半个音，越走越沉 */
  const MEL = [
    659.25, 587.33, 523.25, 587.33, 659.25, 659.25, 659.25, 0,
    587.33, 587.33, 587.33, 0, 659.25, 783.99, 783.99, 0,
    659.25, 587.33, 523.25, 587.33, 659.25, 659.25, 659.25, 659.25,
    587.33, 587.33, 659.25, 587.33, 523.25, 0, 0, 0
  ];
  function musicBox(on, vol = .1) {
    clearTimeout(boxTimer); if (!on || !ok()) return;
    let i = 0, tempo = .46, drift = 1;
    const play = () => {
      const f = MEL[i % MEL.length];
      if (f) {
        const det = drift * (1 + (Math.random() - .5) * .028), t = now();
        tone(f * det, t, 1.5, vol, 'sine');
        tone(f * 2 * det, t, .55, vol * .22, 'triangle');
      }
      i++;
      if (i % MEL.length === 0) { tempo *= 1.1; drift *= 0.972; }
      boxTimer = setTimeout(play, tempo * 1000 * (.9 + Math.random() * .22));
    };
    play();
  }

  /* 静电/信号干扰 */
  function staticBurst(dur = .4, vol = .3) {
    if (!ok()) return; noiseHit(now(), dur, vol, 6000, 'highpass');
  }
  function staticOn(level = .05) {
    if (!ok() || staticNode) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    s.buffer = noiseBuf(4); s.loop = true;
    f.type = 'highpass'; f.frequency.value = 3000;
    g.gain.value = level;
    s.connect(f); f.connect(g); g.connect(master); s.start();
    staticNode = { s, g };
  }
  function staticOff() { if (staticNode) { try { staticNode.s.stop(); } catch (e) { } staticNode = null; } }

  /* 跳吓尖叫 */
  function scream() {
    if (!ok()) return; const t = now();
    const ws = ctx.createWaveShaper(), curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 9); }
    ws.curve = curve;
    const g = ctx.createGain();
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.85, t + .03);
    g.gain.setValueAtTime(.85, t + 1.1); g.gain.exponentialRampToValueAtTime(.0001, t + 2.1);
    ws.connect(g); g.connect(master);
    [540, 820, 1210, 1660].forEach((fq, k) => {
      const o = ctx.createOscillator(); o.type = k % 2 ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(fq, t);
      o.frequency.linearRampToValueAtTime(fq * 1.3, t + .28);
      o.frequency.exponentialRampToValueAtTime(fq * .4, t + 2.0);
      const v = ctx.createOscillator(), vg = ctx.createGain();
      v.frequency.value = 10 + k * 3.5; vg.gain.value = fq * .065;
      v.connect(vg); vg.connect(o.frequency);
      const og = ctx.createGain(); og.gain.value = .16;
      o.connect(og); og.connect(ws); o.start(t); v.start(t); o.stop(t + 2.2); v.stop(t + 2.2);
    });
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(2.2);
    const sg = ctx.createGain(); sg.gain.value = .3;
    s.connect(sg); sg.connect(ws); s.start(t);
    tone(38, t, 1.4, .8, 'sine', 22);
  }

  /* 系统中文语音（低沉、慢）
     微信内置浏览器 / 部分安卓机没有中文语音包时 speak 会静默失败，
     这时退化成一段「有人在你耳边说话」的合成耳语，不让终局变成哑剧。 */
  let voiceOk = null;
  function hasVoice() {
    if (voiceOk !== null) return voiceOk;
    try {
      const vs = speechSynthesis.getVoices();
      voiceOk = vs.some(v => /^(zh|cmn)/i.test(v.lang));
    } catch (e) { voiceOk = false; }
    return voiceOk;
  }
  function speak(text, { rate = .6, pitch = .1, volume = .9 } = {}) {
    let spoke = false;
    try {
      if (window.speechSynthesis && hasVoice()) {
        const u = new SpeechSynthesisUtterance(text);
        const v = speechSynthesis.getVoices().find(v => /^(zh|cmn)/i.test(v.lang));
        if (v) u.voice = v;
        u.lang = 'zh-CN'; u.rate = rate; u.pitch = pitch; u.volume = volume;
        speechSynthesis.speak(u);
        spoke = true;
      }
    } catch (e) { }
    /* 没有语音包：用带语调起伏的耳语模拟「有人在说话」 */
    if (!spoke && ctx && !muted) {
      const chars = Math.max(6, text.length);
      const dur = Math.min(3.2, chars * 0.16);
      whisper(dur, volume * 0.28);
      /* 加一点低沉共振，听感更像人声而不是纯噪声 */
      try {
        const t0 = now();
        for (let i = 0; i < Math.min(4, chars); i++) {
          const t = t0 + i * (dur / Math.min(4, chars));
          tone(96 + Math.random() * 40, t, 0.1, volume * 0.06, 'sawtooth', 70);
        }
      } catch (e) { }
    }
  }
  function shutUp() { try { speechSynthesis.cancel(); } catch (e) { } }

  function stopAll() {
    droneOff(true); heartStop(); musicBox(false); whispers(false); staticOff(); shutUp();
  }

  return {
    init, armUnlock, ok, setMuted, isMuted, hasVoice,
    ding, typing, send, heart, heartbeat, heartStop, droneOn, droneOff,
    whisper, whispers, musicBox, staticBurst, staticOn, staticOff, scream, speak, shutUp, stopAll
  };
})();
/* 预热语音列表（Chrome 是异步加载的，不预热会拿到空数组） */
if (window.speechSynthesis) {
  speechSynthesis.getVoices();
  if (speechSynthesis.addEventListener) {
    speechSynthesis.addEventListener('voiceschanged', () => speechSynthesis.getVoices());
  }
}

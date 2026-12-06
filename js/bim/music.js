/* Estimate Pro — background music for walkthrough videos.
   Built-in pieces are composed right here in the browser (Web Audio: soft piano, warm pads, gentle bass, a room reverb) — no
   recordings, so nothing to license. The user can also add his own music files; they are kept on this device (IndexedDB).
   EP.walkMusic.start(id) → Promise<{ stream: MediaStream (audio for the recorder), stop(fadeSeconds) }> — it also plays aloud. */
(function () {
  "use strict";
  var EP = window.EP = window.EP || {};
  var VOL = 2.2;   /* loudness of the music in the video (a limiter follows) */
  var BUILT = [["calm", "Calm piano (built-in)"], ["warm", "Warm ambient (built-in)"], ["bright", "Bright and light (built-in)"]];
  /* ---- user music on this device ---- */
  var DBN = "ep_walkmusic", ST = "files";
  function db() { return new Promise(function (res, rej) { var r = indexedDB.open(DBN, 1); r.onupgradeneeded = function () { r.result.createObjectStore(ST, { keyPath: "id" }); }; r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function tx(mode, fn) { return db().then(function (d) { return new Promise(function (res, rej) { var t = d.transaction(ST, mode), s = t.objectStore(ST), out = fn(s); t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; t.onerror = function () { rej(t.error); }; }); }); }
  var M = EP.walkMusic = {
    BUILT: BUILT,
    list: function () { return tx("readonly", function (s) { return s.getAll(); }).then(function (a) { return (a || []).map(function (x) { return { id: x.id, name: x.name, size: x.blob && x.blob.size }; }); }).catch(function () { return []; }); },
    add: function (file) { var id = "f" + Date.now().toString(36); return tx("readwrite", function (s) { s.put({ id: id, name: file.name, blob: file }); }).then(function () { return id; }); },
    del: function (id) { return tx("readwrite", function (s) { s.delete(id); }); },
    get: function (id) { return tx("readonly", function (s) { return s.get(id); }); }
  };

  /* ---- the built-in composer ---- */
  var NOTE = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
  var PIECES = {   /* chords as MIDI notes; bpm; how the bar is played */
    calm: { bpm: 66, prog: [[48, 55, 60, 64, 67], [43, 55, 59, 62, 67], [45, 57, 60, 64, 69], [41, 57, 60, 65, 69]], arp: [0, 2, 3, 4, 3, 2, 3, 4], pad: 0.10, piano: 0.17, bass: 0.13, bright: 1900 },
    warm: { bpm: 58, prog: [[50, 57, 62, 65, 69], [46, 58, 62, 65, 70], [43, 55, 62, 67, 70], [45, 57, 61, 64, 69]], arp: [4, -1, 3, -1, 2, -1, 3, -1], pad: 0.16, piano: 0.11, bass: 0.14, bright: 1300 },
    bright: { bpm: 92, prog: [[48, 60, 64, 67, 72], [45, 57, 60, 64, 69], [41, 57, 60, 65, 69], [43, 55, 59, 62, 67]], arp: [2, 3, 4, 3, 2, 3, 4, 3], pad: 0.07, piano: 0.17, bass: 0.12, bright: 2600 }
  };
  function impulse(ctx, sec, decay) { var n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate); for (var c = 0; c < 2; c++) { var d = b.getChannelData(c); for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
  function composer(ctx, out, id, until, at0) {
    var P = PIECES[id] || PIECES.calm, beat = 60 / P.bpm, bar = beat * 4, t0 = at0 != null ? at0 : ctx.currentTime + 0.15, k = 0, alive = true;
    var rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 3.2, 2.6); var wet = ctx.createGain(); wet.gain.value = 0.42; rev.connect(wet); wet.connect(out);
    var dry = ctx.createGain(); dry.gain.value = 0.8; dry.connect(out); var bus = ctx.createGain(); bus.connect(dry); bus.connect(rev);
    function pad(f, t, d, g) { [-6, 6].forEach(function (det) { var o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), a = ctx.createGain(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = det; lp.type = "lowpass"; lp.frequency.value = P.bright * 0.45; lp.Q.value = 0.3;
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + d * 0.35); a.gain.linearRampToValueAtTime(g * 0.8, t + d * 0.8); a.gain.linearRampToValueAtTime(0, t + d + 0.8); o.connect(lp); lp.connect(a); a.connect(bus); o.start(t); o.stop(t + d + 0.9); }); }
    function piano(f, t, g) { [[1, 1], [2, 0.35], [3, 0.12]].forEach(function (h) { var o = ctx.createOscillator(), a = ctx.createGain(); o.type = "sine"; o.frequency.value = f * h[0]; var gg = g * h[1];
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(gg, t + 0.008); a.gain.exponentialRampToValueAtTime(Math.max(1e-4, gg * 0.25), t + 0.6); a.gain.exponentialRampToValueAtTime(1e-4, t + 2.6 / h[0]); o.connect(a); a.connect(bus); o.start(t); o.stop(t + 2.8); }); }
    function bass(f, t, d, g) { var o = ctx.createOscillator(), a = ctx.createGain(); o.type = "sine"; o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.05); a.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(a); a.connect(bus); o.start(t); o.stop(t + d + 0.1); }
    function schedule() { if (!alive) return; while (t0 + k * bar < (until || ctx.currentTime + 1.2)) { var t = t0 + k * bar, ch = P.prog[k % P.prog.length], vary = Math.floor(k / P.prog.length) % 2;
        ch.slice(1).forEach(function (n) { pad(NOTE(n), t, bar, P.pad / 4); }); bass(NOTE(ch[0] - 12), t, bar * 0.9, P.bass); if (P.bpm > 80) bass(NOTE(ch[0] - 12), t + bar / 2, bar * 0.45, P.bass * 0.7);
        P.arp.forEach(function (ix, i) { if (ix < 0) return; var n = ch[Math.min(ch.length - 1, ix)] + (vary && i === 7 ? 12 : 0) + 12; piano(NOTE(n), t + i * beat / 2 + (Math.random() - 0.5) * 0.012, P.piano * (i % 4 === 0 ? 1 : 0.75)); });
        k++; } }
    schedule(); if (until) return { stop: function () {} }; var iv = setInterval(schedule, 250); return { stop: function () { alive = false; clearInterval(iv); } };
  }

  /* the whole piece, sec seconds long with a fade in and out, worked out at once (for the frame-by-frame video export) */
  M.renderOffline = function (id, sec, rate) {
    if (!id || id === "none" || !window.OfflineAudioContext) return Promise.resolve(null); rate = rate || 48000;
    var N = Math.ceil(sec * rate), out = [new Float32Array(N), new Float32Array(N)];
    /* a short piece is worked out once (quick on any computer) and repeated to the length of the video; its last notes ring on over the next round */
    var lay = function (buf, period) { var c0 = buf.getChannelData(0), c1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : c0, L = buf.length; period = Math.max(1, Math.min(period || L, L));
      for (var st = 0; st < N; st += period) { var n = Math.min(L, N - st); for (var i = 0; i < n; i++) { out[0][st + i] += c0[i]; out[1][st + i] += c1[i]; } }
      var fi = Math.min(N, 2 * rate), fo = Math.min(N, Math.round(Math.min(3, sec / 4) * rate));
      for (var k = 0; k < N; k++) { var g = (k < fi ? k / fi : 1) * (k > N - fo ? (N - k) / fo : 1); out[0][k] = Math.tanh(out[0][k] * g); out[1][k] = Math.tanh(out[1][k] * g); }
      return { length: N, numberOfChannels: 2, sampleRate: rate, getChannelData: function (c) { return out[c]; } }; };
    if (PIECES[id]) { var P = PIECES[id], bar = 60 / P.bpm * 4, loop = bar * P.prog.length * 2, ctx = new OfflineAudioContext(2, Math.ceil((loop + 3.5) * rate), rate), master = ctx.createGain(); master.gain.value = VOL; master.connect(ctx.destination);
      composer(ctx, master, id, loop - 0.01, 0.02); return ctx.startRendering().then(function (b) { return lay(b, Math.round(loop * rate)); }); }
    return M.get(id).then(function (rec) { if (!rec || !rec.blob) return null; return rec.blob.arrayBuffer().then(function (ab) { return new OfflineAudioContext(2, 1, rate).decodeAudioData(ab); }).then(function (buf) { return lay(buf, buf.length); }); });
  };
  M.start = function (id) {
    if (!id || id === "none") return Promise.resolve(null);
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return Promise.resolve(null);
    var ctx = new AC(), master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), dest = ctx.createMediaStreamDestination();
    master.gain.value = 0; master.connect(comp); comp.connect(dest); comp.connect(ctx.destination);
    var fadeIn = function () { master.gain.setValueAtTime(0, ctx.currentTime); master.gain.linearRampToValueAtTime(VOL, ctx.currentTime + 2.0); };
    var make = function (stopSrc) { return { stream: dest.stream, ctx: ctx, stop: function (fade) { fade = fade == null ? 2 : fade; var t = ctx.currentTime; master.gain.cancelScheduledValues(t); master.gain.setValueAtTime(master.gain.value, t); master.gain.linearRampToValueAtTime(0, t + fade); setTimeout(function () { try { stopSrc(); } catch (e) {} try { ctx.close(); } catch (e) {} }, fade * 1000 + 200); } }; };
    return (ctx.state === "suspended" ? ctx.resume() : Promise.resolve()).then(function () {
      if (PIECES[id]) { var c = composer(ctx, master, id); fadeIn(); return make(function () { c.stop(); }); }
      return M.get(id).then(function (rec) { if (!rec || !rec.blob) return null; return rec.blob.arrayBuffer().then(function (ab) { return ctx.decodeAudioData(ab); }).then(function (buf) {
        var src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(master); src.start(); fadeIn(); return make(function () { src.stop(); }); }); });
    });
  };
})();

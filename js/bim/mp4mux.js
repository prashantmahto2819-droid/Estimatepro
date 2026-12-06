/* Estimate Pro — a small MP4 writer for the frame-by-frame walkthrough export (WebCodecs gives the encoded pictures and sound;
   this puts them in a standard .mp4 that phones, WhatsApp and Windows play). H.264 video, AAC or Opus sound, one sample per chunk. */
(function () {
  "use strict";
  var EP = window.EP = window.EP || {};
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function u16(n) { return [(n >>> 8) & 255, n & 255]; }
  function str(s) { return s.split("").map(function (c) { return c.charCodeAt(0); }); }
  function cat(parts) { var n = 0; parts.forEach(function (p) { n += p.length; }); var o = new Uint8Array(n), k = 0; parts.forEach(function (p) { o.set(p, k); k += p.length; }); return o; }
  function box(type, parts) { var body = cat((parts || []).map(function (p) { return p instanceof Uint8Array ? p : new Uint8Array(p); })); return cat([new Uint8Array(u32(8 + body.length).concat(str(type))), body]); }
  function full(type, v, flags, parts) { return box(type, [[v].concat(u32(flags).slice(1))].concat(parts || [])); }
  var MAT = [].concat(u32(0x00010000), u32(0), u32(0), u32(0), u32(0x00010000), u32(0), u32(0), u32(0), u32(0x40000000));
  function esdsAAC(asc, rate) {
    var dsi = [0x05, asc.length].concat(Array.from(asc)), dcd = [0x04, 13 + dsi.length, 0x40, 0x15, 0, 0, 0].concat(u32(192000), u32(192000), dsi), es = [0x03, 3 + dcd.length + 3].concat(u16(1), [0]).concat(dcd, [0x06, 1, 2]);
    return full("esds", 0, 0, [es]);
  }
  EP.mp4Mux = function (cfg) {
    var parts = [], pend = [], pendN = 0, off = 0, T = { v: { s: [], o: [], k: [] }, a: { s: [], o: [] } }, vDesc = null, aDesc = null;
    var flush = function () { if (pend.length) { parts.push(new Blob(pend)); pend = []; pendN = 0; } };
    var put = function (data) { pend.push(data); pendN += data.length; off += data.length; if (pendN > 32e6) flush(); };
    var head = box("ftyp", [str("isom"), u32(512), str("isomiso2avc1mp41")]), mdatAt = head.length;
    return {
      addVideo: function (data, key, desc) { if (desc && !vDesc) vDesc = new Uint8Array(desc); T.v.o.push(off); T.v.s.push(data.length); if (key) T.v.k.push(T.v.s.length); put(data); },
      addAudio: function (data, desc) { if (desc && !aDesc) aDesc = new Uint8Array(desc); T.a.o.push(off); T.a.s.push(data.length); put(data); },
      finish: function () {
        flush(); var base = mdatAt + 8, V = cfg.video, A = cfg.audio && T.a.s.length ? cfg.audio : null;
        var vTS = V.fps * 1000, vDur = T.v.s.length * 1000, durMs = Math.round(T.v.s.length / V.fps * 1000);
        var stco = function (o) { return full("co64", 0, 0, [u32(o.length)].concat(o.map(function (x) { var y = x + base; return u32(Math.floor(y / 4294967296)).concat(u32(y >>> 0)); }))); };
        var stsz = function (s) { return full("stsz", 0, 0, [u32(0), u32(s.length)].concat(s.map(u32))); };
        var stsc = full("stsc", 0, 0, [u32(1), u32(1), u32(1), u32(1)]);
        var dinf = box("dinf", [full("dref", 0, 0, [u32(1), full("url ", 0, 1)])]);
        var tkhd = function (id, dur, w, h, vol) { return full("tkhd", 0, 3, [u32(0), u32(0), u32(id), u32(0), u32(dur), u32(0), u32(0), u16(0), u16(0), u16(vol ? 0x0100 : 0), u16(0), MAT, u32(w * 65536), u32(h * 65536)]); };
        var mdhd = function (ts, dur) { return full("mdhd", 0, 0, [u32(0), u32(0), u32(ts), u32(dur), u16(0x55c4), u16(0)]); };
        var hdlr = function (t, n) { return full("hdlr", 0, 0, [u32(0), str(t), u32(0), u32(0), u32(0), str(n + "\0")]); };
        /* video */
        var avc1 = box("avc1", [[0, 0, 0, 0, 0, 0].concat(u16(1), u16(0), u16(0), u32(0), u32(0), u32(0), u16(V.width), u16(V.height), u32(0x00480000), u32(0x00480000), u32(0), u16(1)), new Array(32).fill(0), u16(0x18), u16(0xffff), box("avcC", [vDesc || new Uint8Array(0)])]);
        var vst = box("stbl", [full("stsd", 0, 0, [u32(1), avc1]), full("stts", 0, 0, [u32(1), u32(T.v.s.length), u32(1000)]), full("stss", 0, 0, [u32(T.v.k.length)].concat(T.v.k.map(u32))), stsc, stsz(T.v.s), stco(T.v.o)]);
        var vtrak = box("trak", [tkhd(1, durMs, V.width, V.height, false), box("mdia", [mdhd(vTS, vDur), hdlr("vide", "Video"), box("minf", [full("vmhd", 0, 1, [u16(0), u16(0), u16(0), u16(0)]), dinf, vst])])]);
        var traks = [vtrak];
        if (A) {
          var rate = A.sampleRate, ch = A.channels || 2, fr = A.codec === "opus" ? 960 : 1024, entry;
          if (A.codec === "opus") entry = box("Opus", [[0, 0, 0, 0, 0, 0].concat(u16(1), u32(0), u32(0), u16(ch), u16(16), u16(0), u16(0), u32(48000 * 65536)), box("dOps", [[0, ch].concat(u16(312), u32(48000), u16(0), [0])])]);
          else entry = box("mp4a", [[0, 0, 0, 0, 0, 0].concat(u16(1), u32(0), u32(0), u16(ch), u16(16), u16(0), u16(0), u32(rate * 65536)), esdsAAC(aDesc || new Uint8Array([0x11, 0x90]), rate)]);
          var ts = A.codec === "opus" ? 48000 : rate, aDur = T.a.s.length * fr;
          var ast = box("stbl", [full("stsd", 0, 0, [u32(1), entry]), full("stts", 0, 0, [u32(1), u32(T.a.s.length), u32(fr)]), stsc, stsz(T.a.s), stco(T.a.o)]);
          traks.push(box("trak", [tkhd(2, Math.round(aDur / ts * 1000), 0, 0, true), box("mdia", [mdhd(ts, aDur), hdlr("soun", "Sound"), box("minf", [full("smhd", 0, 0, [u16(0), u16(0)]), dinf, ast])])]));
        }
        var mvhd = full("mvhd", 0, 0, [u32(0), u32(0), u32(1000), u32(durMs), u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0), MAT, u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(traks.length + 1)]);
        var moov = box("moov", [mvhd].concat(traks));
        var mdatH = new Uint8Array(u32(8 + off).concat(str("mdat"))); if (8 + off > 0xffffffff) throw new Error("Video too large");
        return new Blob([head, mdatH].concat(parts, [moov]), { type: "video/mp4" });
      }
    };
  };
})();

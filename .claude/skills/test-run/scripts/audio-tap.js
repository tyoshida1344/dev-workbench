// ページが Web Audio で鳴らした音を、ページの中で録る(撮った動画に音が入らない手立てのため)。
// 撮る前に、ページの読み込みより先に動く形で入れる(Playwright なら context.addInitScript({ path })。
// 使い方は test-run/reference/audio.md)。
//   window.__audioTap.active   いま鳴っている音源(AudioBufferSourceNode)の数
//   window.__audioTap.started  鳴らし始めた音源の数(累計)
//   await window.__audioTap.take()  録った音を [{ start: 録り始めの時刻(ミリ秒・Date.now()), data: WebM(Opus) の base64 }] で返す。
//                                    AudioContext ごとに1つ。呼んだ後は録らない(ページを閉じる直前に1回呼ぶ)
(() => {
  if (window.__audioTap || !window.AudioContext || !window.MediaRecorder)
    return;
  const tap = { active: 0, started: 0, recs: [] };
  window.__audioTap = tap;

  // AudioContext を作るたびに、スピーカーへの出口と並べて録音の出口を作る
  const Base = window.AudioContext;
  window.AudioContext = class extends Base {
    constructor(...args) {
      super(...args);
      const out = this.createMediaStreamDestination();
      this.__tapOut = out;
      const mr = new MediaRecorder(out.stream, {
        mimeType: "audio/webm;codecs=opus",
      });
      const rec = { mr, chunks: [], start: Date.now() };
      mr.ondataavailable = (e) => {
        if (e.data.size) rec.chunks.push(e.data);
      };
      mr.onstart = () => {
        rec.start = Date.now();
      };
      mr.start(100);
      tap.recs.push(rec);
    }

    close() {
      const rec = tap.recs.find((r) => r.mr.stream === this.__tapOut.stream);
      if (rec && rec.mr.state !== "inactive") rec.mr.stop();
      return super.close();
    }
  };

  // スピーカー(destination)へつないだものは、録音の出口にもつなぐ
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (dest, ...rest) {
    const result = connect.call(this, dest, ...rest);
    if (dest instanceof AudioDestinationNode && dest.context.__tapOut)
      connect.call(this, dest.context.__tapOut);
    return result;
  };

  // 鳴っている音源を数える(音は値で確かめる: 録れた音と合わせて checks に書く)
  const Source = AudioBufferSourceNode.prototype;
  const start = Source.start;
  Source.start = function (...args) {
    tap.active++;
    tap.started++;
    this.addEventListener(
      "ended",
      () => {
        tap.active--;
      },
      { once: true },
    );
    return start.apply(this, args);
  };

  tap.take = async () => {
    const out = [];
    for (const rec of tap.recs) {
      if (rec.mr.state !== "inactive") {
        await new Promise((resolve) => {
          rec.mr.onstop = resolve;
          rec.mr.stop();
        });
      }
      const bytes = new Uint8Array(await new Blob(rec.chunks).arrayBuffer());
      let s = "";
      for (let i = 0; i < bytes.length; i += 0x8000)
        s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      out.push({ start: rec.start, data: btoa(s) });
    }
    return out;
  };
})();

"""撮った動画(映像だけ)に、ページの中で録った音を時刻をそろえて重ねる。使い方は test-run/reference/audio.md。

  python mux-audio.py <撮ったフォルダ> <書き出すフォルダ> [名前 ...]

<撮ったフォルダ> の <名前>.webm(映像)に、<名前>.audio/ の録音(0.webm, 1.webm, ... と offsets.json)を重ねて、
<書き出すフォルダ>/<名前>.webm に書く。名前を省くと、.audio/ のある動画をすべて。
何も鳴らなかった動画は、音のトラックを付けずに元の動画をそのまま写す。
offsets.json は、録音ごとの録り始めの時刻(動画の頭からの秒)の配列。
要るもの: PyAV と NumPy(pip install av numpy)。
"""
import json
import shutil
import sys
from pathlib import Path

import av
import numpy as np

SR = 48000  # MediaRecorder の Opus は 48kHz
REALIGN = int(0.03 * SR)  # 時刻とこれ以上ずれたら、時刻に合わせ直す


def decode(path: Path):
    """録音を (録り始めからの秒, モノラルの値) の列で返す。左右は平均する(足すと音が割れる)。"""
    c = av.open(str(path))
    out = []
    for fr in c.decode(audio=0):
        if fr.sample_rate != SR:
            raise SystemExit(f"{path}: サンプルレートが {fr.sample_rate} です({SR} を前提にしています)")
        a = fr.to_ndarray()
        channels = len(fr.layout.channels)
        a = a.reshape(channels, -1) if fr.format.is_planar else a.reshape(-1, channels).T
        out.append((float(fr.time), a.mean(axis=0)))
    c.close()
    return out


def track_for(video_seconds: float, adir: Path):
    track = np.zeros(int(video_seconds * SR) + SR, np.float32)
    offsets = json.loads((adir / "offsets.json").read_text(encoding="utf-8"))
    for k, offset in enumerate(offsets):
        f = adir / f"{k}.webm"
        if not f.exists() or f.stat().st_size < 100:  # 何も鳴らさなかった録音は中身が無い
            continue
        # フレームの時刻は 1 ミリ秒に丸めてあり、時刻どおりに置くと 1〜2 ミリ秒の隙間・重なりができて「プチッ」と鳴る。
        # 続いているフレームは前の終わりに続けて置き、無音で録られなかった間の後(ずれが大きい時)だけ時刻に合わせる
        nxt = None
        for t, pcm in decode(f):
            want = max(0, int(round((offset + t) * SR)))
            at = want if nxt is None or abs(want - nxt) > REALIGN else nxt
            nxt = at + len(pcm)
            n = min(len(pcm), len(track) - at)
            if n > 0:
                track[at:at + n] = pcm[:n]
    return np.clip(track[: int(video_seconds * SR)], -1, 1), len(offsets)


def mux(video: Path, adir: Path, dst: Path):
    inp = av.open(str(video))
    vin = inp.streams.video[0]
    seconds = float(inp.duration / av.time_base) if inp.duration else float(vin.duration * vin.time_base)
    track, clips = track_for(seconds, adir)
    if not np.any(track):
        # 何も鳴らなかった: 無音の音のトラックを付けず、元の動画をそのまま使う
        inp.close()
        shutil.copyfile(video, dst)
        print(f"{dst.stem}: 長さ {seconds:.2f}s、録音 {clips} 本、音なし(元の動画をそのまま写した)")
        return

    out = av.open(str(dst), "w", format="webm")
    vout = out.add_stream_from_template(vin)
    aout = out.add_stream("libopus", rate=SR, layout="mono")
    aout.bit_rate = 64000
    apkts, size = [], 960
    for pts in range(0, len(track), size):
        chunk = track[pts:pts + size]
        chunk = np.pad(chunk, (0, size - len(chunk)))
        fr = av.AudioFrame.from_ndarray(chunk.reshape(1, -1).astype(np.float32), format="flt", layout="mono")
        fr.sample_rate = SR
        fr.pts = pts
        apkts += aout.encode(fr)
    apkts += aout.encode(None)

    # 映像は符号化し直さずに写し、音と時刻の順に交互に書く
    vpkts = [p for p in inp.demux(vin) if p.dts is not None]
    at = lambda p: float(p.dts * p.time_base) if p.dts is not None else 0.0  # noqa: E731
    i = j = 0
    while i < len(vpkts) or j < len(apkts):
        if j >= len(apkts) or (i < len(vpkts) and at(vpkts[i]) <= at(apkts[j])):
            vpkts[i].stream = vout
            out.mux(vpkts[i])
            i += 1
        else:
            out.mux(apkts[j])
            j += 1
    out.close()
    inp.close()

    # 確かめるための値: ピークと、音のある区間(0.15 秒より短い切れ目はつなぐ)
    on = np.abs(track) > 0.02
    edges = np.flatnonzero(np.diff(np.concatenate([[0], on.astype(np.int8), [0]])))
    spans = []
    for a, b in zip(edges[::2], edges[1::2]):
        if spans and a / SR - spans[-1][1] < 0.15:
            spans[-1][1] = b / SR
        else:
            spans.append([a / SR, b / SR])
    peak = float(np.abs(track).max()) if len(track) else 0.0
    where = "、".join(f"{a:.2f}〜{b:.2f}s" for a, b in spans) or "なし"
    print(f"{dst.stem}: 長さ {seconds:.2f}s、録音 {clips} 本、ピーク {peak:.2f}、音のある区間 {where}")


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    dst.mkdir(parents=True, exist_ok=True)
    names = sys.argv[3:] or [p.stem for p in sorted(src.glob("*.webm")) if (src / f"{p.stem}.audio").is_dir()]
    for name in names:
        mux(src / f"{name}.webm", src / f"{name}.audio", dst / f"{name}.webm")


if __name__ == "__main__":
    main()

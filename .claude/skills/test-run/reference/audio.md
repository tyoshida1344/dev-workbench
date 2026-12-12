# 音の鳴る項目の撮り方

読む時: `test-run/reference/capture.md` の「画像か動画か」から(期待する結果に、音が鳴る・止まる・くり返すが入る項目)

ブラウザを操作する手立ての画面の録画(Playwright の `recordVideo` など)には、音が入らない。映像だけの動画では、見る人が「鳴ったか」を判定できない。そこで、**ページが鳴らした音をページの中で録り、撮った動画に時刻をそろえて重ねる**。

| 使うもの                                                       | 場所                                                           |
| -------------------------------------------------------------- | -------------------------------------------------------------- |
| ページの中で音を録る                                           | `<dev-workbench>/.claude/skills/test-run/scripts/audio-tap.js` |
| 動画に音を重ねる(PyAV と NumPy が要る: `pip install av numpy`) | `<dev-workbench>/.claude/skills/test-run/scripts/mux-audio.py` |

録れるのは **Web Audio(`AudioContext`)でスピーカーへつないだ音**。`<audio>` `<video>` の要素が鳴らす音は録れない(録れない時は、下の「値で残す」だけで確かめ、`note` に書く)。

## 撮る

1. **音の鳴る項目のページにだけ、`audio-tap.js` を入れる。** ほかの項目は、ふだんどおり映像だけで撮る(録る音が無いのに録音の仕組みを動かさない)。ブラウザ全体(Playwright の `context.addInitScript`)には入れず、ページごとに、開く前に入れる: `newPage()` の直後、アドレスを開く前に `await page.addInitScript({ path: '<audio-tap.js>' })`。入れたページは、`AudioContext` を作るたびに録り始める(作らなければ何も録らない)
2. **ページを開いた時刻を控える。** 録画はページ(タブ)を作った時から始まるので、`newPage()` の直後に `const pageStart = Date.now()`
3. 項目の手順どおりに操作する(ふだんどおり録画する)
4. **ページを閉じる直前に、録った音を取り出す。** `const clips = await page.evaluate(() => window.__audioTap.take())`。`AudioContext` ごとに `{ start, data }`(`data` は WebM の base64)が返る
5. 動画と同じ名前のフォルダ `<id>-<内容>.audio/` に、`0.webm`・`1.webm`… と `offsets.json` を書く

```js
const dir = path.join(out, `${name}.audio`);
fs.mkdirSync(dir, { recursive: true });
clips.forEach((c, k) =>
  fs.writeFileSync(path.join(dir, `${k}.webm`), Buffer.from(c.data, "base64")),
);
fs.writeFileSync(
  path.join(dir, "offsets.json"),
  JSON.stringify(clips.map((c) => (c.start - pageStart) / 1000)),
);
```

6. 音を重ねる: `python <mux-audio.py> <撮ったフォルダ> <書き出すフォルダ> [<id>-<内容> ...]`。重ねた動画を、正本のフォルダに `<id>-<内容>.webm` の名前で置く(`.audio/` は置かない)。何も鳴らなかった動画は、音のトラックを付けずに元の動画をそのまま写し、「音なし」と出す

- ヘッドレスでも録れる。自動で鳴らせない時は、ブラウザを `--autoplay-policy=no-user-gesture-required` で開く
- 項目どうしを切り離す(`test-run/reference/capture.md`)のと同じく、**1項目を1つのページで撮る**。前の項目の `AudioContext` の音が混ざらない

## 確かめる

`mux-audio.py` は、動画ごとに「ピーク」と「音のある区間(動画の頭からの秒)」を出す。

- **音のある区間が、鳴らした操作の時刻と合っているか**を見る(押した時刻・鳴る長さ・くり返しの回数)。ずれていたら、`pageStart` を控える所を見直す
- **音が鳴らない・止まることを確かめる項目**は、「音のある区間」がその時刻に無いことを `checks` に書く
- ピークが 1.00 に張り付いていたら、音が割れている。ページが鳴らした音そのものかを、ブラウザで聴いて見分ける
- **何も鳴らさなかった録音は中身が空**(100 バイトに満たない)で、飛ばす。録音が無いか、どれも鳴っていなければ「音なし」と出す(鳴るはずの項目で出たら、鳴っていない)

## 値で残す

録った音のほかに、鳴らしたかを**道具から読める値**でも確かめて `checks` に書く(`test-run/reference/capture.md` の「画面に映らないものは、値で残す」)。`audio-tap.js` は次を数える。

- `window.__audioTap.active`: いま鳴っている音源の数(鳴っている間に 1 以上、止めたら 0)
- `window.__audioTap.started`: 鳴らし始めた音源の数(くり返し・鳴らし直しの回数)

そのほか、画面の再生位置・`AudioContext` の `state`(閉じたら `closed`)も、止まったかの根拠になる。

## 聴くのは人

録って重ねた音は、**鳴ったか・いつ鳴ったか**の証跡で、音そのものの良し悪し(音色・大きさのつり合い・割れていないか)は判定できない。音の中身が期待する結果の項目は、`checks` を値の分だけにし、`note` に「音の中身はユーザーが聴いて確かめる」と書いて報告に挙げる。

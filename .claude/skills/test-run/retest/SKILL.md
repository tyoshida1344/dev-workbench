# テストケースをやり直す(再テスト)

読む時: `test-run` の振り分けで、行ったテストの一部をやり直す・結果を消す時

テストの結果は、正本の `manifest.json` の項目に書いた `result`・`checks`・`video` / `image`・`note` そのもの。
**やり直す項目は、それらを外して未実施に戻す。** 前の結果は消さずに残す。
ケースを新しく作るのは `test-cases`、やり直す項目を行うのは `test-run` の本体。

欄の意味は [docs/evidence-manifest.md](/docs/evidence-manifest.md)、下書きと正本の作り方とコマンドは `test-cases/reference/format.md`、作業フォルダ・ビューアのURLは [docs/workspace.md](/docs/workspace.md)。

## 決まり

1. **やり直しが要る項目だけ**を未実施に戻す。影響の無い項目は結果を残す
2. **項目の id は変えない。** 中身を直す項目も、同じ id のまま直す(エビデンスのファイル名・`duplicateOf`・前の結果との対応が id で結びついているため)
3. **前のフォルダは書き換えない。** やり直しは、新しい日付のフォルダ `evidence/<YYYY-MM-DD>-<内容>/` を作り、そこに、やり直さない項目の結果とファイルを写す。前のフォルダは、その時点の記録としてそのまま残る(前のビューアのURLも、そのまま開ける)
4. 新しく足す項目は、やり直しではない。下書きの節の**末尾に新しい番号**で足す(`tc01-05`)。未実施の項目として新しいフォルダに入る
5. 項目を消す(行わない項目にする)時は、下書きで `duplicateOf` を付ける。新しいフォルダの正本には入らない。前のフォルダの結果は残る

### 同じ回の中での撮り直し

ユーザーに渡す前の同じ回の中で撮り損ねた項目と、受入確認のまとめ(`test-run/evidence/`)で直してから撮り直す時だけは、同じフォルダの中で直してよい。前のものは消さずに残す(期待どおりでなかったことも記録になる)。

- 前のファイルを `<元の名前>-before.<拡張子>` に名前を変え、`attachments` に `{ "title": "<id> 修正前(<前の結果と、わけ>)", "file": "<元の名前>-before.png" }` で載せる
- その項目の `result`・`checks`・`video` / `image` を外して未実施に戻し、[test-run](/.claude/skills/test-run/SKILL.md) で行い直す
- ケースの中身(`title`・`given`・`steps`・`expect`)を直す時は、この形にしない(新しいフォルダを作る)

## 手順

1. **何が変わったか**を確かめる(レビューの指摘の中身、直した差分)。推測で決めない。前の正本の `source.commit` から今までの差分を見る

```bash
git diff <前の正本の source.commit>..HEAD --stat
git diff <前の正本の source.commit>..HEAD
```

2. **やり直しが要る項目を選ぶ**。次のどれかに当たるものだけ。選んだわけを1行ずつ控える
   - 直した動き・画面・出力そのものを確かめている項目
   - 直したコードを共有するほかの用途・ほかの画面を確かめている回帰の項目
   - 期待する結果・前提・手順を直した項目(直した中身で行い直さないと判定できない)
   - 前の結果が `ng` / `partial` で、直したことで結果が変わりうる項目
   - 迷うものは、**ユーザーに聞く**(外すと見落とし、付けすぎると実施する人の負担になる)
3. ケースの中身を直す指摘なら、作業フォルダの下書き(`cases/<kind>.json`)の該当の項目を、**同じ id のまま**直す(`test-cases/reference/writing.md` に従う)。受け入れの項目が設計の `acceptance.md` から作られている時(id が `AC01` など)は、`acceptance.md` の行を同じ ID のまま直す(設計の文書を直すので、`design/reference/feedback-from-impl.md` に沿う)。足す項目は節の末尾に足し、`order.json` に入れる。直したら `check-cases.mjs <作業フォルダ>` で確かめる

4. `cases/plan.json` の `source.commit` を、これから確かめるコミットにする
5. 新しいフォルダを作る。前のフォルダの結果を、やり直さない項目にだけ写す(この手順に固有の引数は `--results-from` と `--redo`)

```bash
node "<dev-workbench>/.claude/skills/test-cases/scripts/build-manifest.mjs" <作業フォルダ> --trail \
  --out <作業フォルダ>/evidence/<今日の日付>-<内容> \
  --results-from <作業フォルダ>/evidence/<前のフォルダ> \
  --redo <id>,<id>
```

   - `--redo` の項目は未実施になる。それ以外で前に結果のあった項目は、`result`・`checks`・`note`・`video` / `image` と、そのファイルが写る
   - 項目ごとの添付(`title` が項目の id で始まるもの)は、やり直す項目のものを写さない。それ以外の添付は写る
   - **中身が前と変わった項目を `--redo` に入れ忘れると、止まる**(直した項目の前の結果を、そのまま引き継がないため)。出た id を `--redo` に足す
   - 見せ方だけの違い(★ `review`・正常系と異常系 `scenario`・流れ `flow`)は、中身が変わったことに数えない。前の結果をそのまま引き継ぐ
   - 新しい正本の `notes` に、どのフォルダから何件引き継ぎ、どれをやり直すかが1行で入る。引き継いだ項目を確かめたコミット・環境は、前のフォルダの `notes` にある
   - `<内容>` は前と同じものに `-retest` などを付ける(例: `2026-11-25-pr45-retest`)。同じ日に2回作るなら `-retest2`
6. 新しいフォルダを `check-manifest.mjs` と `check-cases.mjs … --manifest` で確かめる(コマンドは `test-cases/reference/format.md`「正本と証跡を作る」)

7. ユーザーに返す: **やり直す項目の一覧(id とわけ)**、結果を引き継いだ項目の数、足した・行わない項目にした項目、新しいフォルダのビューアのURL(作り方は [docs/workspace.md](/docs/workspace.md) の「ビューアで開く」)。やり直す項目を Claude が行うかは、ユーザーに聞く(行うなら [test-run](/.claude/skills/test-run/SKILL.md))

## 気をつけること

- 前のフォルダに結果があるのに、正本を `--force` で上書きしない(結果が消える)
- やり直しをくり返す時は、**一番新しいフォルダ**を `--results-from` に渡す

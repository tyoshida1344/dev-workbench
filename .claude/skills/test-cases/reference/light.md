# ライト版の設計から作る

読む時: `test-cases` の振り分けで、ライト版の設計(作業フォルダの `index.md` に `進め方: ライト版`)から作る時

`test-cases/reference/flow.md` の流れを通さず、`acceptance.md` から正本を作る。サブエージェントは呼ばない。`test-cases/SKILL.md` の「一番大事な決まり」と「ゴール」はそのまま守る。

1. 差分・イシュー・設計を読む(`test-cases/reference/flow.md` 1節のコマンド)
2. `cases/plan.json` を、ひな形の `plan.json` から `title`・`source`・`notes` だけで書く(`requirements` と `attachments` は書かない。`00-cases.md` と `order.json` は作らない)
3. 補う項目: AC で確かめきれないもの(差分の分岐で画面から見えるもの・境界の値、変えた共通の処理を使うほかの画面)があれば、親が1人で種別ごとの下書き(`unit.json`・`integration.json`・`regression.json`)に書く。書き方は `test-cases/reference/format.md`・`writing.md`、観点は `perspectives.md`。準備が要れば `setup.json`・`cleanup.json` を書く
4. `check-cases.mjs <作業フォルダ>` を通す
5. レビュー: 親が、テストケースのレビュー([review/SKILL.md](/.claude/skills/test-cases/review/SKILL.md))の観点とゴールの見直し(5つ)で見直し、直す
6. `build-manifest.mjs <作業フォルダ> --out <作業フォルダ>/evidence/<YYYY-MM-DD>-<内容>` で正本を作り、`check-manifest.mjs` を通す(コマンドは `test-cases/reference/format.md`「正本と証跡を作る」)。節は 準備 → 単体 → 結合 → 回帰 → 受け入れ → 後始末 の順に並ぶ
7. `test-cases/reference/flow.md` 8節のとおりに渡す。件数と、項目にしなかった自動の AC を報告する

# 記録の仕方

読む時: `test-run` の振り分けで、テストの結果を正本の `manifest.json` に書く時(受入確認のまとめ `test-run/evidence/` からも)

正本の**同じ項目**に書き足す。欄の意味は [docs/evidence-manifest.md](/docs/evidence-manifest.md)(**書く前に読む**)。項目の中身(`title`・`given`・`steps`・`expect`・`basis` など)は変えない。

## 項目ごとに

| 結果 | 書くこと |
|---|---|
| 期待する結果をすべて満たした | `"result": "ok"`、`checks` に照らした値(`○ 一覧の1行目: ひとつめ`)、`image` か `video` |
| 1つでも満たさない | `"result": "ng"`、`checks` の該当の行を `×` にして実際の値、`note` にどの期待する結果がどう違ったか |
| 一部だけ確かめられた | `"result": "partial"`、確かめられなかった行を `△` にし、`note` にわけ |
| 行えない・飛ばした | `result` を書かない。`note` に「実施できない: …」「飛ばした: …」(`test-run/SKILL.md` の「行えない項目」) |

- `checks` には、**実際に出た値**を、照らした期待する結果ごとに1行で書く(`一覧: ["ひとつめ"]`。「正しく表示される」とは書かない)。行頭に `○`(期待どおり)/ `△`(一部)/ `×`(期待どおりでない)
- 画像の項目は `checks` が唯一の手がかりなので、**画面のどこを見て○にしたか**と、画像だけでは分からない値(入った文字数、欄の上限など)も書く
- **確かめた力が弱い合格は、`note` に書いて報告する**(実例:「初めの設定に戻す」の前と後で名前が同じで、戻ったかを見分けられない)。直し方(手順を足すなど)を提案し、了承されたら [やり直し(`test-run/retest/`)](/.claude/skills/test-run/retest/SKILL.md) で直してから行い直す

## 全体に

- `recordedAt` に行った日(`YYYY-MM-DD`)、`source.commit` に確かめたコミット
- `notes` に、行った回を1行で足す: `実施 <日付>(<誰が: Claude(手立て)>、<環境: 手元 localhost:3000 など>、<アカウント>、<グループ>): <補足>`。日を分けたら回ごとに1行。グループごとにコミットが違えば、どの項目をどのコミットで確かめたかも書く
- `summary` を数え直す(数え方は [docs/evidence-manifest.md](/docs/evidence-manifest.md) の「テストケースとして書く」)

## 書いたら

`check-manifest.mjs <正本のフォルダ>`(ファイル名・`summary` の数)と `check-cases.mjs <作業フォルダ> --manifest <正本のフォルダ>`(項目の中身を変えていないか。テストケースから作った正本の時)で確かめ、エラーを直す(コマンドは `test-cases/reference/format.md`「正本と証跡を作る」)。そのうえで `test-run/reference/capture.md` の「渡す前に、見る人の目で見る」で、撮ったものを項目ごとに開いて確かめる。

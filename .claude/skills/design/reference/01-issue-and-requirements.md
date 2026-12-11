# フェーズ1: イシューの確認と要件の整理

読む時: `design/SKILL.md` の「進め方」でフェーズ1に入る時(ライト版は段に入る時)。`<作業フォルダ>` と全フェーズ共通の決まりは `design/SKILL.md`。

## 入力
- イシュー番号(どのリポジトリか分からなければ、末尾の「例外のケース」)

## 手順
1. `gh issue view <番号> --comments` で本文とコメントを読む(リポジトリは cwd の git remote から。別のリポジトリなら `-R <owner>/<repo>`)。リンクされたPR(`gh pr view <番号> --comments`)・イシューも読む
2. 中身を「決まったこと」と「未決」に分け、`<作業フォルダ>/index.md` を作る(書いた人の意見と、合意した事項を混同しない)。未決は `QA.md` に起こす(書式は [questions.md](/.claude/skills/design/reference/questions.md))
3. 要件を「何を」「誰が」「なぜ」で、**イシューに書かれた事実** と **自分の解釈** を分けて `search/NN_requirements.md` に書く
4. 下の表で、考慮すべき観点の要否を判定する

## 考慮すべき観点の要否の判定
イシューの変更に関係するものだけを選び、**要らないものは何も書かない**。関係すると判定したものは、その reference を読んでから後のフェーズで使う。

| 観点 | 関係すると判定する条件 | 読む reference |
|------|------------------------|----------------|
| 権限 | 利用者の種類(ロール)によって、できること・見えるものが変わる | [permission.md](/.claude/skills/design/reference/viewpoints/permission.md) |
| データ移行 | テーブルや列、データの持ち方を変える。マスタ・設定・初期データを足す・変える・消す | [data-migration.md](/.claude/skills/design/reference/viewpoints/data-migration.md) |
| API と画面の責務 | 入力の検証・計算・表示を、API(サーバー)と画面のどちらに置くかが論点になる | [api-ui-responsibility.md](/.claude/skills/design/reference/viewpoints/api-ui-responsibility.md) |
| UI | 画面を足す、または表示を変える | [ui.md](/.claude/skills/design/reference/viewpoints/ui.md) |
| 詰め漏れ | 判定せず常に適用する(フェーズ4・5 で書く時と、設計のレビューで使う) | [completeness.md](/.claude/skills/design/reference/viewpoints/completeness.md) |

この表は例。プロジェクトで繰り返し出てくる観点(外部サービスとの連携、通知、履歴や有効期間を持つデータ、性能など)があれば、行と reference を足して使う。

判定の結果は、`search/NN_requirements.md` の末尾に「適用する観点: …(無ければ『なし』)」と1行で書く。
**既存データへの影響・後方互換は、判定せず常に適用する**([existing-data.md](/.claude/skills/design/reference/viewpoints/existing-data.md) を読む。フェーズ3・4 で扱う)。

## 成果物
- `<作業フォルダ>/index.md`: イシューの概要(タイトル・リポジトリ・URL・ラベル)、リンクされたPR・イシュー、決まったこと / 未決(出どころのコメントを示す)だけ。進み具合・ファイルの一覧・コミットのSHAは書かない。イシューに書かれた事実だけを書き、自分の解釈は `search/` に書く
- `<作業フォルダ>/search/NN_requirements.md`(NN は search/ の中で作った順の連番)

## 完了条件
- [ ] 本文・すべてのコメント・リンク先を読んだ
- [ ] `index.md` に、決まったこと / 未決を分けて書いた。推し量って書いたところが無い
- [ ] 要件に、何を・誰が・なぜがあり、事実と解釈が分かれている
- [ ] 観点の要否の判定が書かれている(要らないものは本文に出てこない)
- [ ] 関係すると判定した reference と、existing-data.md を読んだ

## 例外のケース

次のどれかにあてはまったら、自分で判断せず、**その都度ユーザーに聞く**。確かめた事実(どのイシュー・どのコメントか)と、考えられる選択肢を添える。

- リポジトリが分からない(cwd の git remote から決められない、または cwd とは別のリポジトリのイシューかもしれない)
- 複数のリポジトリに関連するイシューがあり、どれを主にするか決められない
- コメントが多く、方針が途中で変わっていて、どれが最新の合意か判断できない

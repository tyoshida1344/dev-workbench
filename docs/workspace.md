# 作業フォルダ(設計・テストケース・エビデンスの置き場)

設計・テストケース・エビデンスは、**開発しているリポジトリにも、このリポジトリにも置かない。** 手元に書いて Googleドライブに置き、ビューアでURLを指して読む。

**スキルが作業フォルダとビューアのURLを決める時は、この文書だけに従う。** 各スキルには、ここに書いたことを書き直さない。

## 置き場

1つのイシュー(または1つのテーマ)につき手元に1つ作り、Driveにも同じ形で置くフォルダを**作業フォルダ**と呼ぶ(下の「Driveへの置き方」)。

```
$DEV_WORKBENCH_DOCS/                 作業の置き場(下の「環境変数」)
  <リポジトリ名>/
    <イシュー番号>/                   作業フォルダ
      index.md                       イシューの概要とリンク
      QA.md                          未決(ある間だけ)
      spec.md                        最終仕様
      acceptance.md                  受け入れ基準
      impl.md                        実装の方針・計画
      test.md                        テストの方針・計画
      search/  spec/  impl/  test/   話題ごとの下書き(NN_<slug>.md)
      images/                        画面イメージ(spec.md などから相対パスで埋め込む)
      cases/                         テストケースの下書き(種別ごとのJSON)
      evidence/
        <YYYY-MM-DD>-<内容>/         1回のテスト。manifest.json と動画・画像・テキスト
```

- 設計の Markdown の決まりは [design-folder.md](/docs/design-folder.md)
- テストケースとエビデンスは、どちらも `manifest.json`([evidence-manifest.md](/docs/evidence-manifest.md))。
  テストケースを作った時点では `result` の無い(未実施の)項目で、テストを行うと結果と動画・画像が付く

## 作業フォルダを決める

設計・テストケース・テストの実施が、同じイシューで同じフォルダを使えるよう、次の決め方にそろえる。

| 部分 | 決め方 |
|---|---|
| `<リポジトリ名>` | **イシューのあるリポジトリ**の名前(`owner/` は付けない)。イシューが今のリポジトリ(cwd)のものなら `gh repo view --json name -q .name`。別のリポジトリのイシュー(`gh issue view <番号> -R <owner>/<name>` で読んだもの)なら、その `<name>`。イシューの無い作業(PR だけ、テーマ)は cwd のリポジトリ |
| `<イシュー番号>` | イシューの番号。ユーザーの指示・ブランチ名(`issues/<番号>` など)・PR やイシューの URL から取る。**分からなければ推し量らずに聞く**。イシューの無い作業は、英小文字とハイフンの名前(例: `load-config-options`) |
| 作り直す時 | 元を残して `<イシュー番号>_2`、`_3`… を新しく作る(元は書き換えない)。どこまで作り直すか(全体か、一部の再テストか)はユーザーに聞く。同じ PR の中で一部の項目をやり直すだけなら作り直さず、同じ正本のフォルダで `test-run/retest/` を使う |

決めた作業フォルダの絶対パスを、サブエージェントにはそのまま渡す(サブエージェントは環境変数を読めないことがある)。

## 環境変数

| 環境変数 | 中身 |
|---|---|
| `DEV_WORKBENCH_DOCS` | 手元の作業の置き場。スキルはここに書く。同期を使う PC は Google ドライブ パソコン版の同期フォルダの中、使わない PC は手元の好きなフォルダ |
| `DEV_WORKBENCH_DRIVE_FOLDER` | (任意)Drive の基準フォルダの ID。**あれば、Claude in Chrome で Drive に上げる。無ければ、同期に任せる**(下の「Driveへの置き方」)。同期フォルダの中を `DEV_WORKBENCH_DOCS` にした PC では書かない(二重に上がる) |

- ユーザーの設定(`~/.claude/settings.json` の `env`)に置く。手順は [README.md](/README.md) の「使い始める」
- 使う前に `echo "$DEV_WORKBENCH_DOCS" "$DEV_WORKBENCH_DRIVE_FOLDER"` で確かめる。**`DEV_WORKBENCH_DOCS` が空なら止めて、ユーザーに場所を聞く。** 推し量って作らない。リポジトリの中や、ほかの場所に代わりに作らない

```
DEV_WORKBENCH_DOCS = G:\マイドライブ\dev-docs         (Windows で同期を使う例)
DEV_WORKBENCH_DOCS = ~/Google Drive/My Drive/dev-docs  (macOS で同期を使う例)
DEV_WORKBENCH_DOCS = C:\Users\<名前>\dev-docs          (同期を使わず、Chrome で上げる例)
DEV_WORKBENCH_DRIVE_FOLDER = 12iXVido-...              (Chrome で上げる時の基準フォルダの ID)
```

## dev-workbench の場所

スキル・`docs/`・`scripts/`・`.claude/skills/config.json` は、dev-workbench の中から読む。その場所を `<dev-workbench>` と書く。

- 入口の `SKILL.md` に、`${CLAUDE_SKILL_DIR}/../../..` として書いてある。Claude Code がスキルを読み込む時に、そのスキルのフォルダの絶対パスに置き換える。プラグインとして入れた時はその写し(`~/.claude/plugins/` の下)、このリポジトリの中ではこのリポジトリを指す
- 中の手順・`docs/`・コマンドの中の `<dev-workbench>` は、入口で分かった絶対パスに置き換えて使う(中の手順は Read で読むので、`${...}` は置き換わらない)
- サブエージェントには、絶対パスにして渡す
- スキル・`docs/` の中の Markdown のリンクは `/` で始まる(`[docs/workspace.md](/docs/workspace.md)`)。この `/` は `<dev-workbench>` のことなので、`<dev-workbench>/docs/workspace.md` を読む
- プラグインとして入れた時は、スキルとサブエージェントの名前の前に `dev-workbench:` が付く。手順の中で `review`・`test-run`・`test-cases-unit` などと書いた名前は、`dev-workbench:review` のように付けて呼ぶ(このリポジトリの中で、プロジェクトのスキルとして読まれた時のスキルは付けない)

## Driveへの置き方

スキルは、いつも手元の作業フォルダ(`$DEV_WORKBENCH_DOCS/<リポジトリ名>/<イシュー番号>/`)にファイルとして書く。Drive へは、次のどちらかで置く。

| PC | 置き方 |
|---|---|
| `DEV_WORKBENCH_DRIVE_FOLDER` が無い | 同期に任せる。`DEV_WORKBENCH_DOCS` が同期フォルダの中なので、書けば同期が Drive へ上げる |
| `DEV_WORKBENCH_DRIVE_FOLDER` がある | Claude in Chrome で上げる(下の「Chrome で上げる」) |

- Drive の側も手元と同じ形にする: `<基準フォルダ>/<リポジトリ名>/<イシュー番号>/…`(`evidence/<YYYY-MM-DD>-<内容>/`・`search/` などの下のフォルダも同じ名前)。同期の時は、`DEV_WORKBENCH_DOCS` が基準フォルダにあたる
- DriveのAPIやコネクタでファイルの中身を送らない(大きなファイルで多くのトークンを使う)
- Drive から手元へは読み戻さない。1つのイシューは1台の PC で進める
- 見せる相手は、基準フォルダかリポジトリのフォルダの共有設定で決める。作業フォルダごとに「リンクを知っている全員」の共有を足さない
- **ビューアのURLを渡す前に、Drive のフォルダにファイルが揃ったことを確かめる**(同期なら同期が終わったこと、Chrome ならその区切りの分を上げ終えたこと)
- **一度上げたフォルダは、同じフォルダに上げ直す。** 新しいフォルダを作り直さない(フォルダの ID が変わり、渡したビューアのURLが開けなくなる)。同じ名前のファイルは置き換え、手元で消したファイル(再テストで要らなくなったもの)は Drive でもゴミ箱に移して、手元と同じ中身にする。同期の時は同期がそうする

### Chrome で上げる

- **上げる時機**: 区切りごと。ビューアのURLを渡す前と、その作業(設計で止まる所・テストケース作り・テストの実施)を終える前。書くたびには上げない。設計はフェーズの間で止まらずに続けるので、止まる所でまとめて上げる(`design/SKILL.md` の「進め方」)
- **上げるもの**: その区切りで書いた・変えたファイル(例: テストを行い終えたら `evidence/<YYYY-MM-DD>-<内容>/` のファイルすべて、再テストなら `manifest.json` と撮り直したファイル)。前に上げた同じ名前のファイルは「既存のものを置き換える」で上げ、再テストで消したファイルは Drive でもゴミ箱に移す
- **Claude in Chrome が使えない時は止めて、ユーザーに聞く。** コネクタやほかの方法で代わりに上げない

手順は [drive-upload-chrome.md](/docs/drive-upload-chrome.md)。

## ビューアで開く

| 見るもの | URL |
|---|---|
| 設計 | `<site>design/?folder=<作業フォルダのID>` |
| テストケース・エビデンス | `<site>evidence/?folder=<evidence の下の正本のフォルダのID>` |

- URL を作る前に、上の「Driveへの置き方」で Drive に揃える
- `<site>` は `<dev-workbench>/.claude/skills/config.json` の `site`(末尾は `/`)。読めなければユーザーに聞く。人に向けた説明では [README.md](/README.md) の先頭の1行が公開先
- `<ID>` は、DriveのフォルダのURL `https://drive.google.com/drive/folders/<ID>` の `<ID>`。Chrome で上げた時は、そのフォルダの URL から取る。同期の時は、Drive のコネクタがあればフォルダの名前で探し、親フォルダ(`<リポジトリ名>` など)も合っていることを確かめて取る。無ければユーザーにフォルダのURLを聞く
- 設計のビューアは、作業フォルダの `evidence/` の下にあるフォルダを一覧に出し、そこからエビデンスビューアへ移れる
- エビデンスビューアのURLは、同じ PR(同じイシュー)の中では変わらない。再テストも同じ正本のフォルダで行う(`test-run/retest/`)ので、PR に貼った URL を差し替えない

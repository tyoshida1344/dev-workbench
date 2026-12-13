# Claude in Chrome で Drive に上げる手順

読む時: [workspace.md](/docs/workspace.md) の「Chrome で上げる」で、上げる時

使う道具は Claude in Chrome の `navigate`・`computer`・`find`・`javascript_tool`・`file_upload`。

1. 新しいタブで `https://drive.google.com/drive/folders/<ID>` を開く(`<ID>` は、workspace.md の「環境変数」の `echo` で得た `DEV_WORKBENCH_DRIVE_FOLDER` の値。URL の欄では環境変数は展開されない)。ログインの画面になったら、ユーザーにログインを頼んで待つ
2. `<リポジトリ名>` → `<イシュー番号>` → その下のフォルダの順に、ダブルクリックで開いていく。無いフォルダは「新規」→「新しいフォルダ」で、手元と同じ名前で作ってから開く
3. 上げる先のフォルダを開いたら、ファイルを渡す(Drive の「ファイルのアップロード」は OS のファイル選択の画面を開き、操作できないので使わない)
   - `javascript_tool` で、ページに一時的な入力を足す: `<input type="file" multiple id="cw-up">`
   - `find` でその入力(`file-input`)の ref を取り、`file_upload` に ref と手元のファイルの絶対パスを渡す(1回に 10MB 未満。超える時は何回かに分ける)
   - `javascript_tool` で、入力の files を `DataTransfer` に入れ、フォルダの一覧の場所(フォルダが空なら「Drop files here」の領域、ファイルがあれば一覧の行のある所。`document.elementFromPoint` で画面の中ほどの要素を取ってよい)に `dragenter`・`dragover`・`drop` を送る。送ったら、足した入力を消し、`document` に `dragleave` を送る(送らないと「ここにドロップ」の表示が残る)
4. 同じ名前のファイルがあると「アップロード オプション」(Upload options)が出る。**置き換える**(「既存のアイテムを置き換える」/ Replace existing items。初めから選ばれている)のまま「アップロード」を押す。前の中身は Drive の版の履歴に残る。別のファイルとして残すと、ビューアが古い方を読むことがある
5. 手元で消したファイル(再テストの `build-manifest.mjs` が「消したファイル」と出したもの)が Drive の一覧にあれば、選んで右クリック →「ゴミ箱に移動」で消す(完全には削除しない)
6. 「アップロード完了」の件数と、一覧のファイル名が手元と揃っていること(手元に無いファイルが残っていないことも)を確かめる。揃わない・失敗と出た時は、同じ操作を繰り返さず、止めてユーザーに聞く
7. 上げるフォルダがいくつもある時(設計の直下の文書と `spec/`・`images/` など)は、フォルダごとに 2〜6 を繰り返す
8. フォルダの ID は、開いているフォルダの URL(`…/folders/<ID>`)から取る
9. 開いたタブを閉じる

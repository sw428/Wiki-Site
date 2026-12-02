# アクセス解析の設置と確認

## 現在の実装

- コンテナIDは `GTM-MHTPSCW9`。以前のコンテナは読み込まない。
- Googleの現行公式設置例（非同期の `gtm.js` と `gtag('js', new Date())`）を、訪問者の同意後に一度だけ実行する。
- 現行の公式例では旧版の `noscript` iframeは不要。同意を確認できないJavaScript無効時もGoogleへ送信しない。
- VitePressの共通head・テーマで全ページを対象にする。初回表示と遷移完了後の `wiki_page_view` を一つの送信経路にし、同じURLの連続通知、クエリ・ハッシュだけの変更は数えない。別ページから戻った場合は新しい閲覧として数える。
- 計測URLからクエリとハッシュを除き、外部参照元はオリジンだけにする。暗記の回答・履歴、フォーム値、利用者IDは独自イベントに含めない。
- 同意前・拒否時はGTMを読み込まない。同意の選択だけを `wiki-site-analytics-consent-v1` に保存する。保存が拒否されてもサイトは利用できる。
- 画面の「アクセス解析の設定」で選択を変更できる。許可の取り消し時は再読み込みして、読み込まれたタグを停止する。既に送信済みのデータやGoogle側の保存データを削除する操作ではない。
- 広告関連の同意は拒否、Google Signalsと広告パーソナライズは無効にする。開発サーバーでは読み込まない。
- Wiki原本・同期処理・公開対象・URL構造は変更しない。

## GTM・GA4管理画面で残っている設定

2026-12-02時点で、GA4の測定IDとGTM内のタグ設定は未確認。サイトへのGTM設置と、GA4での計測開始は別の工程となる。

1. GA4で対象サイトのウェブデータストリームを作成・確認し、`G-` で始まる測定IDを取得する。
2. GTMの `GTM-MHTPSCW9` に「Googleタグ」を一つ作る。タグIDに測定IDを設定し、トリガーは「Initialization - All Pages」とする。同意後にコンテナが読み込まれたときだけ起動する。
3. Googleタグの設定パラメータに `send_page_view: false`、`allow_google_signals: false`、`allow_ad_personalization_signals: false` を明示する。自動の初回ページビューは送らない。
4. データレイヤー変数 `page_location`・`page_title`・`page_referrer` をバージョン2で作成する。
5. カスタムイベントトリガーを作り、イベント名を完全一致で `wiki_page_view` にする。
6. 「Google Analytics: GA4イベント」タグを一つ作り、同じ測定ID、イベント名 `page_view` を設定する。上記3変数を同名のイベントパラメータへ設定し、トリガーは上記のカスタムイベントだけにする。
7. GA4の拡張計測で、ページビューの「ブラウザの履歴イベントに基づくページの変更」を無効にする。ページ閲覧だけを収集する場合は、スクロール・離脱クリック・サイト内検索・フォームなど他の拡張計測も無効にする。
8. 別の全ページ用 `page_view` タグや履歴変更トリガーを併用しない。既存タグがある場合は、GTMのプレビューで重複がないことを確認する。
9. 同意APIを扱う追加タグにはGTMのConsent APIを使い、広告タグや独自HTMLタグを今回の用途へ追加しない。サイト側の取り消し処理は再読み込みで停止し、同意更新コマンドだけには依存しない。
10. プレビューで確認してからGTMを公開する。GTMへの公開操作はサイトのGitプッシュとは別に行う。

## 導入後の確認

- 未選択と「許可しない」で、Networkに `googletagmanager.com`・`google-analytics.com` への通信が出ないこと。
- 「許可する」で新コンテナのスクリプトが一度だけ読み込まれること。古いコンテナと直接設置のGAタグが同時にないこと。
- トップ、記事、暗記ページ、戻る・進むを操作し、各閲覧につき `wiki_page_view` が一つだけ増えること。目次のハッシュ変更、同じページへの再通知では増えないこと。
- 送信先URL・タイトル・直前のページが遷移後の表示に一致し、クエリ・ハッシュ・暗記履歴が含まれないこと。
- 許可を取り消すと再読み込みされ、以後Googleへの通信が止まること。別タブでの取り消しも反映されること。
- GTMのプレビューでは `wiki_page_view` 一件に対してGA4イベントタグが一回だけ発火すること。
- GA4 DebugViewで `page_view` を確認する。管理画面の設定・実際の受信を確認するまでは「計測確認済み」と扱わない。

## 参照

- [Google公式の現行設置方法](https://support.google.com/tagmanager/answer/14847097?hl=en)
- [基本同意モード](https://developers.google.com/tag-platform/security/concepts/consent-mode)
- [手動ページビューの重複防止](https://developers.google.com/analytics/devguides/collection/ga4/views?client_type=gtm)
- [VitePress 1.6.4のページ遷移フック](https://vuejs.github.io/vitepress/v1/reference/runtime-api)

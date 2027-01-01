# はなこよみ

その日の花粉の種類と量、つらさ、コーデを残し、去年の同じ日を見て服を選べる日記アプリです。
毎日の入力は、顔を左右になぞって「つらさ」を選び、コーデを撮るだけです。花粉の量と天気は自動で入ります。

**アプリ: https://ai-deliv-usagi.github.io/hanakoyomi/**

## 使い方

スマホで開き、ホーム画面に追加してから使います。

- iPhone: Safariの共有ボタン →「ホーム画面に追加」
- Android: Chromeのメニュー →「ホーム画面に追加」

記録と写真は、使っている端末のブラウザの中だけに保存されます。端末間の同期はありません。
iPhoneではSafariとホーム画面のアプリで保存場所が分かれるため、**ホーム画面に追加してから記録を始めてください**。
ブラウザのデータを消すと記録も消えるので、「設定」→「バックアップ」でときどき書き出してください。

## 開発

TypeScript + React のPWAです。Node.js 22 以降を使います。

```sh
npm install
npm run dev
npm test
npm run build
```

`main` を更新すると、テストのあとGitHub Pagesへ自動で公開されます（`.github/workflows/pages.yml`）。

## 作りの要点

- 記録と写真はブラウザ内のIndexedDBに保存します（[Dexie](https://dexie.org/)、`src/data/db.ts`）。
- 入力すると自動で保存されます。保存ボタンはありません。
- バックアップは形式3です。以前の版が書き出した形式1・2も読み込めます（`src/data/backup.ts`）。
- 以前の版の記録は、開いたときに新しい形へ移します。つらさは4段階に置き換え、薬・細かい症状・上着の素材などは「ひとこと」の末尾に残します（`src/data/legacy.ts`）。
- カレンダーの「シェア」は、月の顔の画像と短い文を端末の中で作り、見本を見せてから、利用者の操作で共有画面へ渡します。コーデ写真は選んだときだけ入ります（`src/data/shareImage.ts`）。
- 花粉の量は[ウェザーニュースのポールンロボ](https://wxtech.weathernews.com/products/data/services/opendata-pollen/)の実測値です（例年1〜2月から7月ごろまで）。営利目的やインターネットでの成果物の公開には、提供元への問い合わせが必要です。
- 実測値は種類を区別しないので、種類は時期と地域から推定し、手で直せるようにしています（`src/data/pollen.ts`）。
- 市区町村の座標は [code4fukui/localgovjp](https://github.com/code4fukui/localgovjp)（CC0）を使っています。
- 天気は [Open-Meteo](https://open-meteo.com/)（非商用は無料、CC BY 4.0）から取得します。外部に送るのは、選んだ市区町村（天気は役所の位置の座標）と日付だけです。

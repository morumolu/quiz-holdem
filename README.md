# Quiz Hold'em

Texas Hold'em スタイルのヒントクイズゲーム

## ファイル構成

```
hint-poker/
├── index.html              # メインHTML
├── css/style.css           # スタイル
├── js/
│   ├── i18n.js             # 翻訳データ・言語切り替え
│   └── game.js             # ゲームロジック・描画
├── data/
│   ├── questions.json      # 通常クイズ（24問）
│   ├── animals.json        # 動物クイズ（24問）
│   └── movies.json         # 映画クイズ（25問）
├── netlify/
│   └── functions/
│       └── judge.js        # APIプロキシ（Netlify Function）
├── netlify.toml            # Netlify設定
├── package.json
├── .env.example            # 環境変数のテンプレート
└── .gitignore
```

---

## ローカルで動かす

### 1. 必要なもの

- [Node.js](https://nodejs.org/) (v18以上)
- Anthropic APIキー（[console.anthropic.com](https://console.anthropic.com) で取得）

### 2. セットアップ

```bash
# リポジトリに入る
cd hint-poker

# 依存関係をインストール
npm install

# .env ファイルを作成
cp .env.example .env
```

### 3. .env にAPIキーを設定

`.env` ファイルを開いて編集：

```
ANTHROPIC_API_KEY=sk-ant-あなたのAPIキー
```

### 4. 起動

```bash
npm run dev
```

ブラウザで `http://localhost:8888` を開く

> `netlify dev` が自動的に以下をやってくれます：
>
> - `data/*.json` を静的ファイルとして配信
> - `/api/judge` → `netlify/functions/judge.js` にルーティング
> - `.env` の環境変数を読み込み

---

## Netlify にデプロイする

### 初回

```bash
npm run deploy
```

または Netlify ダッシュボードで ZIP ファイルをドラッグ＆ドロップ。

### APIキーの設定（本番）

Netlify ダッシュボード →「Site configuration」→「Environment variables」

- Key: `ANTHROPIC_API_KEY`
- Value: あなたのAPIキー

---

## クイズデータを追加する

`data/` フォルダの JSON ファイルを編集するだけです。

### ヒントの構造

```json
{
  "answer": "映画タイトル",
  "hints": [
    [ {"w": 8, "t": "ヒントテキスト", "s": "♠"}, {"w": 7, "t": "別のヒント", "s": "♥"} ],
    ...
  ],
  "community": [
    {"w": 10, "t": "コミュニティカードのヒント", "s": "♣"},
    ...
  ]
}
```

| フィールド | 説明                           |
| ---------- | ------------------------------ |
| `w`        | 重要度（2〜14。14=A が最重要） |
| `t`        | ヒントテキスト                 |
| `s`        | スート記号（`♠` `♥` `♦` `♣`）  |

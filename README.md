# Quiz Hold'em

Texas Hold'em スタイルのヒントクイズゲーム。最大6人（人間 + CPU）でリアルタイム対戦できます。

## ファイル構成

```
quiz-holdem/
├── index.html                  # メインHTML
├── css/style.css               # スタイル
├── js/
│   ├── i18n.js                 # 翻訳データ・言語切り替え
│   ├── game.js                 # ゲームロジック・描画
│   └── multiplayer.js          # マルチプレイヤー層（Supabase連携）
├── data/
│   └── movies.json             # 映画クイズ
├── netlify/
│   └── functions/
│       └── judge.js            # APIプロキシ（Netlify Function）
├── scripts/
│   └── gen-config.js           # js/config.js を環境変数から生成するビルドスクリプト
├── supabase_migration.sql      # Supabase テーブル定義（初回のみ実行）
├── netlify.toml                # Netlify 設定（ビルドコマンド・リダイレクト）
├── package.json
├── .env.example                # 環境変数のテンプレート
└── .gitignore
```

---

## ローカルで動かす

### 1. 必要なもの

- [Node.js](https://nodejs.org/) (v18以上)
- Anthropic APIキー（[console.anthropic.com](https://console.anthropic.com) で取得）
- Supabase プロジェクト（マルチプレイヤーを使う場合）

### 2. セットアップ

```bash
# 依存関係をインストール
npm install

# .env ファイルを作成
cp .env.example .env
```

### 3. .env にキーを設定

`.env` ファイルを開いて編集：

```
ANTHROPIC_API_KEY=sk-ant-あなたのAPIキー

# マルチプレイヤーを使う場合
SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

### 4. config.js を生成

```bash
node scripts/gen-config.js
```

> `js/config.js` が生成されます（.gitignore 済み）。Supabase キーが未設定の場合は空で生成されます（シングルプレイヤーは動作します）。

### 5. 起動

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

### 環境変数の設定（本番）

Netlify ダッシュボード → Site configuration → Environment variables

| Key | 説明 |
|-----|------|
| `ANTHROPIC_API_KEY` | クイズ判定用 Anthropic APIキー |
| `SUPABASE_URL` | Supabase プロジェクト URL |
| `SUPABASE_ANON_KEY` | Supabase anon キー |

> デプロイ時に `node scripts/gen-config.js` が自動実行され、`js/config.js` が生成されます。

---

## マルチプレイヤーのセットアップ

### 1. Supabase プロジェクトを作成

[supabase.com](https://supabase.com) で新規プロジェクトを作成します。

### 2. テーブルを作成

Supabase ダッシュボード → SQL Editor で `supabase_migration.sql` の内容を実行します。

### 3. Realtime を有効化

Supabase ダッシュボード → Database → Replication で `rooms` と `room_players` テーブルの Realtime を ON にします。

> `supabase_migration.sql` の末尾の `ALTER PUBLICATION` コマンドで自動設定されますが、ダッシュボードで確認することを推奨します。

### 4. キーを設定

Supabase ダッシュボード → Settings → API から URL と anon キーを取得して `.env` に設定し、`node scripts/gen-config.js` を実行します。

---

## クイズデータを追加する

`data/movies.json` を編集するだけです。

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

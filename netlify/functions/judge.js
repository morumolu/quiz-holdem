// netlify/functions/judge.js
// Anthropic APIをサーバーサイドで呼び出すProxyファンクション
// APIキーは Netlify の環境変数 ANTHROPIC_API_KEY に設定する

export default async (req) => {
  // CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'API key not configured' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const body = await req.json();
    const { guess, answer } = body;

    if (!guess || !answer) {
      return new Response(
        JSON.stringify({ error: 'Missing guess or answer' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const prompt = `あなたはクイズの答え合わせをするAIです。以下のルールで「YES」か「NO」のみ答えてください。

正解: 「${answer}」
プレイヤーの回答: 「${guess}」

【正解とするケース】
- 完全一致
- 同義語・言い換え（例: 「自動車」と「車」）
- 漢字とひらがな・カタカナの違い（例: 「西表山猫」「西表ヤマネコ」「イリオモテヤマネコ」は同じ）
- 読み方の違い（漢字をそのまま読んだ場合と別の読み方）
- 一般的な略称・通称（例: 「冷蔵庫」と「冷蔵」）
- 英語と日本語が同じ意味（例: 「Cat」と「猫」）
- 表記揺れ・送り仮名の違い

【不正解とするケース】
- 上位概念すぎる（例: 正解「水筒」に対して「容器」）
- 明らかに別のもの
- 部分的にしか合っていない

「YES」または「NO」のみ答えてください。`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 5,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data = await response.json();
    const text = data.content?.[0]?.text || 'NO';
    const accepted = text.toUpperCase().includes('YES');

    return new Response(
      JSON.stringify({ accepted }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const config = {
  path: '/api/judge',
};

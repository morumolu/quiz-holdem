// i18n.js — 翻訳データと言語切り替え
// NOTE: must be loaded before game.js

function setLang(lang, btn) {
  currentLang = lang;
  document
    .querySelectorAll("#lang-ja,#lang-en")
    .forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  applySetupLang();
}
function applyI18n() {
  // Apply all data-i18n text content
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    const val = I18N[currentLang][key];
    if (val && typeof val === "string") el.textContent = val;
  });
  // Apply data-i18n-html (innerHTML)
  document.querySelectorAll("[data-i18n-html]").forEach((el) => {
    const key = el.dataset["i18nHtml"];
    const val = I18N[currentLang][key];
    if (val && typeof val === "string") el.innerHTML = val;
  });
  // Answer input placeholder
  const ai = document.getElementById("answer-input");
  if (ai) ai.placeholder = t("answerPlaceholder");
  // Btn-call text: update with current context if G exists
  if (typeof G !== "undefined" && G.players) {
    const toCall = G.currentBet - (G.players[0]?.bet || 0);
    const callBtn = document.getElementById("btn-call");
    if (callBtn) callBtn.textContent = `${t("btnCall")} ($${toCall})`;
  }
  // html lang attribute
  document.documentElement.lang = currentLang;
}
function applySetupLang() {
  applyI18n();
}
const I18N = {
  ja: {
    // Setup
    gameTitle: "Quiz Hold'em",
    setupSubtitle: "Hint Poker — Texas Hold'em Style",
    labelPlayers: "プレイヤー数 / Players",
    labelCpuDiff: "CPU強さ / CPU Difficulty",
    labelQuizDiff: "クイズ難易度 / Quiz Difficulty",
    labelQuizEasyDesc: "身近なもの",
    labelQuizMedDesc: "少し難しい",
    labelQuizHardDesc: "難問",
    labelChips: "スタートチップ / Starting Chips",
    labelLang: "言語 / Language",
    btnStart: "🃏 ゲームスタート",
    // Header
    btnSettings: "↩ 設定",
    // Controls
    btnFold: "Fold",
    btnCheck: "Check",
    btnCall: "Call",
    btnRaise: "Raise",
    yourTurn: "あなたのターン",
    theirTurn: (name) => `${name} のターン...`,
    answerLabel: "💡 暫定の答え / Your current answer",
    answerHint:
      "ショーダウンまで何度でも変更できます。自分以外が全員フォールドした場合は答えを明かしません。",
    answerPlaceholder: "例: タイタニック、アバター…",
    btnSetAnswer: "セット",
    answerSetMsg: (val) => `暫定: 「${val}」 — ショーダウンまで変更可能`,
    answerLocked: "🔒 ショーダウン中 — 答えは確定されました",
    // Phase labels
    phases: {
      preflop: "Pre-Flop",
      flop: "Flop",
      turn: "Turn",
      river: "River",
      showdown: "Showdown",
    },
    // Log messages
    logSB: (name, amt) => `${name} SB $${amt}`,
    logBB: (name, amt) => `${name} BB $${amt}`,
    logPreflop: "--- Pre-Flop ---",
    logPhase: (ph) => `--- ${ph} ---`,
    logFold: (name) => `${name} Fold`,
    logCheck: (name) => `${name} Check`,
    logCall: (name, amt) => `${name} コール $${amt}`,
    logRaise: (name, amt) => `${name} レイズ → $${amt}`,
    logShowdown: "--- ショーダウン ---",
    logNoCorrect: "正解者なし — ポットを均等分配",
    logCorrect: (name) => `🏆 ${name} 正解！`,
    logDraw: (names) => `引き分け！ ${names} — ポット分配`,
    logWon: (names, pot) => `${names} がポット $${pot} を獲得`,
    logRoundStart: (r) => `=== ラウンド ${r} 開始 ===`,
    logJudging: "AIが判定中...",
    logYourGuess: (g) => `あなたの暫定の答え: 「${g}」`,
    // Guess tags
    guessSet: (g) => `暫定: 「${g}」`,
    guessWin: (icon, g) => `${icon} 「${g}」`,
    guessNoAnswer: "未回答",
    // Modal
    modalRoundEnd: "Round End",
    modalFoldWin: (names) => `${names} が全員フォールドで獲得`,
    modalAnswer: (ans) => `正解: ${ans}`,
    modalPot: (pot, names) => `Pot $${pot} → ${names}`,
    modalNextRound: "次のラウンド",
    modalBackToSetup: "設定に戻る",
    modalShowdown: "Showdown Result",
    modalFoldList: (names) => `Fold: ${names}`,
    modalResultWin: "🏆 Win",
    modalResultDraw: "🔵 Draw",
    modalNoAnswer: "(未回答)",
    // Game over
    goIconWin: "🏆",
    goTitleWin: "Victory!",
    goSubWin: "全プレイヤーのチップを獲得しました！<br>おめでとうございます 🎉",
    goIconLose: "💸",
    goTitleLose: "Game Over",
    goSubLose: "チップが尽きました。<br>また挑戦してください！",
    goFinalRankings: "FINAL RANKINGS",
    goPlayAgain: "もう一度プレイ",
    // Player
    playerName: "あなた",
    folded: "Folded",
    // Ranking
    badgeLabels: {
      fold: "Fold",
      call: "Call",
      raise: "Raise",
      check: "Check",
      allin: "ALL-IN",
    },
    suitSpade: "監督",
    suitHeart: "出演者",
    suitDiamond: "興行収益",
    suitClub: "公開年",
  },
  en: {
    gameTitle: "Quiz Hold'em",
    setupSubtitle: "Hint Poker — Texas Hold'em Style",
    labelPlayers: "Players",
    labelCpuDiff: "CPU Difficulty",
    labelQuizDiff: "Quiz Difficulty",
    labelQuizEasyDesc: "Everyday items",
    labelQuizMedDesc: "Tricky",
    labelQuizHardDesc: "Expert",
    labelChips: "Starting Chips",
    labelLang: "Language",
    btnStart: "🃏 Start Game",
    btnSettings: "↩ Settings",
    btnFold: "Fold",
    btnCheck: "Check",
    btnCall: "Call",
    btnRaise: "Raise",
    yourTurn: "Your Turn",
    theirTurn: (name) => `${name}'s Turn...`,
    answerLabel: "💡 Your current answer",
    answerHint:
      "You can change your answer any time before Showdown. If everyone else folds, your answer stays secret.",
    answerPlaceholder: "e.g. Titanic, Avatar…",
    btnSetAnswer: "Set",
    answerSetMsg: (val) => `Answer set: "${val}" — changeable until Showdown`,
    answerLocked: "🔒 Showdown — answer is locked",
    phases: {
      preflop: "Pre-Flop",
      flop: "Flop",
      turn: "Turn",
      river: "River",
      showdown: "Showdown",
    },
    logSB: (name, amt) => `${name} SB $${amt}`,
    logBB: (name, amt) => `${name} BB $${amt}`,
    logPreflop: "--- Pre-Flop ---",
    logPhase: (ph) => `--- ${ph} ---`,
    logFold: (name) => `${name} Fold`,
    logCheck: (name) => `${name} Check`,
    logCall: (name, amt) => `${name} Call $${amt}`,
    logRaise: (name, amt) => `${name} Raise → $${amt}`,
    logShowdown: "--- Showdown ---",
    logNoCorrect: "No correct answer — pot split equally",
    logCorrect: (name) => `🏆 ${name} got it right!`,
    logDraw: (names) => `Draw! ${names} — pot split`,
    logWon: (names, pot) => `${names} won pot $${pot}`,
    logRoundStart: (r) => `=== Round ${r} Start ===`,
    logJudging: "AI judging...",
    logYourGuess: (g) => `Your answer: "${g}"`,
    guessSet: (g) => `Answer: "${g}"`,
    guessWin: (icon, g) => `${icon} "${g}"`,
    guessNoAnswer: "No answer",
    modalRoundEnd: "Round End",
    modalFoldWin: (names) => `${names} wins — everyone else folded`,
    modalAnswer: (ans) => `Answer: ${ans}`,
    modalPot: (pot, names) => `Pot $${pot} → ${names}`,
    modalNextRound: "Next Round",
    modalBackToSetup: "Settings",
    modalShowdown: "Showdown Result",
    modalFoldList: (names) => `Folded: ${names}`,
    modalResultWin: "🏆 Win",
    modalResultDraw: "🔵 Draw",
    modalNoAnswer: "(no answer)",
    goIconWin: "🏆",
    goTitleWin: "Victory!",
    goSubWin: "You took all the chips!<br>Congratulations 🎉",
    goIconLose: "💸",
    goTitleLose: "Game Over",
    goSubLose: "You ran out of chips.<br>Better luck next time!",
    goFinalRankings: "FINAL RANKINGS",
    goPlayAgain: "Play Again",
    playerName: "You",
    folded: "Folded",
    badgeLabels: {
      fold: "Fold",
      call: "Call",
      raise: "Raise",
      check: "Check",
      allin: "ALL-IN",
    },
    suitSpade: "Director",
    suitHeart: "Cast",
    suitDiamond: "Box Office",
    suitClub: "Release Year",
  },
};
let currentLang = "ja";
function t(key, ...args) {
  const val = I18N[currentLang][key];
  if (typeof val === "function") return val(...args);
  return val ?? I18N["ja"][key] ?? key;
}
// applyGameLang merged into applyI18n

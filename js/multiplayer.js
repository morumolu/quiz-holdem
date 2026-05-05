// multiplayer.js — Supabase-based real-time multiplayer layer
// Loaded after game.js. References game.js globals: G, setup, MP, mpMode, pickQuestion, etc.

// ── CLIENT ────────────────────────────────────────────────────────
// SUPABASE_URL and SUPABASE_ANON_KEY are injected by scripts/gen-config.js → js/config.js
const sb = supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);

// ── SESSION STATE ─────────────────────────────────────────────────
// Separate from G — tracks this client's multiplayer identity
const MP = {
  enabled: false,
  roomId: null, // 4-letter code
  playerId: null, // UUID for this client
  playerName: null,
  isHost: false,
  seatIndex: -1, // index into G.players for this client
  realtimeSub: null, // active Supabase Realtime channel
  lobbyInterval: null, // setInterval for lobby polling
  cpuScheduled: false, // guard against duplicate CPU scheduling
};

// ── UTILITIES ─────────────────────────────────────────────────────

function genUUID() {
  if (typeof crypto !== "undefined" && crypto.randomUUID)
    return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function genRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from(
    { length: 4 },
    () => chars[Math.floor(Math.random() * chars.length)],
  ).join("");
}

function mpShowScreen(id) {
  [
    "mode-select-screen",
    "lobby-screen",
    "waiting-room-screen",
    "setup-screen",
    "game-screen",
  ].forEach((sid) => {
    const el = document.getElementById(sid);
    if (!el) return;
    el.style.display =
      sid === id ? (sid === "game-screen" ? "block" : "flex") : "none";
  });
}

function mpShowError(elId, msg) {
  const el = document.getElementById(elId);
  if (!el) return;
  el.textContent = msg;
  el.style.display = msg ? "block" : "none";
}

// ── LOBBY TAB ─────────────────────────────────────────────────────

function showLobbyTab(tab) {
  document.getElementById("panel-create").style.display =
    tab === "create" ? "block" : "none";
  document.getElementById("panel-join").style.display =
    tab === "join" ? "block" : "none";
  document
    .getElementById("tab-create")
    .classList.toggle("active", tab === "create");
  document
    .getElementById("tab-join")
    .classList.toggle("active", tab === "join");
}

// ── ENTER MODES ───────────────────────────────────────────────────

function enterSinglePlayerMode() {
  mpMode = false;
  MP.enabled = false;
  mpShowScreen("setup-screen");
}

function enterMultiplayerMode() {
  mpShowScreen("lobby-screen");
  showLobbyTab("create");
}

// ── ROOM CREATION ─────────────────────────────────────────────────

async function mpCreateRoom(playerName, setupConfig) {
  const name = (playerName || "").trim();
  if (!name) {
    mpShowError("mp-create-error", "名前を入力してください");
    return;
  }
  mpShowError("mp-create-error", "");

  const roomId = genRoomCode();
  const hostId = genUUID();

  try {
    // Insert room
    const { error: roomErr } = await sb.from("rooms").insert({
      id: roomId,
      host_id: hostId,
      status: "waiting",
      game_state: null,
      guesses: {},
      setup: setupConfig,
    });
    if (roomErr) throw roomErr;

    // Insert host as first player
    const { error: playerErr } = await sb.from("room_players").insert({
      id: hostId,
      room_id: roomId,
      name: name,
      seat_index: null,
      is_host: true,
    });
    if (playerErr) throw playerErr;

    MP.roomId = roomId;
    MP.playerId = hostId;
    MP.playerName = name;
    MP.isHost = true;
    MP.enabled = true;

    showWaitingRoom();
  } catch (e) {
    mpShowError("mp-create-error", "ルームの作成に失敗しました: " + e.message);
  }
}

// ── ROOM JOIN ─────────────────────────────────────────────────────

async function mpJoinRoom(roomCode, playerName) {
  const code = (roomCode || "").trim().toUpperCase();
  const name = (playerName || "").trim();
  if (!code || code.length !== 4) {
    mpShowError("mp-join-error", "ルームコードを4文字で入力してください");
    return;
  }
  if (!name) {
    mpShowError("mp-join-error", "名前を入力してください");
    return;
  }
  mpShowError("mp-join-error", "");

  try {
    const { data: room, error: findErr } = await sb
      .from("rooms")
      .select("*")
      .eq("id", code)
      .single();
    if (findErr || !room) {
      mpShowError("mp-join-error", "ルームが見つかりません: " + code);
      return;
    }
    if (room.status !== "waiting") {
      mpShowError(
        "mp-join-error",
        "このルームはすでにゲーム中または終了しています",
      );
      return;
    }

    // Check seat count
    const { data: existing } = await sb
      .from("room_players")
      .select("id")
      .eq("room_id", code);
    if ((existing || []).length >= 6) {
      mpShowError("mp-join-error", "ルームが満員です (最大6人)");
      return;
    }

    const playerId = genUUID();
    const { error: joinErr } = await sb.from("room_players").insert({
      id: playerId,
      room_id: code,
      name: name,
      seat_index: null,
      is_host: false,
    });
    if (joinErr) throw joinErr;

    // Apply host's setup config to local setup object
    if (room.setup) Object.assign(setup, room.setup);

    MP.roomId = code;
    MP.playerId = playerId;
    MP.playerName = name;
    MP.isHost = false;
    MP.enabled = true;

    showWaitingRoom();
  } catch (e) {
    mpShowError("mp-join-error", "参加に失敗しました: " + e.message);
  }
}

// ── WAITING ROOM ─────────────────────────────────────────────────

function showWaitingRoom() {
  mpShowScreen("waiting-room-screen");
  document.getElementById("wr-room-code").textContent = MP.roomId;

  // Show/hide host controls vs guest message
  document.getElementById("wr-host-controls").style.display = MP.isHost
    ? "block"
    : "none";
  document.getElementById("wr-guest-msg").style.display = MP.isHost
    ? "none"
    : "block";

  mpPollLobby();
}

function mpRenderLobby(players) {
  const list = document.getElementById("wr-player-list");
  if (!list) return;
  list.innerHTML = players
    .map(
      (p) => `
    <div class="wr-player-row">
      <div class="wr-player-av" style="background:${p.is_host ? "rgba(201,168,76,0.2)" : "rgba(255,255,255,0.07)"};">
        ${p.name.substring(0, 2).toUpperCase()}
      </div>
      <span class="wr-player-name">${p.name}</span>
      ${p.is_host ? '<span class="wr-host-badge">HOST</span>' : ""}
      ${(p.id || "").startsWith("cpu-") ? '<span class="wr-cpu-badge">CPU</span>' : ""}
    </div>
  `,
    )
    .join("");

  if (MP.isHost) {
    const startBtn = document.getElementById("wr-btn-start");
    if (startBtn) startBtn.disabled = players.length < 2;
    const addBtn = document.getElementById("wr-btn-add-cpu");
    if (addBtn) addBtn.disabled = players.length >= 6;
  }
}

function mpPollLobby() {
  if (MP.lobbyInterval) clearInterval(MP.lobbyInterval);
  MP.lobbyInterval = setInterval(async () => {
    try {
      const { data: players } = await sb
        .from("room_players")
        .select("*")
        .eq("room_id", MP.roomId)
        .order("joined_at");
      if (players) mpRenderLobby(players);

      // Check if host started the game
      if (!MP.isHost) {
        const { data: room } = await sb
          .from("rooms")
          .select("status, game_state")
          .eq("id", MP.roomId)
          .single();
        if (room && room.status === "playing" && room.game_state) {
          clearInterval(MP.lobbyInterval);
          MP.lobbyInterval = null;
          await mpGuestEnterGame(room.game_state);
        }
      }
    } catch (e) {
      console.warn("Lobby poll error:", e);
    }
  }, 3000);

  // Initial render
  sb.from("room_players")
    .select("*")
    .eq("room_id", MP.roomId)
    .order("joined_at")
    .then(({ data }) => {
      if (data) mpRenderLobby(data);
    });
}

// ── ADD CPU ───────────────────────────────────────────────────────

async function mpAddCpuToRoom() {
  if (!MP.isHost) return;

  const { data: players } = await sb
    .from("room_players")
    .select("id,name")
    .eq("room_id", MP.roomId);
  if ((players || []).length >= 6) return;

  const usedNames = (players || []).map((p) => p.name);
  const availNames = CPU_NAMES.filter((n) => !usedNames.includes(n));
  if (!availNames.length) return;

  const cpuName = availNames[0];
  const cpuId = "cpu-" + genUUID();

  try {
    await sb.from("room_players").insert({
      id: cpuId,
      room_id: MP.roomId,
      name: cpuName,
      seat_index: null,
      is_host: false,
    });
  } catch (e) {
    console.error("Add CPU error:", e);
  }
}

// ── START GAME (host only) ────────────────────────────────────────

async function mpStartGame() {
  if (!MP.isHost) return;

  const { data: players } = await sb
    .from("room_players")
    .select("*")
    .eq("room_id", MP.roomId)
    .order("joined_at");
  if (!players || players.length < 2) return;

  // Assign seat_index: shuffle and assign
  const shuffled = [...players].sort(() => Math.random() - 0.5);
  const updates = shuffled.map((p, i) =>
    sb.from("room_players").update({ seat_index: i }).eq("id", p.id),
  );
  await Promise.all(updates);

  // Reflect seat assignments back into the shuffled array
  shuffled.forEach((p, i) => {
    p.seat_index = i;
  });

  // Find host's seat
  const myRow = shuffled.find((p) => p.id === MP.playerId);
  MP.seatIndex = myRow ? myRow.seat_index : 0;

  // Build initial game state
  if (!MOVIE_QUESTIONS) await loadData();
  usedQ = { easy: [], medium: [], hard: [] };
  buildMultiplayerG(shuffled, setup);

  // Write state to Supabase and mark room as playing
  await sb
    .from("rooms")
    .update({
      status: "playing",
      game_state: sanitizeGForBroadcast(G),
      setup: setup,
    })
    .eq("id", MP.roomId);

  mpMode = true;
  MP.enabled = true;

  if (MP.lobbyInterval) {
    clearInterval(MP.lobbyInterval);
    MP.lobbyInterval = null;
  }

  mpSubscribe();
  startGameScreen();
}

// ── GUEST ENTERS GAME (non-host) ──────────────────────────────────

async function mpGuestEnterGame(remoteGameState) {
  const { data: myRow } = await sb
    .from("room_players")
    .select("seat_index")
    .eq("id", MP.playerId)
    .single();
  if (!myRow) {
    console.error("Could not find my seat");
    return;
  }

  MP.seatIndex = myRow.seat_index;
  mpMode = true;
  MP.enabled = true;

  // Initialize G from remote state
  G = mergeRemoteG(remoteGameState);

  mpSubscribe();
  startGameScreen();
}

// ── BUILD GAME STATE (host only) ──────────────────────────────────

function buildMultiplayerG(roomPlayers, setupConfig) {
  const q = pickQuestion();
  const sortedPlayers = [...roomPlayers].sort(
    (a, b) => a.seat_index - b.seat_index,
  );
  const n = sortedPlayers.length;

  const players = sortedPlayers.map((rp, i) => {
    const isCpu = rp.id.startsWith("cpu-");
    const isMe = rp.id === MP.playerId;
    return {
      id: i,
      clientId: rp.id,
      name: rp.name,
      isHuman: !isCpu,
      chips: setupConfig.chips || 1000,
      bet: 0,
      folded: false,
      allIn: false,
      hand: q.hints[i] || q.hints[0],
      guess: null,
      guessJudged: false,
      guessAccepted: false,
      color: AVATAR_COLORS[i],
      initials: isCpu
        ? rp.name.substring(0, 3).toUpperCase()
        : rp.name.substring(0, 3).toUpperCase(),
      status: null,
      hasActed: false,
    };
  });

  const dealerIdx = Math.floor(Math.random() * n);
  G = {
    players,
    pot: 0,
    phase: "preflop",
    phaseIdx: 0,
    question: q,
    communityCards: [],
    dealerIdx,
    currentTurnIdx: -1,
    smallBlind: 10,
    bigBlind: 20,
    currentBet: 0,
    round: 1,
    showdownLocked: false,
    mpEvent: null,
  };
  G.allPlayers = players.map((p) => ({ ...p }));
}

// ── STATE SYNC ────────────────────────────────────────────────────

function sanitizeGForBroadcast(G) {
  const copy = JSON.parse(JSON.stringify(G));
  // Tag the writer so recipients can skip their own echoed writes
  copy._writerId = MP.playerId;
  // Never send the answer to non-host clients
  if (copy.question) delete copy.question.answer;
  // Strip guesses until showdown judging is complete
  if (copy.players) {
    copy.players.forEach((p) => {
      if (!p.guessJudged) p.guess = null;
    });
  }
  return copy;
}

function mergeRemoteG(remoteG) {
  if (!remoteG) return G;

  // Preserve private fields that should not be overwritten by remote
  const myLocalGuess =
    G.players && G.players[MP.seatIndex] ? G.players[MP.seatIndex].guess : null;
  const myLocalAnswer = G.question ? G.question.answer : null; // host keeps the answer

  // Replace G with remote state
  const merged = JSON.parse(JSON.stringify(remoteG));

  // Restore own guess (not broadcast before showdown)
  if (merged.players && merged.players[MP.seatIndex]) {
    if (!merged.players[MP.seatIndex].guess && myLocalGuess) {
      merged.players[MP.seatIndex].guess = myLocalGuess;
    }
  }

  // Restore answer (only host has it; non-host never gets it from broadcast)
  if (myLocalAnswer && merged.question) {
    merged.question.answer = myLocalAnswer;
  }

  return merged;
}

async function mpWriteState(gameState) {
  if (!MP.roomId || !MP.playerId) return;
  try {
    await sb
      .from("rooms")
      .update({
        game_state: sanitizeGForBroadcast(gameState),
        updated_at: new Date().toISOString(),
      })
      .eq("id", MP.roomId);
  } catch (e) {
    console.error("mpWriteState error:", e);
  }
}

// ── REALTIME SUBSCRIPTION ─────────────────────────────────────────

function mpSubscribe() {
  if (MP.realtimeSub) {
    sb.removeChannel(MP.realtimeSub);
    MP.realtimeSub = null;
  }

  MP.realtimeSub = sb
    .channel("room-" + MP.roomId)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "rooms",
        filter: `id=eq.${MP.roomId}`,
      },
      (payload) => {
        if (!payload.new || !payload.new.game_state) return;
        mpOnRemoteStateChange(payload.new.game_state);
      },
    )
    .subscribe();
}

function mpUnsubscribe() {
  if (MP.realtimeSub) {
    sb.removeChannel(MP.realtimeSub);
    MP.realtimeSub = null;
  }
}

function mpOnRemoteStateChange(remoteGameState) {
  // Skip own writes (Supabase Realtime echoes back the writer's own changes)
  if (remoteGameState._writerId === MP.playerId) return;

  const prevPhase = G.phase;
  G = mergeRemoteG(remoteGameState);

  // Lock answer input when showdown arrives
  if (G.phase === "showdown" && prevPhase !== "showdown") {
    lockAnswerInput();
    // Submit our local guess for the host to judge
    const myGuess = G.players[MP.seatIndex]
      ? G.players[MP.seatIndex].guess
      : null;
    if (myGuess) mpSubmitGuess(myGuess);
  }

  renderAll();

  // Handle game events (showdown results, fold wins) — non-host only
  if (!MP.isHost && G.mpEvent) {
    if (G.mpEvent.type === "showdown") {
      const active = G.players.filter((p) =>
        G.mpEvent.activeIds.includes(p.id),
      );
      const winners = G.players.filter((p) =>
        G.mpEvent.winnerIds.includes(p.id),
      );
      showShowdownModal(active, winners, G.mpEvent.pot);
      return;
    }
    if (G.mpEvent.type === "foldWin") {
      const winners = G.players.filter((p) =>
        G.mpEvent.winnerIds.includes(p.id),
      );
      mpShowFoldWinModal(winners, G.mpEvent.pot, G.mpEvent.answer);
      return;
    }
    if (G.mpEvent.type === "roundStart") {
      closeModal();
      return;
    }
  }

  // Host: if a non-host player's write advanced the turn to a CPU, schedule it
  if (MP.isHost) {
    const nextP = G.players[G.currentTurnIdx];
    if (nextP && !nextP.isHuman && !MP.cpuScheduled) {
      MP.cpuScheduled = true;
      setTimeout(
        () => {
          MP.cpuScheduled = false;
          cpuTurn(nextP);
        },
        600 + Math.random() * 700,
      );
      return;
    }
  }

  // Enable controls if it's now my turn
  if (mpIsMyTurn() && G.phase !== "showdown") {
    enableControls();
  } else {
    disableControls();
  }
}

// ── TURN HELPERS ─────────────────────────────────────────────────

function mpIsMyTurn() {
  if (!MP.enabled) return false;
  const p = G.players[G.currentTurnIdx];
  if (!p) return false;
  return p.clientId === MP.playerId && !p.folded;
}

// ── PLAYER ACTIONS ────────────────────────────────────────────────

function mpPlayerAction(action) {
  if (!mpIsMyTurn()) return;
  const player = G.players[MP.seatIndex];
  let amount = parseInt(document.getElementById("bet-input").value) || 0;
  if (action === "raise" && amount < G.bigBlind) amount = G.bigBlind;
  applyAction(player, action, amount);
  disableControls();
  // Write AFTER advanceTurn so the broadcast includes the updated currentTurnIdx
  setTimeout(() => {
    advanceTurn();
    mpWriteState(G);
  }, 300);
}

function mpSetPlayerAnswer(val) {
  if (!G.players[MP.seatIndex]) return;
  G.players[MP.seatIndex].guess = val;
  const st = document.getElementById("answer-status");
  st.textContent = t("answerSetMsg", val);
  st.className = "answer-status set";
  log(t("logYourGuess", val), "gold");
  // Don't broadcast guess until showdown
}

// ── SHOWDOWN (non-host clients) ────────────────────────────────────

async function mpSubmitGuess(guess) {
  if (!MP.roomId || !MP.playerId) return;
  try {
    const { data: room } = await sb
      .from("rooms")
      .select("guesses")
      .eq("id", MP.roomId)
      .single();
    const updated = {
      ...(room && room.guesses ? room.guesses : {}),
      [MP.playerId]: guess,
    };
    await sb.from("rooms").update({ guesses: updated }).eq("id", MP.roomId);
  } catch (e) {
    console.error("mpSubmitGuess error:", e);
  }
}

// ── SHOWDOWN (host only) ──────────────────────────────────────────

async function mpHostCollectGuessesAndJudge() {
  // Wait for non-host clients to submit their guesses
  await new Promise((resolve) => setTimeout(resolve, 1800));

  try {
    const { data: room } = await sb
      .from("rooms")
      .select("guesses")
      .eq("id", MP.roomId)
      .single();
    if (room && room.guesses) {
      G.players.forEach((p) => {
        if (p.isHuman && p.clientId && room.guesses[p.clientId] !== undefined) {
          p.guess = room.guesses[p.clientId];
        }
      });
    }
  } catch (e) {
    console.warn("Could not fetch guesses:", e);
  }

  await judgeAllAndFinish();
}

// ── GAME OVER (multiplayer) ────────────────────────────────────────

function mpCheckGameOver() {
  G.allPlayers.forEach((ap) => {
    const active = G.players.find((p) => p.clientId === ap.clientId);
    if (active) ap.chips = active.chips;
  });

  const remaining = G.allPlayers.filter((p) => p.chips > 0);
  if (remaining.length <= 1) {
    const iWon =
      remaining.length === 1 && remaining[0].clientId === MP.playerId;
    showGameOver(iWon ? "win" : "lose");
    return true;
  }

  const me = G.allPlayers.find((p) => p.clientId === MP.playerId);
  if (me && me.chips <= 0) {
    showGameOver("lose");
    return true;
  }

  return false;
}

// ── FOLD WIN MODAL (non-host) ─────────────────────────────────────

function mpShowFoldWinModal(winners, pot, answer) {
  document.getElementById("modal-title").textContent = t("modalRoundEnd");
  document.getElementById("modal-body").innerHTML = t(
    "modalFoldWin",
    winners.map((p) => p.name).join(" & "),
  );
  document.getElementById("modal-answer-el").innerHTML = answerHTML(
    answer || "???",
  );
  document.getElementById("modal-results").innerHTML = "";

  const actEl = document.getElementById("modal-actions");
  actEl.innerHTML = "";

  if (G.players.filter((p) => p.chips > 0).length >= 2) {
    const waitMsg = document.createElement("div");
    waitMsg.style.cssText =
      "font-size:0.7rem;color:rgba(245,240,232,0.4);margin:0.4rem 0;";
    waitMsg.textContent = "ホストが次のラウンドを開始するまでお待ちください...";
    actEl.appendChild(waitMsg);
  }

  document.getElementById("modal").classList.add("open");
}

// ── LEAVE ROOM ────────────────────────────────────────────────────

async function mpLeaveRoom() {
  if (MP.lobbyInterval) {
    clearInterval(MP.lobbyInterval);
    MP.lobbyInterval = null;
  }
  mpUnsubscribe();

  try {
    await sb.from("room_players").delete().eq("id", MP.playerId);
    if (MP.isHost) {
      await sb.from("rooms").update({ status: "finished" }).eq("id", MP.roomId);
    }
  } catch (e) {
    console.warn("Leave room error:", e);
  }

  // Reset MP state
  Object.assign(MP, {
    enabled: false,
    roomId: null,
    playerId: null,
    playerName: null,
    isHost: false,
    seatIndex: -1,
    realtimeSub: null,
    lobbyInterval: null,
    cpuScheduled: false,
  });
  mpMode = false;

  mpShowScreen("mode-select-screen");
}

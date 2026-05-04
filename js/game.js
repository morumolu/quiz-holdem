// game.js — ゲームロジック・描画
// Data (QUESTIONS, ANIMAL_QUESTIONS) is loaded from JSON via fetch in init

// ── Question data (loaded from JSON) ─────────────────────────────
let QUESTIONS = null;
let ANIMAL_QUESTIONS = null;
let MOVIE_QUESTIONS = null;

async function loadData() {
  const [q, a, m] = await Promise.all([
    fetch('data/questions.json').then(r => r.json()),
    fetch('data/animals.json').then(r => r.json()),
    fetch('data/movies.json').then(r => r.json()),
  ]);
  QUESTIONS = q;
  ANIMAL_QUESTIONS = a;
  MOVIE_QUESTIONS = m;
}



const AVATAR_COLORS=['#c0392b','#8e44ad','#2471a3','#1e8449','#d35400','#148f77'];
const CPU_NAMES=['Alpha','Beta','Gamma','Delta','Epsilon'];
const PHASES=['preflop','flop','turn','river','showdown'];
const PHASE_JP={preflop:'Pre-Flop',flop:'Flop',turn:'Turn',river:'River',showdown:'Showdown'};
const COMM_COUNTS={preflop:0,flop:3,turn:4,river:5,showdown:5};
const CHIP_DENOMS=[{v:500,cls:'c500'},{v:100,cls:'c100'},{v:25,cls:'c25'},{v:5,cls:'c5'},{v:1,cls:'c1'}];

const setup={players:3,cpuDiff:'medium',quizDiff:'medium',chips:1000};
let G={};
let usedQ={easy:[],medium:[],hard:[]};

function setOpt(k,v,btn){
  setup[k]=v;
  btn.closest('.setup-opts').querySelectorAll('.sopt').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
}




function pickQuestion(){
  const pool=[
    ...QUESTIONS[setup.quizDiff],
    ...ANIMAL_QUESTIONS[setup.quizDiff],
    ...(MOVIE_QUESTIONS ? MOVIE_QUESTIONS[setup.quizDiff] : []),
  ];
  const used=usedQ[setup.quizDiff];
  if(used.length>=pool.length) used.length=0;
  const rem=pool.map((_,i)=>i).filter(i=>!used.includes(i));
  const idx=rem[Math.floor(Math.random()*rem.length)];
  used.push(idx);
  return pool[idx];
}

function chipHTML(amount,w='18px',h='5px'){
  if(amount<=0)return '';
  let rem=amount,cols=[];
  for(const {v,cls} of CHIP_DENOMS){
    const cnt=Math.min(Math.floor(rem/v),6);
    if(cnt>0){cols.push({cnt,cls});rem-=cnt*v;}
    if(rem<=0)break;
  }
  return cols.map(c=>`<div style="display:flex;flex-direction:column-reverse;align-items:center;gap:1px;">${Array(c.cnt).fill(`<div class="chip-disc ${c.cls}" style="width:${w};height:${h};"></div>`).join('')}</div>`).join('');
}

// ============================================================
// SEAT POSITIONS on oval  (% of wrapper width/height)
// index 0 = human (bottom center), rest = CPU clockwise
// ============================================================
function seatPositions(n){
  // SVG viewBox: 760 x 460. Oval: cx=380, cy=175, rx=340, ry=148
  // Oval bottom edge: cy+ry = 175+148 = 323px. Human seat sits below at y~390.
  // All positions returned as % of (760, 460).
  const pos=[];
  const VW=760, VH=460, CX=380, CY=175, RX=340, RY=148;
  for(let i=0;i<n;i++){
    if(i===0){
      // Human: below the oval, centered horizontally
      pos.push({x: CX/VW*100, y: 390/VH*100});
    } else {
      const cpuCount=n-1;
      const cpuIdx=i-1;
      // Spread CPUs across the top arc (upper semicircle)
      const spread = cpuCount===1 ? 0 :
                     cpuCount===2 ? 60 :
                     cpuCount===3 ? 75 :
                     cpuCount===4 ? 88 : 98;
      // angleDeg in standard math (0=right, CCW). Top = 90deg.
      const angleDeg = 90 + spread - (cpuIdx / Math.max(cpuCount-1,1)) * spread * 2;
      const angleRad = angleDeg * Math.PI / 180;
      // Place seats just outside the oval edge
      const svgX = CX + RX * 1.05 * Math.cos(angleRad);
      const svgY = CY - RY * 1.05 * Math.sin(angleRad);
      pos.push({x: svgX/VW*100, y: svgY/VH*100});
    }
  }
  return pos;
}

// ============================================================
// INIT
// ============================================================
async function initGame(){
  usedQ={easy:[],medium:[],hard:[]};
  if(!QUESTIONS) await loadData();
  const q=pickQuestion();
  const n=setup.players;
  const players=[];
  for(let i=0;i<n;i++){
    const isH=i===0;
    players.push({
      id:i,name:isH?t('playerName'):CPU_NAMES[i-1],isHuman:isH,
      chips:setup.chips,bet:0,folded:false,allIn:false,
      hand:q.hints[i]||q.hints[0],
      guess:null,guessJudged:false,guessAccepted:false,
      color:AVATAR_COLORS[i],initials:isH?'YOU':CPU_NAMES[i-1].substring(0,3).toUpperCase(),
      status:null,hasActed:false,
    });
  }
  const dealerIdx=Math.floor(Math.random()*n);
  G={players,pot:0,phase:'preflop',phaseIdx:0,question:q,
    communityCards:[],dealerIdx,currentTurnIdx:-1,
    smallBlind:10,bigBlind:20,currentBet:0,round:1,showdownLocked:false};
  // allPlayers: full roster snapshot for rankings (never filtered out)
  G.allPlayers=players.map(p=>({...p}));
  document.getElementById('setup-screen').style.display='none';
  document.getElementById('game-screen').style.display='block';
  document.getElementById('log-area').innerHTML='';
  applyI18n();
  document.getElementById('answer-input').value='';
  document.getElementById('answer-status').textContent='';
  document.getElementById('answer-status').className='answer-status';
  document.getElementById('answer-locked').className='answer-locked';
  document.getElementById('answer-input').disabled=false;
  document.getElementById('btn-set-answer').disabled=false;
  buildPhaseBar();
  log(t('logRoundStart',G.round),'gold');
  startPhase('preflop');
}

function showSetup(){
  document.getElementById('game-screen').style.display='none';
  document.getElementById('setup-screen').style.display='flex';
  applySetupLang();
}

// ============================================================
// PHASE BAR
// ============================================================
function buildPhaseBar(){
  const bar=document.getElementById('phase-bar');bar.innerHTML='';
  PHASES.forEach((p,i)=>{
    const span=document.createElement('span');span.className='ph-lbl';span.id='ph-'+p;span.textContent=PHASE_JP[p];bar.appendChild(span);
    if(i<PHASES.length-1){const s=document.createElement('div');s.className='ph-sep';bar.appendChild(s);}
  });
}
function updatePhaseBar(){
  PHASES.forEach((p,i)=>{
    const el=document.getElementById('ph-'+p);el.className='ph-lbl';
    if(i<G.phaseIdx)el.classList.add('done');
    else if(i===G.phaseIdx)el.classList.add('active');
  });
}

// ============================================================
// PHASE MANAGEMENT
// ============================================================
function startPhase(phase){
  G.phase=phase;G.phaseIdx=PHASES.indexOf(phase);
  G.currentBet=0;
  G.players.forEach(p=>{p.bet=0;p.hasActed=false;p.status=null;});
  G.communityCards=G.question.community.slice(0,COMM_COUNTS[phase]);
  updatePhaseBar();
  if(phase==='preflop'){postBlinds();}
  else if(phase==='showdown'){doShowdown();return;}
  else{log(t('logPhase',t('phases')[phase]),'imp');}
  renderAll();startBettingRound();
}

function postBlinds(){
  const n=G.players.length;
  const sbI=(G.dealerIdx+1)%n,bbI=(G.dealerIdx+2)%n;
  const sb=G.players[sbI],bb=G.players[bbI];
  const sbA=Math.min(G.smallBlind,sb.chips),bbA=Math.min(G.bigBlind,bb.chips);
  sb.chips-=sbA;sb.bet=sbA;G.pot+=sbA;
  bb.chips-=bbA;bb.bet=bbA;G.pot+=bbA;
  G.currentBet=bbA;
  log(t('logSB',sb.name,sbA));log(t('logBB',bb.name,bbA));
  log(t('logPreflop'),'imp');
}

function startBettingRound(){
  const n=G.players.length;
  let si=G.phase==='preflop'?(G.dealerIdx+3)%n:(G.dealerIdx+1)%n;
  let t=0;
  while((G.players[si].folded||G.players[si].allIn)&&t++<n)si=(si+1)%n;
  if(t>n){advancePhase();return;}
  G.currentTurnIdx=si;nextTurn();
}

function nextTurn(){
  const p=G.players[G.currentTurnIdx];renderAll();
  if(p.isHuman){enableControls();}
  else{disableControls();setTimeout(()=>cpuTurn(p),600+Math.random()*700);}
}

function advanceTurn(){
  const n=G.players.length;
  const active=G.players.filter(p=>!p.folded&&!p.allIn);
  if(active.length<=1){advancePhase();return;}
  const allDone=active.every(p=>p.hasActed&&p.bet===G.currentBet);
  if(allDone){advancePhase();return;}
  let next=(G.currentTurnIdx+1)%n,tries=0;
  while((G.players[next].folded||G.players[next].allIn)&&tries<n){next=(next+1)%n;tries++;}
  if(tries>=n){advancePhase();return;}
  G.currentTurnIdx=next;nextTurn();
}

function advancePhase(){
  collectBets();renderAll();
  const active=G.players.filter(p=>!p.folded);
  if(active.length===1){awardPot([active[0]],true);return;}
  const ni=G.phaseIdx+1;
  if(ni>=PHASES.length)doShowdown();
  else setTimeout(()=>startPhase(PHASES[ni]),400);
}

function collectBets(){G.players.forEach(p=>{G.pot+=p.bet;p.bet=0;});}

// ============================================================
// CPU
// ============================================================
function cpuTurn(cpu){
  const toCall=G.currentBet-cpu.bet,rand=Math.random();
  const diff=setup.cpuDiff;
  const bluff=diff==='easy'?0.38:diff==='medium'?0.2:0.08;
  const foldT=diff==='easy'?0.5:diff==='medium'?0.32:0.18;
  const aggro=diff==='easy'?1:diff==='medium'?1.5:2.2;
  const isBluff=rand<bluff;
  let action,amount=0;
  if(toCall===0){
    if(rand>0.55||isBluff){amount=Math.min(Math.max(G.bigBlind,Math.floor(G.pot*0.45*aggro)),Math.floor(cpu.chips*0.4));action='raise';}
    else action='check';
  }else{
    const po=G.pot>0?toCall/(G.pot+toCall):0;
    if(po<0.18&&!isBluff)action='fold';
    else if(rand>foldT||isBluff){
      if(rand>0.72||isBluff){amount=Math.min(Math.max(toCall*2,Math.floor(G.pot*0.55*aggro)),Math.floor(cpu.chips*0.5));if(amount>toCall&&cpu.chips>=amount){action='raise';}else action='call';}
      else action='call';
    }else action='fold';
  }
  applyAction(cpu,action,amount);
}

function cpuGuess(cpu){
  const diff=setup.cpuDiff,qd=setup.quizDiff;
  const base=diff==='hard'?0.72:diff==='medium'?0.45:0.22;
  const mod=qd==='easy'?1.2:qd==='hard'?0.6:1;
  const correct=Math.random()<Math.min(base*mod,0.9);
  cpu.guess=correct?G.question.answer:['バッグ','ペン','スマホ','本','帽子','靴','コップ','フライパン','ノート','タオル'].filter(d=>d!==G.question.answer)[Math.floor(Math.random()*9)];
}

// ============================================================
// PLAYER ANSWER (persistent)
// ============================================================
function setPlayerAnswer(){
  const val=document.getElementById('answer-input').value.trim();
  if(!val)return;
  G.players[0].guess=val;
  const st=document.getElementById('answer-status');
  st.textContent=t('answerSetMsg',val);
  st.className='answer-status set';
  renderAll();
  log(t('logYourGuess',val),'gold');
}

function lockAnswerInput(){
  document.getElementById('answer-input').disabled=true;
  document.getElementById('btn-set-answer').disabled=true;
  document.getElementById('answer-locked').className='answer-locked show';
}

// ============================================================
// ACTIONS
// ============================================================
function applyAction(player,action,amount){
  const toCall=G.currentBet-player.bet;
  if(action==='fold'){player.folded=true;player.status='fold';log(t('logFold',player.name),'red');}
  else if(action==='check'){player.status='check';log(t('logCheck',player.name));}
  else if(action==='call'){
    const ca=Math.min(toCall,player.chips);player.chips-=ca;player.bet+=ca;player.status='call';
    if(player.chips===0){player.allIn=true;player.status='allin';}
    log(t('logCall',player.name,ca));
  }else if(action==='raise'){
    const total=Math.min(G.currentBet+amount,player.chips+player.bet);
    const actual=total-player.bet;player.chips-=actual;player.bet=total;G.currentBet=total;player.status='raise';
    if(player.chips===0){player.allIn=true;player.status='allin';}
    G.players.forEach(p=>{if(p.id!==player.id&&!p.folded)p.hasActed=false;});
    log(t('logRaise',player.name,total),'gold');
  }
  player.hasActed=true;renderAll();updatePotDisplay();
  const active=G.players.filter(p=>!p.folded);
  if(active.length===1){advancePhase();return;}
  if(!player.isHuman)setTimeout(advanceTurn,200);
}

function playerAction(action){
  const player=G.players[0];
  let amount=parseInt(document.getElementById('bet-input').value)||0;
  if(action==='raise'&&amount<G.bigBlind)amount=G.bigBlind;
  applyAction(player,action,amount);
  disableControls();setTimeout(advanceTurn,300);
}

// ============================================================
// SHOWDOWN
// ============================================================
function doShowdown(){
  G.phase='showdown';G.phaseIdx=PHASES.indexOf('showdown');
  G.communityCards=G.question.community.slice(0,5);
  updatePhaseBar();
  collectBets();
  lockAnswerInput();
  // CPU guess
  G.players.filter(p=>!p.isHuman&&!p.folded).forEach(p=>cpuGuess(p));
  disableControls();renderAll();
  log(t('logShowdown'),'gold');
  setTimeout(judgeAllAndFinish,600);
}

async function judgeAllAndFinish(){
  const active=G.players.filter(p=>!p.folded);
  log(t('logJudging'),'imp');
  for(const p of active){
    if(!p.guess){p.guessAccepted=false;p.guessJudged=true;continue;}
    p.guessAccepted=await judgeOne(p.guess,G.question.answer);
    p.guessJudged=true;
  }
  renderAll();resolveShowdown(active);
}

async function judgeOne(guess,answer){
  try{
    const prompt=`あなたはクイズの答え合わせをするAIです。以下のルールで「YES」か「NO」のみ答えてください。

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
    const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:5,messages:[{role:'user',content:prompt}]})});
    const d=await r.json();
    return (d.content?.[0]?.text||'NO').toUpperCase().includes('YES');
  }catch{
    // Fallback: normalize and compare
    const norm=s=>s.trim().toLowerCase().replace(/[　\s]/g,'');
    return norm(guess)===norm(answer)||norm(answer).includes(norm(guess))||norm(guess).includes(norm(answer));
  }
}

function resolveShowdown(active){
  const correct=active.filter(p=>p.guessAccepted);
  let winners=[];
  if(correct.length===0){winners=active;log(t('logNoCorrect'),'blue');}
  else if(correct.length===1){winners=correct;log(t('logCorrect',correct[0].name),'gold');}
  else{winners=correct;log(t('logDraw',correct.map(p=>p.name).join(' & ')),'blue');}
  const share=Math.floor(G.pot/winners.length);
  const rem=G.pot-share*winners.length;
  winners.forEach((p,i)=>{p.chips+=share+(i===0?rem:0);});
  const snap=G.pot;G.pot=0;
  setTimeout(()=>showShowdownModal(active,winners,snap),400);
}

// awardPot: called when all-but-one fold — skip showdown, don't reveal answer
function awardPot(winners,skipReveal){
  const share=Math.floor(G.pot/winners.length);
  winners.forEach(p=>p.chips+=share);
  log(t('logWon',winners.map(p=>p.name).join(' & '),G.pot),'gold');
  G.pot=0;
  G.players.forEach(p=>{const ap=G.allPlayers.find(a=>a.name===p.name);if(ap)ap.chips=p.chips;});
  renderAll();
  setTimeout(()=>{
    document.getElementById('modal-title').textContent=t('modalRoundEnd');
    document.getElementById('modal-body').innerHTML=t('modalFoldWin',winners.map(p=>p.name).join(' & '));
    // Always show the answer
    document.getElementById('modal-answer-el').innerHTML=`<div class="modal-answer">${t('modalAnswer',G.question.answer)}</div>`;
    document.getElementById('modal-results').innerHTML='';
    const actEl=document.getElementById('modal-actions');actEl.innerHTML='';
    const remaining=G.players.filter(p=>p.chips>0);
    if(remaining.length>=2&&remaining.find(p=>p.isHuman)){
      const btn=document.createElement('button');btn.className='modal-btn';btn.textContent=t('modalNextRound');btn.onclick=nextRound;actEl.appendChild(btn);
    }
    const b2=document.createElement('button');b2.className='modal-btn sec';b2.textContent=t('modalBackToSetup');b2.onclick=()=>{closeModal();showSetup();};actEl.appendChild(b2);
    document.getElementById('modal').classList.add('open');
  },400);
}

function showShowdownModal(active,winners,pot){
  document.getElementById('modal-title').textContent=t('modalShowdown');
  document.getElementById('modal-answer-el').innerHTML=`<div class="modal-answer">${t('modalAnswer',G.question.answer)}</div>`;
  const resEl=document.getElementById('modal-results');resEl.innerHTML='';
  active.forEach(p=>{
    const isW=winners.find(w=>w.id===p.id);
    const isDraw=winners.length>1&&isW;
    const row=document.createElement('div');
    row.className='modal-result-row '+(isDraw?'draw':isW?'winner':'loser');
    const icon=p.guessAccepted?'✓':'✗';
    const gt=p.guess?`「${p.guess}」`:t('modalNoAnswer');
    const tag=isW?(isDraw?t('modalResultDraw'):t('modalResultWin')):'';
    row.innerHTML=`<span style="font-size:1rem">${icon}</span><span style="flex:1"><strong>${p.name}</strong>: ${gt}</span><span style="font-size:0.72rem;color:var(--gold)">${tag}</span>`;
    resEl.appendChild(row);
  });
  const folded=G.players.filter(p=>p.folded);
  if(folded.length){const row=document.createElement('div');row.style.cssText='font-size:0.68rem;color:rgba(245,240,232,0.28);padding:0.28rem 0.55rem;';row.textContent=t('modalFoldList',folded.map(p=>p.name).join(', '));resEl.appendChild(row);}
  G.players.forEach(p=>{const ap=G.allPlayers.find(a=>a.name===p.name);if(ap)ap.chips=p.chips;});
  renderRankingBar();
  document.getElementById('modal-body').innerHTML=t('modalPot',pot,winners.map(p=>p.name).join(' & '));
  const actEl=document.getElementById('modal-actions');actEl.innerHTML='';
  const remaining=G.players.filter(p=>p.chips>0);
  if(remaining.length>=2&&remaining.find(p=>p.isHuman)){
    const btn=document.createElement('button');btn.className='modal-btn';btn.textContent=t('modalNextRound');btn.onclick=nextRound;actEl.appendChild(btn);
  }
  const b2=document.createElement('button');b2.className='modal-btn sec';b2.textContent=t('modalBackToSetup');b2.onclick=()=>{closeModal();showSetup();};actEl.appendChild(b2);
  document.getElementById('modal').classList.add('open');
}

function nextRound(){
  closeModal();
  // Sync allPlayers chips from current players
  G.players.forEach(p=>{
    const ap=G.allPlayers.find(a=>a.name===p.name);
    if(ap) ap.chips=p.chips;
  });
  // Check win/lose before filtering
  if(checkGameOver()) return;
  G.round++;
  G.dealerIdx=(G.dealerIdx+1)%G.players.length;
  G.players=G.players.filter(p=>p.chips>0);
  if(G.players.length<2||!G.players.find(p=>p.isHuman)){showSetup();return;}
  G.players.forEach((p,i)=>{p.id=i;});
  const q=pickQuestion();
  G.players.forEach((p,i)=>{
    p.hand=q.hints[i]||q.hints[0];
    p.folded=false;p.allIn=false;p.guess=null;
    p.guessJudged=false;p.guessAccepted=false;p.status=null;p.bet=0;p.hasActed=false;
  });
  G.question=q;G.pot=0;G.communityCards=[];G.showdownLocked=false;
  // Clear community card DOM so next round starts with all cards face-down
  const _cd=document.getElementById('community-cards'); if(_cd) _cd.innerHTML='';
  const _cm=document.getElementById('community-cards-m'); if(_cm) _cm.innerHTML='';
  document.getElementById('answer-input').value='';
  document.getElementById('answer-status').textContent='';
  document.getElementById('answer-status').className='answer-status';
  document.getElementById('answer-locked').className='answer-locked';
  document.getElementById('answer-input').disabled=false;
  document.getElementById('btn-set-answer').disabled=false;
  document.getElementById('log-area').innerHTML='';
  log(t('logRoundStart',G.round),'gold');
  startPhase('preflop');
}

// ============================================================
// RENDER
// ============================================================
function wToRank(w){
  if(w===14) return 'A';
  if(w===13) return 'K';
  if(w===12) return 'Q';
  if(w===11) return 'J';
  return String(w);
}

function suitColor(s){
  return (s==='♥'||s==='♦') ? 'red' : '';
}

function suitClass(s){
  return (s==='♥'||s==='♦') ? ' red' : '';
}

// ── Ranking helpers ──────────────────────────────────────────────
// G.allPlayers: full roster including eliminated, for ranking display
// We track chips at start of each round via a snapshot

function getRankings(){
  // Sort all-time players by current chips (eliminated = 0)
  const snap = G.allPlayers.map(p=>({
    id:p.id, name:p.name, chips:p.chips,
    isHuman:p.isHuman, color:p.color, eliminated:p.chips<=0
  }));
  snap.sort((a,b)=>b.chips-a.chips);
  return snap;
}

function renderRankingBar(){
  const bar = document.getElementById('ranking-bar');
  if(!bar) return;
  const rankings = getRankings();
  const medals = ['🥇','🥈','🥉'];
  bar.innerHTML = '';
  let rank = 1;
  rankings.forEach((p, i)=>{
    if(i > 0){
      const sep = document.createElement('div');
      sep.className = 'rank-sep';
      bar.appendChild(sep);
    }
    const el = document.createElement('div');
    const cls = p.eliminated ? 'rank-out' : i < 3 ? `rank-${i+1}` : 'rank-item';
    el.className = `rank-item ${cls}`;
    const medal = p.eliminated ? '💀' : (medals[i] || `${i+1}.`);
    el.innerHTML = `<span class="rank-medal">${medal}</span><span class="rank-name">${p.name}</span><span class="rank-chips"> $${p.chips}</span>`;
    bar.appendChild(el);
  });
}

function checkGameOver(){
  // Sync allPlayers chips from active players
  G.allPlayers.forEach(ap=>{
    const active = G.players.find(p=>p.name===ap.name);
    if(active) ap.chips = active.chips;
  });

  const human = G.allPlayers.find(p=>p.isHuman);
  const others = G.allPlayers.filter(p=>!p.isHuman);
  const humanChips = human ? human.chips : 0;
  const totalOtherChips = others.reduce((s,p)=>s+p.chips,0);

  if(humanChips <= 0){
    // Player is eliminated — show lose screen
    showGameOver('lose');
    return true;
  }
  if(totalOtherChips <= 0){
    // Player has all chips — show win screen
    showGameOver('win');
    return true;
  }
  return false;
}

function showGameOver(type){
  const human = G.allPlayers.find(p=>p.isHuman);
  const rankings = getRankings();
  const isWin = type === 'win';

  document.getElementById('go-icon').textContent = isWin ? t('goIconWin') : t('goIconLose');
  const titleEl = document.getElementById('go-title');
  titleEl.textContent = isWin ? t('goTitleWin') : t('goTitleLose');
  titleEl.className = `gameover-title ${isWin ? 'win' : 'lose'}`;
  document.getElementById('go-sub').innerHTML = isWin ? t('goSubWin') : t('goSubLose');

  const stats = document.getElementById('go-stats');
  const medals = ['🥇','🥈','🥉'];
  stats.innerHTML = '<div style="color:var(--gold);margin-bottom:0.4rem;font-size:0.7rem;letter-spacing:0.1em;">'+t('goFinalRankings')+'</div>'
    + rankings.map((p,i)=>`<div>${medals[i]||`${i+1}.`} ${p.name} — $${p.chips}</div>`).join('');

  closeModal();
  document.getElementById('gameover-overlay').style.display = 'flex';
}

// ============================================================
// i18n — UI text translations
// ============================================================



function isMobile(){ return window.innerWidth < 640; }

function renderAll(){
  renderCommunityCards();
  if(isMobile()){
    renderMobilePlayers();
  } else {
    renderSeats();
  }
  updatePotDisplay();
  updateControlsUI();
  renderRankingBar();
  applyI18n();
  document.getElementById('round-badge').textContent=`ROUND ${G.round}`;
}

function makeCommCard(i, tags, tls, brs, animate){
  const c=document.createElement('div');
  if(i<G.communityCards.length){
    const hint=G.communityCards[i]; // {w, t, s?}
    const rank=wToRank(hint.w);
    const suit=hint.s||tls[i];
    const suitBr=hint.s||(brs[i]);
    const isRedSuit=suit==='♥'||suit==='♦';
    c.className='card comm-card'+(animate?' revealed':'');
    c.innerHTML=`<div class="card-corner tl${isRedSuit?' red':''}">${rank}<br>${suit}</div><div class="card-tag">${tags[i]}</div><div class="card-body">${hint.t}</div><div class="card-corner br${isRedSuit?'':' '}${isRedSuit?'red':''}">${suitBr}</div>`;
  }else{
    c.className='card comm-card face-down';
    c.innerHTML=`<div style="position:absolute;bottom:5px;left:0;right:0;text-align:center;font-size:0.42rem;letter-spacing:0.07em;color:rgba(201,168,76,0.18);font-family:'DM Mono',monospace;">${tags[i]}</div>`;
  }
  return c;
}

function syncCommCards(el, tags, tls, brs){
  if(!el) return;
  const existing = el.children;
  const shown = G.communityCards.length;
  if(existing.length === 0){
    // First render: build all 5, no animation on already-known cards
    for(let i=0;i<5;i++) el.appendChild(makeCommCard(i,tags,tls,brs,false));
    return;
  }
  // Update existing cards in place
  for(let i=0;i<5;i++){
    const card = existing[i];
    if(!card) { el.appendChild(makeCommCard(i,tags,tls,brs,i<shown)); continue; }
    const wasRevealed = !card.classList.contains('face-down');
    const nowRevealed = i < shown;
    if(wasRevealed && nowRevealed) continue; // already open, leave as-is
    if(!wasRevealed && nowRevealed){
      // Newly revealed — flip with animation
      const newCard = makeCommCard(i,tags,tls,brs,true);
      el.replaceChild(newCard, card);
    }
    // face-down staying face-down: no change needed
  }
}

function renderCommunityCards(){
  const tags=['FLOP','FLOP','FLOP','TURN','RIVER'];
  const tls=['♠','♦','♣','♠','♥'],brs=['♣','♥','♦','♣','♠'];
  syncCommCards(document.getElementById('community-cards'), tags, tls, brs);
  syncCommCards(document.getElementById('community-cards-m'), tags, tls, brs);
  const lbl=document.getElementById('comm-label-m');
  if(lbl) lbl.textContent=PHASE_JP[G.phase]||G.phase;
}


function renderMobilePlayers(){
  const human=G.players[0];
  // CPU row
  const cpuRow=document.getElementById('cpu-row-mobile');
  cpuRow.innerHTML='';
  G.players.filter(p=>!p.isHuman).forEach(p=>{
    const box=document.createElement('div');
    const isActive=p.id===G.currentTurnIdx;
    box.className='cpu-box-m'+(isActive?' active-turn':'')+( p.folded?' folded':'');
    const isDealer=p.id===G.dealerIdx;
    const dlrHTML=isDealer?'<span class="dlr-btn">D</span>':''
    const lblMap=t('badgeLabels');
    const badgeHTML=p.status?`<span class="badge badge-${p.status}">${lblMap[p.status]||p.status}</span>`:'';
    const showHand=G.phase==='showdown';
    const handHTML=showHand
      ?`<div class="cpu-hand-row">${p.hand.map(h=>{const s=h.s||'♣';const isRed=s==='♥'||s==='♦';return `<div class="card cpu-card"><div class="card-corner tl${isRed?' red':''}" style="font-size:0.38rem;">${wToRank(h.w)}<br>${s}</div><div class="card-body">${h.t}</div></div>`;}).join('')}</div>`
      :'<div class="cpu-hand-row"><div class="card cpu-card face-down"></div><div class="card cpu-card face-down"></div></div>';
    let guessTag='';
    if(G.phase==='showdown'&&!p.folded&&p.guess){
      let cls='pending';
      if(p.guessJudged)cls=p.guessAccepted?'win':'lose';
      const icon=p.guessJudged?(p.guessAccepted?'✓':'✗'):'?';
      guessTag=`<div class="guess-tag ${cls}">${icon} 「${p.guess}」</div>`;
    }
    const chipVis=p.bet>0?`<div class="cpu-chips-row">${chipHTML(p.bet,'12px','3px')}</div>`:'';
    box.innerHTML=`
      <div class="cpu-box-hdr">
        <div class="cpu-av" style="background:${p.color}22;color:${p.color};border:1px solid ${p.color}44;">${p.initials}</div>
        <span class="cpu-nm">${p.name}${dlrHTML}</span>
        <span class="cpu-stk">$${p.chips}</span>
      </div>
      ${p.bet>0?`<div style="font-size:0.52rem;color:rgba(245,240,232,0.38);font-family:'DM Mono',monospace;">$${p.bet}</div>`:''} 
      ${chipVis}${badgeHTML}${guessTag}${handHTML}`;
    cpuRow.appendChild(box);
  });

  // Human panel
  const panel=document.getElementById('human-panel-m');
  const p=human;
  const isActive=p.id===G.currentTurnIdx;
  panel.className=''+(isActive?' active-turn':'');
  panel.id='human-panel-m';
  const isDealer=p.id===G.dealerIdx;
  const dlrHTML=isDealer?'<span class="dlr-btn">D</span>':''
  const lblMap=t('badgeLabels');
  const badgeHTML=p.status?`<span class="badge badge-${p.status}" style="font-size:0.62rem;">${lblMap[p.status]||p.status}</span>`:'';
  const handHTML=p.folded
    ?'<div class="human-hand-row"><div class="card player-card face-down"></div><div class="card player-card face-down"></div></div>'
    :`<div class="human-hand-row">${p.hand.map(h=>{const s=h.s||'♣';const isRed=s==='♥'||s==='♦';return `<div class="card player-card"><div class="card-corner tl${isRed?' red':''}">${wToRank(h.w)}<br>${s}</div><div class="card-tag">HINT</div><div class="card-body">${h.t}</div><div class="card-corner br${isRed?' red':''}">${s}</div></div>`;}).join('')}</div>`;
  let guessTag='';
  if(p.guess&&G.phase!=='showdown'){
    guessTag=`<div class="guess-tag set" style="font-size:0.65rem;">${t('guessSet',p.guess)}</div>`;
  }else if(G.phase==='showdown'&&p.guess){
    let cls='pending';if(p.guessJudged)cls=p.guessAccepted?'win':'lose';
    const icon=p.guessJudged?(p.guessAccepted?'✓':'✗'):'?';
    guessTag=`<div class="guess-tag ${cls}" style="font-size:0.7rem;">${icon} 「${p.guess}」</div>`;
  }
  const chipVis=p.bet>0?`<div class="human-chips-row">${chipHTML(p.bet,'16px','5px')}</div>`:'';
  panel.innerHTML=`
    <div class="human-hdr">
      <div class="human-av" style="background:${p.color}22;color:${p.color};border:1px solid ${p.color}55;">${p.initials}</div>
      <span class="human-nm">${p.name}${dlrHTML}</span>
      <span class="human-stk">$${p.chips}</span>
    </div>
    ${p.folded?`<div style="font-size:0.75rem;color:#e74c3c;margin-bottom:0.25rem;">${t('folded')}</div>`:''}
    ${p.bet>0?`<div style="font-size:0.62rem;color:rgba(245,240,232,0.42);font-family:'DM Mono',monospace;margin-bottom:0.18rem;">Bet: $${p.bet}</div>`:''} 
    ${chipVis}${badgeHTML}${guessTag}${handHTML}`;
}

function makeGuessTag(p){
  if(p.guess&&G.phase!=='showdown') return `<div class="guess-tag set">${t('guessSet',p.guess)}</div>`;
  if(G.phase==='showdown'&&!p.folded&&p.guess){
    let cls='pending';
    if(p.guessJudged)cls=p.guessAccepted?'win':'lose';
    const icon=p.guessJudged?(p.guessAccepted?'✓':'✗'):'?';
    return `<div class="guess-tag ${cls}">${t('guessWin',icon,p.guess)}</div>`;
  }
  if(G.phase==='showdown'&&!p.folded&&!p.guess) return `<div class="guess-tag pending">${t('guessNoAnswer')}</div>`;
  return '';
}

function renderSeats(){
  const seatsEl=document.getElementById('seats');
  seatsEl.innerHTML='';
  const pos=seatPositions(G.players.length);
  const labelMap=t('badgeLabels');

  // Human seat: render in normal-flow div below SVG (not absolute)
  const humanWrap=document.getElementById('human-seat-wrap');
  if(humanWrap){
    const hp=G.players[0];
    if(hp){
      const isDealer=0===G.dealerIdx;
      const isActive=0===G.currentTurnIdx;
      const dlrHTML=isDealer?'<span class="dlr-btn">D</span>':'';
      const badgeHTML=hp.status?`<span class="badge badge-${hp.status}">${labelMap[hp.status]||hp.status}</span>`:'';
      const guessTag=makeGuessTag(hp);
      humanWrap.innerHTML=buildHumanSeat(hp,isActive,dlrHTML,badgeHTML,guessTag);
    }
  }

  // CPU seats: absolute positioned on oval
  G.players.forEach((p,i)=>{
    if(p.isHuman) return;
    const {x,y}=pos[i];
    const seat=document.createElement('div');
    seat.className='seat';
    seat.style.left=x+'%';
    seat.style.top=y+'%';
    const isDealer=i===G.dealerIdx;
    const isActive=i===G.currentTurnIdx;
    const dlrHTML=isDealer?'<span class="dlr-btn">D</span>':'';
    const badgeHTML=p.status?`<span class="badge badge-${p.status}">${labelMap[p.status]||p.status}</span>`:'';
    const guessTag=makeGuessTag(p);
    seat.innerHTML=buildCpuSeat(p,isActive,dlrHTML,badgeHTML,guessTag);
    seatsEl.appendChild(seat);
  });
}

function buildCpuSeat(p,isActive,dlrHTML,badgeHTML,guessTag){
  const showHand=G.phase==='showdown';
  const handHTML=showHand
    ?`<div class="cpu-hand-row">${p.hand.map(h=>{const s=h.s||'♣';const isRed=s==='♥'||s==='♦';return `<div class="card cpu-card"><div class="card-corner tl${isRed?' red':''}" style="font-size:0.44rem;">${wToRank(h.w)}<br>${s}</div><div class="card-body">${h.t}</div></div>`;}).join('')}</div>`
    :`<div class="cpu-hand-row"><div class="card cpu-card face-down"></div><div class="card cpu-card face-down"></div></div>`;
  const chipVis=p.bet>0?`<div class="cpu-chips">${chipHTML(p.bet,'12px','4px')}</div>`:'';
  return `<div class="cpu-seat${isActive?' active-turn':''}${p.folded?' folded':''}">
    <div class="cpu-seat-header">
      <div class="cpu-av" style="background:${p.color}22;color:${p.color};border:1px solid ${p.color}44;">${p.initials}</div>
      <span class="cpu-nm">${p.name}${dlrHTML}</span>
      <span class="cpu-stk">$${p.chips}</span>
    </div>
    ${p.bet>0?`<div style="font-size:0.55rem;color:rgba(245,240,232,0.38);font-family:'DM Mono',monospace;">$${p.bet}</div>`:''}
    ${chipVis}${badgeHTML}${guessTag}${handHTML}
  </div>`;
}

function buildHumanSeat(p,isActive,dlrHTML,badgeHTML,guessTag){
  const handHTML=p.folded
    ?`<div class="human-hand-row"><div class="card player-card face-down"></div><div class="card player-card face-down"></div></div>`
    :`<div class="human-hand-row">${p.hand.map(h=>{const s=h.s||'♣';const isRed=s==='♥'||s==='♦';return `<div class="card player-card"><div class="card-corner tl${isRed?' red':''}">${wToRank(h.w)}<br>${s}</div><div class="card-tag">HINT</div><div class="card-body">${h.t}</div><div class="card-corner br${isRed?' red':''}">${s}</div></div>`;}).join('')}</div>`;
  const chipVis=p.bet>0?`<div class="human-chips-row">${chipHTML(p.bet,'18px','6px')}</div>`:'';
  return `<div class="human-seat-d${isActive?' active-turn':''}">
    <div class="human-hdr">
      <div class="human-av" style="background:${p.color}22;color:${p.color};border:1px solid ${p.color}55;">${p.initials}</div>
      <span class="human-nm">${p.name}${dlrHTML}</span>
      <span class="human-stk">$${p.chips}</span>
    </div>
    ${p.folded?`<div style="font-size:0.78rem;color:#e74c3c;margin-bottom:0.3rem;">${t('folded')}</div>`:''}
    ${p.bet>0?`<div style="font-size:0.65rem;color:rgba(245,240,232,0.45);font-family:'DM Mono',monospace;margin-bottom:0.2rem;">Bet: $${p.bet}</div>`:''}
    ${chipVis}${badgeHTML}${guessTag}${handHTML}
  </div>`;
}

function updatePotDisplay(){
  const bets=G.players.reduce((s,p)=>s+p.bet,0);
  const total=G.pot+bets;
  const ch=chipHTML(total,'15px','4px');
  // Desktop
  const pd=document.getElementById('pot-display'); if(pd) pd.textContent=`$${total}`;
  const pc=document.getElementById('pot-chips'); if(pc) pc.innerHTML=ch;
  // Mobile
  const pdm=document.getElementById('pot-display-m'); if(pdm) pdm.textContent=`$${total}`;
  const pcm=document.getElementById('pot-chips-m'); if(pcm) pcm.innerHTML=ch;
}

function updateControlsUI(){
  if(G.phase==='showdown'){disableActionButtons();return;}
  const player=G.players[0];
  const toCall=G.currentBet-player.bet;
  const isMyTurn=G.currentTurnIdx===0&&!player.folded;
  const title=document.getElementById('ctrl-title');
  if(isMyTurn){title.textContent=t('yourTurn');title.style.color='var(--gold)';}
  else{const cur=G.players[G.currentTurnIdx];title.textContent=cur?t('theirTurn',cur.name):'';title.style.color='rgba(245,240,232,0.4)';}
  document.getElementById('btn-call').textContent=`Call ($${toCall})`;
  const qb=document.getElementById('quick-bets');qb.innerHTML='';
  const vals=[G.bigBlind,G.bigBlind*2,Math.floor((G.pot+G.players.reduce((s,p)=>s+p.bet,0))*0.5),player.chips].filter(v=>v>0&&v<=player.chips);
  [...new Set(vals)].slice(0,5).forEach(v=>{
    const b=document.createElement('button');b.className='qb-btn';b.textContent=`$${v}`;
    b.onclick=()=>document.getElementById('bet-input').value=v;qb.appendChild(b);
  });
}

function enableControls(){
  const p=G.players[0],toCall=G.currentBet-p.bet;
  document.getElementById('btn-fold').disabled=false;
  document.getElementById('btn-check').disabled=toCall>0;
  document.getElementById('btn-call').disabled=toCall<=0||p.chips<toCall;
  document.getElementById('btn-raise').disabled=p.chips<=toCall;
}
function disableControls(){disableActionButtons();}
function disableActionButtons(){['btn-fold','btn-check','btn-call','btn-raise'].forEach(id=>document.getElementById(id).disabled=true);}
function closeModal(){document.getElementById('modal').classList.remove('open');}
function log(msg,type){
  const el=document.getElementById('log-area');
  const d=document.createElement('div');d.className='log-entry'+(type?` ${type}`:'');d.textContent=msg;
  el.appendChild(d);el.scrollTop=el.scrollHeight;
}
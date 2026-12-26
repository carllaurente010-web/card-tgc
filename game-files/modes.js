/* modes.js - GAME MODES: Battle Card, Case Battle, Trade, Tournament. Fees and prizes are in the FEES block. */
/* ---------- 11. GAME MODES (MONKEY EXPLANATION) ----------
   Four modes. All of them run offline against computer players (bots).
   - Power of a card  = rarity base + value / 100 (see power()).
   - Battle Card ..... pick 3 cards, best of 3 rounds, higher power wins.
   - Case Battle ..... everyone opens 2 cases, highest total value wins ALL cards.
   - Trade ........... swap one of your cards with a bot trader (fair values).
   - Tournament ...... 3 Battle Card matches in a row (quarter, semi, final).
   Your cards are never lost in Battle Card or Tournament. Only coins move.
   Edit fees and prizes in the FEES block below. */
const POWER_BASE = {Common:10, Uncommon:25, Rare:50, Epic:90, Legendary:150, Mythic:250};
const power = c => Math.round(POWER_BASE[c.rarity] + (c.value0 !== undefined ? c.value0 : c.value) * 0.01);   /* value0 = original value, so editing sell prices never changes battle power */
const FEES = {battleFee:50, battleWin:150, caseBattleCases:2, tourneyFee:250, tourneyChampion:1200, tourneyRunnerUp:300};
const TIERS = [
  {Common:40, Uncommon:30, Rare:20, Epic:8,  Legendary:2, Mythic:0},
  {Common:20, Uncommon:30, Rare:30, Epic:15, Legendary:5, Mythic:0},
  {Common:8,  Uncommon:20, Rare:35, Epic:27, Legendary:10, Mythic:0}
];
const BOTS = ["NoobSlayer","CardKing","LuckyLuna","PixelPro","TurboTim","MegaMia","ShadowSam","GoldGrace","BlockBoss","StarFox99"];
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const shuffled = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
function botCard(tier){
  const w = TIERS[tier]; let total = 0;
  RARITY_LIST.forEach(r => total += (w[r] || 0));
  let roll = Math.random() * total, chosen = "Common";
  for(const r of RARITY_LIST){ if(roll < (w[r] || 0)){ chosen = r; break; } roll -= (w[r] || 0); }
  const pool = CARDS.filter(c => c.rarity === chosen);
  return pool.length ? pickOne(pool) : pickOne(CARDS);
}
function giveCard(id){
  state.inventory.push({uid:uid(), id});
  state.discovered[id] = true;
  const c = cardById(id);
  if(state.best === "None" || RARITIES[c.rarity].order > RARITIES[state.best].order) state.best = c.rarity;
}
function spend(n){
  if(state.coins < n){ toast("You need $" + fmt(n - state.coins) + " more coins."); return false; }
  state.coins -= n; save(); return true;
}

let mv = {name:"menu"};
let bt = null, cbTimer = null;
const MODES = [
  {id:"battle",  tag:"1 VS 1",         name:"Battle Card",  img:"mode_battle",
   desc:"Face off card vs card. Higher power wins the round.",
   meta:["Best of 3","1v1 match","Fee $" + FEES.battleFee + ", win $" + FEES.battleWin]},
  {id:"case",    tag:"2-4 PLAYERS",    name:"Case Battle",  img:"mode_case",
   desc:"Open against opponents. Best pulls take every card.",
   meta:[FEES.caseBattleCases + " cases each","Winner takes all"]},
  {id:"trade",   tag:"TRADE POST",     name:"Trade",        img:"mode_trade",
   desc:"Swap cards with bot traders. Fair deals only.",
   meta:["Direct swap","Fair values"]},
  {id:"tourney", tag:"BRACKET",        name:"Tournament / Arena", img:"mode_tourney",
   desc:"Climb the bracket. Only the champion keeps the crown.",
   meta:["8 players","3 rounds","Fee $" + FEES.tourneyFee + ", prize $" + fmt(FEES.tourneyChampion)]}
];

function modeHead(title, sub){
  return `<button class="back" data-back>BACK</button><h2 class="title">${esc(title)}</h2><p class="subtitle">${sub}</p>`;
}
function pwrBox(card){ return `<span class="pow">PWR ${power(card)}</span>`; }

function renderModes(){
  if(mv.name === "menu") modesMenu();
  else if(mv.name === "pick") pickScreen();
  else if(mv.name === "battle") battleScreen();
  else if(mv.name === "result") resultScreen();
  else if(mv.name === "cbsetup") cbSetup();
  else if(mv.name === "cbplay") cbPlay();
  else if(mv.name === "trade") tradeScreen();
  else if(mv.name === "bracket") bracketScreen();
  app.querySelectorAll("[data-back]").forEach(b => b.onclick = () => { clearInterval(cbTimer); mv = {name:"menu"}; render(); });
}

function modesMenu(){
  app.innerHTML = `
    <h2 class="title">GAME MODES</h2>
    <p class="subtitle">Pick a mode. <b>Put your collection to the test.</b></p>
    <div class="chip-badge"><span class="dot" style="--c:#ffb11f"></span>${MODES.length} modes live</div>
    <div class="modes">${MODES.map(m => `
      <article class="mode" style="--art:url(${IMG[m.img]})">
        <div class="mode-body">
          <span class="mode-tag">${m.tag}</span>
          <h3>${esc(m.name)}</h3>
          <p>${esc(m.desc)}</p>
          <div class="mode-meta">${m.meta.map(x => `<span>${esc(x)}</span>`).join("")}</div>
          <button class="play-btn" data-mode="${m.id}">PLAY</button>
        </div>
      </article>`).join("")}</div>`;
  app.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => startMode(b.dataset.mode));
}

function startMode(id){
  if(id === "battle" || id === "tourney"){
    if(state.inventory.length < 3){ toast("You need at least 3 cards. Open some cases first."); return; }
    mv = {name:"pick", kind:id, picked:[]};
  } else if(id === "case"){
    mv = {name:"cbsetup", caseId:CASES[0].id, players:2};
  } else if(id === "trade"){
    if(!state.inventory.length){ toast("You need a card to trade. Open a case first."); return; }
    mv = {name:"trade", mine:null, offers:[]};
  }
  render();
}

/* ----- picking 3 cards (Battle Card + Tournament) ----- */
function pickScreen(){
  const isT = mv.kind === "tourney";
  const fee = isT ? FEES.tourneyFee : FEES.battleFee;
  const all = stacks().sort((a,b) => power(b.card) - power(a.card));
  const cnt = id => mv.picked.filter(x => x === id).length;
  app.innerHTML = modeHead(isT ? "TOURNAMENT" : "BATTLE CARD",
      `Pick <b>3 cards</b> for your deck (${mv.picked.length}/3). Entry fee <b>$${fee}</b>.`) + `
    <div class="pick-actions">
      <button class="play-btn small" id="goBtn" ${mv.picked.length === 3 ? "" : "disabled"}>START - $${fee}</button>
      <button class="ghost-btn" id="clrBtn">CLEAR PICKS</button>
    </div>
    <div class="grid cards">${all.map(s => `
      <div class="pickwrap" data-pick="${s.id}">${cardHtml(s.card, {count:s.count})}${pwrBox(s.card)}
      ${cnt(s.id) ? `<span class="pbadge">${cnt(s.id)}</span>` : ""}</div>`).join("")}</div>`;
  app.querySelectorAll("[data-pick]").forEach(el => el.onclick = () => {
    const id = el.dataset.pick;
    const owned = state.inventory.filter(c => c.id === id).length;
    if(mv.picked.length < 3 && cnt(id) < owned) mv.picked.push(id);
    else if(mv.picked.length >= 3) toast("Deck is full. Tap CLEAR PICKS to change.");
    else toast("You only own " + owned + " of that card.");
    render();
  });
  $("clrBtn").onclick = () => { mv.picked = []; render(); };
  $("goBtn").onclick = () => {
    if(mv.picked.length !== 3) return;
    if(!spend(fee)) return;
    if(isT){
      mv = {name:"bracket", deck:mv.picked.slice(), stage:0, opp:shuffled(BOTS).slice(0,7)};
      render();
    } else {
      startBattle(mv.picked.slice(), 1, shuffled(BOTS)[0], "BATTLE CARD", res => finishSimple(res));
    }
  };
}

/* ----- the Battle engine (used by Battle Card and Tournament) ----- */
function startBattle(deck, tier, oppName, title, onEnd){
  bt = {deck, hand:deck.slice(), opp:[0,1,2].map(() => botCard(tier).id),
        pw:0, ow:0, round:1, last:null, oppName, title, onEnd};
  mv = {name:"battle"}; render();
}
function playRound(i){
  const me = cardById(bt.hand.splice(i, 1)[0]);
  const op = cardById(bt.opp.splice(Math.floor(Math.random() * bt.opp.length), 1)[0]);
  const pa = power(me) * (0.88 + Math.random() * 0.24);
  let pb = power(op) * (0.88 + Math.random() * 0.24);
  if(typeof cheatOn === "function" && cheatOn("autoWin")) pb = Math.min(pb, pa * 0.5);   /* Cheat Menu: Auto Battle Win */
  let res = "draw";
  if(pa > pb){ res = "win"; bt.pw++; } else if(pb > pa){ res = "lose"; bt.ow++; }
  bt.last = {me, op, res, pa:Math.round(pa), pb:Math.round(pb)};
  render();
}
function nextRound(){
  if(bt.pw >= 2 || bt.ow >= 2 || bt.hand.length === 0){
    const res = bt.pw > bt.ow ? "win" : bt.pw < bt.ow ? "lose" : "draw";
    /* profile stats: every finished match counts as a battle */
    state.battles++; if(res === "win") state.wins++;
    eventOnBattle(res === "win");
    addXp(res === "win" ? 30 : 10); save();
    bt.onEnd(res);
  } else { bt.last = null; bt.round++; render(); }
}
function battleScreen(){
  const L = bt.last;
  const cls = {win:"YOU WIN THE ROUND", lose:"YOU LOSE THE ROUND", draw:"DRAW"};
  app.innerHTML = `
    <h2 class="title">${esc(bt.title)}</h2>
    <p class="subtitle">Round <b>${bt.round}</b> of 3 | You <b>${bt.pw}</b> - <b>${bt.ow}</b> ${esc(bt.oppName)}</p>
    ${L ? `
      <div class="versus">
        <div>${cardHtml(L.me)}<div class="pw-line">POWER ${L.pa}</div></div>
        <div class="vs">VS</div>
        <div>${cardHtml(L.op)}<div class="pw-line">POWER ${L.pb}</div></div>
      </div>
      <div class="round-res ${L.res}">${cls[L.res]}</div>
      <button class="play-btn" id="nextBtn">${(bt.pw >= 2 || bt.ow >= 2 || bt.hand.length === 0) ? "SEE RESULT" : "NEXT ROUND"}</button>
    ` : `
      <div class="chip-badge">${esc(bt.oppName)} is holding ${bt.opp.length} hidden card(s)</div>
      <p class="subtitle">Tap a card to play it.</p>
      <div class="grid cards">${bt.hand.map((id, i) => `
        <div class="pickwrap" data-play="${i}">${cardHtml(cardById(id))}${pwrBox(cardById(id))}</div>`).join("")}</div>
    `}`;
  if(L) $("nextBtn").onclick = nextRound;
  else app.querySelectorAll("[data-play]").forEach(el => el.onclick = () => playRound(+el.dataset.play));
}
function finishSimple(res){
  let pay = 0, line;
  if(res === "win"){ pay = FEES.battleWin; state.gems += 2; line = "You won! Prize $" + fmt(pay) + " and 2 gems."; }
  else if(res === "draw"){ pay = FEES.battleFee; line = "Draw. Your fee of $" + fmt(pay) + " is refunded."; }
  else line = "You lost this time. Better luck next round.";
  state.coins += pay; save();
  mv = {name:"result", title:res === "win" ? "VICTORY" : res === "draw" ? "DRAW" : "DEFEAT", lines:[line, "Score: " + bt.pw + " - " + bt.ow],
        againLabel:"PLAY AGAIN", again:() => startMode("battle")};
  render();
}
function resultScreen(){
  app.innerHTML = `
    <h2 class="title">${esc(mv.title)}</h2>
    <div class="empty">${mv.lines.map(l => `<p style="font-size:18px;margin:6px 0">${esc(l)}</p>`).join("")}
      ${mv.cards ? `<div class="grid cards" style="margin-top:18px">${mv.cards.map(id => cardHtml(cardById(id))).join("")}</div>` : ""}
    </div>
    <div class="pick-actions" style="margin-top:18px">
      ${mv.again ? `<button class="play-btn small" id="againMode">${esc(mv.againLabel || "PLAY AGAIN")}</button>` : ""}
      <button class="ghost-btn" data-back>BACK TO MODES</button>
    </div>`;
  if(mv.again) $("againMode").onclick = mv.again;
}

/* ----- Tournament bracket ----- */
function bracketScreen(){
  const names = ["QUARTERFINAL","SEMIFINAL","FINAL"];
  const t = mv.stage;
  app.innerHTML = modeHead("TOURNAMENT", "Win 3 matches to become champion. Prize <b>$" + fmt(FEES.tourneyChampion) + "</b>.") + `
    <div class="stages">${names.map((n, i) => `<div class="stage ${i < t ? "done" : i === t ? "now" : ""}">${n}<small>${i < t ? "WON" : i === t ? "NEXT" : "LOCKED"}</small></div>`).join("")}</div>
    <div class="chip-badge">Next opponent: ${esc(mv.opp[t])}</div><br>
    <button class="play-btn" id="fightBtn">FIGHT - ${names[t]}</button>`;
  $("fightBtn").onclick = () => startBattle(mv.deck.slice(), Math.min(2, t + 0), mv.opp[t], names[t], res => tourneyEnd(res));
  const saved = mv;
  tourneyEnd = res => {
    if(res === "win"){
      if(saved.stage === 2){
        state.coins += FEES.tourneyChampion; state.gems += 25; addXp(100); save();
        mv = {name:"result", title:"CHAMPION", lines:["You won the tournament!", "Prize: $" + fmt(FEES.tourneyChampion) + " and 25 gems"],
              againLabel:"ENTER AGAIN", again:() => startMode("tourney")};
      } else { saved.stage++; mv = saved; }
    } else {
      let prize = saved.stage === 2 ? FEES.tourneyRunnerUp : 0;
      state.coins += prize; if(saved.stage === 2) state.gems += 5; save();
      mv = {name:"result", title:"ELIMINATED", lines:["You lost in the " + names[saved.stage] + ".", prize ? "Runner-up prize: $" + fmt(prize) : "No prize this time."],
            againLabel:"ENTER AGAIN", again:() => startMode("tourney")};
    }
    render();
  };
}
let tourneyEnd = () => {};

/* ----- Case Battle ----- */
function cbSetup(){
  const c = CASES.find(x => x.id === mv.caseId);
  const entry = c.cost * FEES.caseBattleCases;
  app.innerHTML = modeHead("CASE BATTLE", "Everyone opens <b>" + FEES.caseBattleCases + " cases</b>. Highest total value wins <b>all the cards</b>.") + `
    <div class="chips">${CASES.map(k => `<button class="chip ${k.id === mv.caseId ? "active" : ""}" data-cb="${k.id}">${esc(k.name.replace(" Case",""))} <em>$${fmt(k.cost)}</em></button>`).join("")}</div>
    <div class="chips">${[2,3,4].map(n => `<button class="chip ${n === mv.players ? "active" : ""}" data-pl="${n}">${n} players</button>`).join("")}</div>
    <div class="empty" style="margin:10px 0 16px">
      <h3>${esc(c.name)}</h3>
      <p>Entry fee: <b>$${fmt(entry)}</b> (${FEES.caseBattleCases} x $${fmt(c.cost)})</p>
      <p>Cards up for grabs: <b>${mv.players * FEES.caseBattleCases}</b></p>
    </div>
    <button class="play-btn" id="cbGo" ${state.coins >= entry ? "" : "disabled"}>${state.coins >= entry ? "START BATTLE - $" + fmt(entry) : "NEED $" + fmt(entry)}</button>`;
  app.querySelectorAll("[data-cb]").forEach(b => b.onclick = () => { mv.caseId = b.dataset.cb; render(); });
  app.querySelectorAll("[data-pl]").forEach(b => b.onclick = () => { mv.players = +b.dataset.pl; render(); });
  $("cbGo").onclick = () => {
    if(!spend(entry)) return;
    const names = ["YOU"].concat(shuffled(BOTS).slice(0, mv.players - 1));
    const rows = names.map(n => ({name:n, cards:[0,1].map(() => rollCard(c).id)}));
    rows.forEach(r => r.total = r.cards.reduce((t, id) => t + cardById(id).value, 0));
    const best = Math.max(...rows.map(r => r.total));
    const winner = (typeof cheatOn === "function" && cheatOn("autoWin")) ? rows[0] : pickOne(rows.filter(r => r.total === best));   /* Cheat Menu: Auto Battle Win (rows[0] is YOU) */
    mv = {name:"cbplay", caseName:c.name, rows, winner, shown:0, done:false};
    clearInterval(cbTimer);
    cbTimer = setInterval(() => {
      mv.shown++;
      if(mv.shown >= 3){
        clearInterval(cbTimer); mv.done = true;
        if(winner.name === "YOU"){
          rows.forEach(r => r.cards.forEach(id => giveCard(id)));
          state.gems += 3;
          toast("You won " + rows.length * 2 + " cards and 3 gems!");
        }
        state.battles++; if(winner.name === "YOU") state.wins++;
        eventOnBattle(winner.name === "YOU");
        addXp(winner.name === "YOU" ? 40 : 10);
        save();
      }
      if(tab === "modes") render();
    }, 900);
    render();
  };
}
function cbPlay(){
  const shown = mv.shown;
  app.innerHTML = `
    <h2 class="title">CASE BATTLE</h2>
    <p class="subtitle">${esc(mv.caseName)} | ${mv.rows.length} players</p>
    <div class="cb-cols" style="--n:${mv.rows.length}">${mv.rows.map(r => `
      <div class="cb-col ${mv.done && r === mv.winner ? "win" : ""}">
        <div class="cb-name">${esc(r.name)}</div>
        ${r.cards.map((id, i) => shown > i ? cardHtml(cardById(id)) : `<div class="card locked"><div class="q">?</div></div>`).join("")}
        <div class="cb-total">${shown >= 2 ? "$" + fmt(r.total) : "..."}</div>
      </div>`).join("")}</div>
    ${mv.done ? `
      <div class="round-res ${mv.winner.name === "YOU" ? "win" : "lose"}">${mv.winner.name === "YOU" ? "YOU WIN ALL THE CARDS" : esc(mv.winner.name) + " WINS"}</div>
      <div class="pick-actions"><button class="play-btn small" id="cbAgain">BATTLE AGAIN</button><button class="ghost-btn" data-back>BACK TO MODES</button></div>` : ""}`;
  if(mv.done) $("cbAgain").onclick = () => startMode("case");
}

/* ----- Trade with bot traders ----- */
function makeOffers(card){
  let pool = CARDS.filter(c => c.id !== card.id && c.value >= card.value * 0.85 && c.value <= card.value * 1.3);
  if(pool.length < 3){
    pool = CARDS.filter(c => c.id !== card.id).sort((a,b) => Math.abs(a.value - card.value) - Math.abs(b.value - card.value)).slice(0, 6);
  }
  const names = shuffled(BOTS);
  return shuffled(pool).slice(0, 3).map((c, i) => ({card:c, trader:names[i]}));
}
function tradeScreen(){
  if(!mv.mine){
    const all = stacks().sort((a,b) => b.card.value - a.card.value);
    app.innerHTML = modeHead("TRADE", "Choose <b>one card</b> to trade away.") + `
      <div class="grid cards">${all.map(s => `<div class="pickwrap" data-t="${s.id}">${cardHtml(s.card,{count:s.count})}</div>`).join("")}</div>`;
    app.querySelectorAll("[data-t]").forEach(el => el.onclick = () => {
      mv.mine = el.dataset.t; mv.offers = makeOffers(cardById(mv.mine)); render();
    });
    return;
  }
  const mine = cardById(mv.mine);
  app.innerHTML = modeHead("TRADE", "Traders are bots, so every offer is fair and safe.") + `
    <div class="trade-top"><div class="tt-card">${cardHtml(mine)}</div><div class="vs">FOR</div></div>
    <div class="grid cards">${mv.offers.map((o, i) => {
      const d = o.card.value - mine.value;
      return `<div class="offer">${cardHtml(o.card)}
        <div class="pw-line">${esc(o.trader)} | ${d >= 0 ? "+" : "-"}$${fmt(Math.abs(d))}</div>
        <button class="sell" style="color:#ffc15a;border-color:#a77a1a;background:rgba(60,40,5,.7)" data-acc="${i}">ACCEPT</button></div>`;
    }).join("")}</div>
    <div class="pick-actions" style="margin-top:16px">
      <button class="ghost-btn" id="newOffers">NEW OFFERS</button>
      <button class="ghost-btn" id="otherCard">PICK ANOTHER CARD</button>
    </div>`;
  app.querySelectorAll("[data-acc]").forEach(b => b.onclick = () => {
    const o = mv.offers[+b.dataset.acc];
    const idx = state.inventory.findIndex(c => c.id === mv.mine);
    if(idx < 0){ toast("You no longer own that card."); mv.mine = null; render(); return; }
    state.inventory.splice(idx, 1);
    giveCard(o.card.id); save();
    toast("Traded " + mine.name + " for " + o.card.name + ".");
    mv = {name:"trade", mine:null, offers:[]}; render();
  });
  $("newOffers").onclick = () => { mv.offers = makeOffers(mine); render(); };
  $("otherCard").onclick = () => { mv.mine = null; render(); };
}


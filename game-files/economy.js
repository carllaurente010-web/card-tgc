/* economy.js - GEMS (new currency), XP + LEVELS, PROFILE tab, DAILY REWARD tab, SHOP tab.
   MONKEY EXPLANATION
   - Gems are the premium currency. You earn them from: daily rewards, level ups,
     Battle Card wins, Tournament prizes, Case Battle wins. You spend them in the SHOP.
   - XP comes from opening cases and winning battles. Enough XP = level up (+10 gems, +200 coins).
   - Daily reward: claim once per UTC day. Miss a day and the streak starts over.
   - Real-money buying is NOT in this offline game. Everything in the shop costs gems.
   FEATURE MAP: addXp, rankOf, DAILY, claimDaily, openPack, showReward, spendGems,
                renderProfile, renderDaily, renderShop, tickTimers.
   Edit prices / rewards in the blocks called DAILY, COIN_PACKS, CARD_PACKS, BUNDLES. */

document.documentElement.style.setProperty("--gem", "url(" + IMG.ui_gem1 + ")");   /* gem picture in the top bar */
const XP_BY_RARITY = {Common:5, Uncommon:10, Rare:25, Epic:60, Legendary:150, Mythic:400};
const xpNeed = lvl => 250 + lvl * 70;
const RANKS = [
  {min:1,  name:"BRONZE",   filter:"sepia(1) saturate(2.2) hue-rotate(-12deg) brightness(.85)"},
  {min:5,  name:"SILVER",   filter:"grayscale(1) brightness(1.25)"},
  {min:10, name:"GOLD",     filter:"none"},
  {min:20, name:"PLATINUM", filter:"hue-rotate(150deg) saturate(.8)"},
  {min:35, name:"DIAMOND",  filter:"hue-rotate(190deg) saturate(1.5)"},
  {min:50, name:"MASTER",   filter:"hue-rotate(265deg) saturate(1.4)"}
];
const rankOf = lvl => RANKS.filter(r => lvl >= r.min).pop();
const utcDay = () => Math.floor(Date.now() / 86400000);
const msToMidnight = () => 86400000 - (Date.now() % 86400000);
const hms = ms => { const s = Math.floor(ms / 1000); return [Math.floor(s/3600), Math.floor(s%3600/60), s%60].map(x => String(x).padStart(2,"0")).join(":"); };
const gemIcon = (cls = "") => `<img class="gem-img ${cls}" src="${IMG.ui_gem1}" alt="gems">`;

function addXp(n){
  eventOnXp(n);                      /* Battle Pass XP (only counts while the event is live) */
  state.xp += n; let ups = 0;
  while(state.xp >= xpNeed(state.level)){ state.xp -= xpNeed(state.level); state.level++; state.gems += 10; state.coins += 200; ups++; }
  if(ups) toast("LEVEL UP! You are level " + state.level + " (+" + ups*10 + " gems, +$" + fmt(ups*200) + ")");
}
function spendGems(n){
  if(state.gems < n){ toast("You need " + (n - state.gems) + " more gems."); return false; }
  state.gems -= n; save(); return true;
}

/* ---------- reward popup (shows coins / gems / cards you just got) ---------- */
function showReward(title, lines, ids){
  $("rwTitle").textContent = title;
  $("rwBody").innerHTML = lines.map(l => `<p class="rw-line">${l}</p>`).join("") +
    (ids && ids.length ? `<div class="rw-cards">${ids.map(id => cardHtml(cardById(id))).join("")}</div>` : "");
  $("rewardModal").classList.add("open"); document.body.style.overflow = "hidden";
}
function closeReward(){ $("rewardModal").classList.remove("open"); document.body.style.overflow = ""; render(); }

/* ---------- card packs: 3 cards from the listed cases ---------- */
const CARD_PACKS = [
  {id:"basic", name:"Basic Pack", cost:10, cases:["starter","sweet","jungle","pro"], tint:"none",                       note:"3 cards from the cheap cases"},
  {id:"rare",  name:"Rare Pack",  cost:30, cases:["pro","inferno","shadow"],         tint:"hue-rotate(40deg) saturate(1.3)",  note:"3 cards from Pro, Inferno, Shadow"},
  {id:"epic",  name:"Epic Pack",  cost:80, cases:["legend","prism"],                 tint:"hue-rotate(150deg) saturate(1.5)", note:"3 cards from Legend and Prism"}
];
function openPack(caseIds){
  const ids = [];
  for(let i = 0; i < 3; i++){
    const c = CASES.find(x => x.id === pickOne(caseIds));
    const card = cardById(rollCard(c).id);
    giveCard(card.id); addXp(XP_BY_RARITY[card.rarity] || 5); ids.push(card.id);
  }
  return ids;
}

/* ---------- DAILY REWARD ---------- */
const DAILY = [
  {type:"coins", amt:250,  label:"COINS",     img:"ui_coins"},
  {type:"gems",  amt:50,   label:"GEMS",      img:"ui_gem_p"},
  {type:"pack",  amt:1,    label:"CARD PACK", img:"ui_pack"},
  {type:"coins", amt:500,  label:"COINS",     img:"ui_coins"},
  {type:"pack",  amt:1,    label:"CARD PACK", img:"ui_pack"},
  {type:"gems",  amt:150,  label:"GEMS",      img:"ui_gem_p"},
  {type:"chest", amt:1,    label:"MYTHIC CHEST", img:"ui_chest"}
];
function dailyInfo(){
  const today = utcDay(), d = state.daily;
  const claimed = d.last === today;
  const eff = (d.last === today || d.last === today - 1) ? d.streak : 0;
  const curDay = claimed ? ((d.streak - 1) % 7) + 1 : (eff % 7) + 1;
  return {today, claimed, eff, curDay, shownStreak: claimed ? d.streak : eff};
}
function dailyText(r){
  if(r.type === "chest") return "MYTHIC CHEST";
  if(r.type === "pack") return "1x CARD PACK";
  return fmt(r.amt) + " " + r.label;
}
function claimDaily(){
  const info = dailyInfo();
  if(info.claimed){ toast("Already claimed today. Come back tomorrow."); return; }
  const r = DAILY[info.curDay - 1], lines = [], ids = [];
  if(r.type === "coins"){ state.coins += r.amt; lines.push("+$" + fmt(r.amt) + " coins"); }
  else if(r.type === "gems"){ state.gems += r.amt; lines.push("+" + r.amt + " gems"); }
  else if(r.type === "pack"){ openPack(CARD_PACKS[0].cases).forEach(id => ids.push(id)); lines.push("Your card pack had 3 cards:"); }
  else {
    const prism = CASES.find(x => x.id === "prism");
    const card = cardById(rollCard(prism).id); giveCard(card.id); ids.push(card.id);
    state.gems += 100; state.coins += 1000; addXp(XP_BY_RARITY[card.rarity] || 5);
    lines.push("+100 gems and +$1,000 coins", "Plus one card from the Prism case:");
  }
  state.daily = {last: info.today, streak: info.eff + 1};
  addXp(20); save();
  showReward("DAY " + info.curDay + " REWARD", lines, ids);
}
function renderDaily(){
  const info = dailyInfo(), cd = info.curDay;
  const tile = (r, i) => {
    const day = i + 1;
    const st = (day < cd || (day === cd && info.claimed)) ? "done" : (day === cd ? "today" : "locked");
    return `<div class="dtile ${st}">
      ${st === "today" ? '<span class="today-tag">TODAY</span>' : ""}
      <div class="dday">DAY ${day}</div>
      ${st === "done" ? '<span class="dmark ok"></span>' : st === "locked" ? '<span class="dmark lock"></span>' : ""}
      <img class="dimg" src="${IMG[r.img]}" alt="">
      <div class="damt">${r.type === "pack" ? "1x" : fmt(r.amt)}</div>
      <div class="dlabel">${r.label}</div>
    </div>`;
  };
  const r7 = DAILY[6], st7 = (7 < cd || (7 === cd && info.claimed)) ? "done" : (7 === cd ? "today" : "locked");
  const cur = DAILY[cd - 1];
  app.innerHTML = `
    <div class="daily-head">
      <div><h2 class="title">DAILY REWARD</h2>
      <p class="subtitle">Come back every day.<br>Build your <b>streak</b>, stack your pulls.</p></div>
      <div class="streak"><img src="${IMG.ui_flame}" alt=""><div><b>${info.shownStreak}</b><small>DAY STREAK</small></div></div>
    </div>
    <div class="dgrid">${DAILY.slice(0, 6).map(tile).join("")}
      <div class="dtile wide ${st7}">
        ${st7 === "today" ? '<span class="today-tag">TODAY</span>' : ""}
        <div class="wide-text"><div class="dday">DAY 7</div><div class="wide-title">MYTHIC<br>CHEST</div>
          <div class="wide-sub">Prism card + 100 gems + $1,000</div></div>
        <img class="wide-img" src="${IMG.ui_chest}" alt="">
        ${st7 === "done" ? '<span class="dmark ok"></span>' : st7 === "locked" ? '<span class="dmark lock"></span>' : ""}
      </div>
    </div>
    <button class="play-btn" id="claimBtn" ${info.claimed ? "disabled" : ""}>${info.claimed ? "CLAIMED TODAY" : "CLAIM  |  DAY " + cd + "  -  " + dailyText(cur)}</button>
    <div class="next-reward">Next reward in <b id="dailyTimer">${hms(msToMidnight())}</b></div>
    <div class="foot-note">Rewards reset daily at midnight UTC.</div>`;
  $("claimBtn").onclick = claimDaily;
}

/* ---------- SHOP (everything costs gems) ---------- */
const COIN_PACKS = [
  {coins:1000,  gems:5,  extra:"",          badge:"",           img:"ui_coin1"},
  {coins:5500,  gems:25, extra:"+10% EXTRA", badge:"POPULAR",    img:"ui_coin2"},
  {coins:13000, gems:50, extra:"+30% EXTRA", badge:"BEST VALUE", img:"ui_coin3"}
];
const BUNDLES = [
  {id:"b1", tag:"STARTER BUNDLE",   name:"Starter Pack",   desc:"2x Starter Cases + 1,000 Coins", gems:15, was:30, img:"ui_bundle1", cls:"b-blue",
   give:{tokens:{starter:2}, coins:1000}},
  {id:"b2", tag:"LEGENDARY BUNDLE", name:"Legendary Vault", desc:"1x Legend Case + 2,000 Coins",   gems:40, was:80, img:"ui_bundle2", cls:"b-purple",
   give:{tokens:{legend:1}, coins:2000}}
];
function buyBundle(id){
  const b = BUNDLES.find(x => x.id === id), today = utcDay();
  if(state.shop.day !== today) state.shop = {day:today, bought:{}};
  if(state.shop.bought[id]){ toast("Already bought today. It comes back tomorrow."); return; }
  if(!spendGems(b.gems)) return;
  state.shop.bought[id] = true;
  Object.keys(b.give.tokens).forEach(k => state.tokens[k] = (state.tokens[k] || 0) + b.give.tokens[k]);
  state.coins += b.give.coins; save();
  showReward("BUNDLE BOUGHT", ["+" + b.desc, "Free case tokens show up as OPEN FREE on the Cases tab."], []);
}
function renderShop(){
  if(state.shop.day !== utcDay()) state.shop = {day:utcDay(), bought:{}};
  app.innerHTML = `
    <h2 class="title">SHOP</h2>
    <p class="subtitle">Top up and power up.<br>Coins open cases. <b>Gems</b> unlock the rare stuff.</p>
    <div class="chip-badge">${gemIcon("tiny")} You have <b style="color:#fff">${fmt(state.gems)}</b> gems</div>

    <div class="shop-sec"><span class="sec-ico coin">$</span><h3>COINS</h3><em>Pay with gems</em></div>
    <div class="shop-row">${COIN_PACKS.map((p, i) => `
      <div class="shop-card">${p.badge ? `<span class="s-badge ${i === 2 ? "gold" : ""}">${p.badge}</span>` : ""}
        <img class="s-img" src="${IMG[p.img]}" alt="">
        <div class="s-big">${fmt(p.coins)}</div><div class="s-small">COINS</div>
        ${p.extra ? `<div class="s-extra">${p.extra}</div>` : '<div class="s-extra none"></div>'}
        <button class="s-buy orange" data-coin="${i}">${gemIcon("tiny")} ${p.gems}</button></div>`).join("")}</div>

    <div class="shop-sec"><span class="sec-ico">${gemIcon("tiny")}</span><h3>CARD PACKS</h3><em>3 cards each</em></div>
    <div class="shop-row">${CARD_PACKS.map((p, i) => `
      <div class="shop-card">
        <img class="s-img pack" src="${IMG.ui_pack}" style="filter:${p.tint}" alt="">
        <div class="s-big small">${esc(p.name)}</div><div class="s-small">${esc(p.note)}</div>
        <button class="s-buy blue" data-pack="${i}">${gemIcon("tiny")} ${p.cost}</button></div>`).join("")}</div>

    <div class="shop-sec"><span class="sec-ico"><img class="gem-img tiny" src="${IMG.ui_pack}" alt=""></span><h3>SPECIAL BUNDLES</h3><em>Resets daily</em></div>
    ${BUNDLES.map(b => { const got = state.shop.bought[b.id]; return `
      <div class="bundle ${b.cls}" style="--art:url(${IMG[b.img]})">
        <div class="b-body"><span class="b-tag">${b.tag}</span><h4>${b.name}</h4><p>${b.desc}</p>
          <div class="b-price">${gemIcon("tiny")} ${b.gems} <s>${b.was}</s></div>
          <div class="b-time">Ends in <b class="shopTimer">${hms(msToMidnight())}</b></div></div>
        <button class="b-buy" data-bundle="${b.id}" ${got ? "disabled" : ""}>${got ? "BOUGHT" : "BUY"}</button>
      </div>`; }).join("")}
    <div class="foot-note">Gems come from daily rewards, level ups and battle wins. This offline game has no real-money purchases.</div>`;
  app.querySelectorAll("[data-coin]").forEach(b => b.onclick = () => {
    const p = COIN_PACKS[+b.dataset.coin];
    if(!spendGems(p.gems)) return;
    state.coins += p.coins; save(); render(); toast("Bought $" + fmt(p.coins) + " coins.");
  });
  app.querySelectorAll("[data-pack]").forEach(b => b.onclick = () => {
    const p = CARD_PACKS[+b.dataset.pack];
    if(!spendGems(p.cost)) return;
    const ids = openPack(p.cases); save();
    showReward(p.name.toUpperCase(), ["Your pack had 3 cards:"], ids);
  });
  app.querySelectorAll("[data-bundle]").forEach(b => b.onclick = () => buyBundle(b.dataset.bundle));
}

/* ---------- PROFILE ---------- */
let profView = "main";
function bestCard(){
  const owned = state.inventory.map(c => cardById(c.id));
  if(!owned.length) return null;
  if(state.equipped && owned.some(c => c.id === state.equipped)) return cardById(state.equipped);
  return owned.sort((a, b) => power(b) - power(a))[0];
}
function renderProfile(){
  if(profView === "pick"){
    const all = stacks().sort((a, b) => power(b.card) - power(a.card));
    app.innerHTML = `<button class="back" id="profBack">BACK</button><h2 class="title">CHANGE CARD</h2>
      <p class="subtitle">Tap a card to show it on your profile.</p>
      <div class="grid cards">${all.map(s => `<div class="pickwrap" data-eq="${s.id}">${cardHtml(s.card, {count:s.count})}${pwrBox(s.card)}</div>`).join("")}</div>`;
    $("profBack").onclick = () => { profView = "main"; render(); };
    app.querySelectorAll("[data-eq]").forEach(el => el.onclick = () => { state.equipped = el.dataset.eq; save(); profView = "main"; render(); });
    return;
  }
  const rk = rankOf(state.level), need = xpNeed(state.level), pct = Math.min(100, Math.round(state.xp / need * 100));
  const found = CARDS.filter(c => state.discovered[c.id]).length, cpct = Math.round(found / CARDS.length * 100);
  const byR = {}; state.inventory.forEach(c => { const r = cardById(c.id).rarity; byR[r] = (byR[r] || 0) + 1; });
  const winRate = state.battles ? Math.round(state.wins / state.battles * 100) : 0;
  const since = new Date(state.since).toLocaleDateString("en-US", {month:"short", year:"numeric"});
  const best = bestCard();
  app.innerHTML = `
    <div class="prof-hero">
      <button class="gear" id="renameBtn" title="Change name">EDIT</button>
      <div class="avatar"><img src="${IMG.ui_avatar}" alt=""><span class="online"></span></div>
      <div class="prof-info">
        <h2>${esc(state.name)}</h2>
        <div class="handle">@${esc(state.name.toLowerCase().replace(/\s+/g, "_"))}</div>
        <div class="since">Member since ${since}</div>
        <div class="lvl-row"><span>LEVEL</span><b>${state.level}</b><span class="lvl-pill">LVL ${state.level}</span></div>
      </div>
      <div class="rank"><img src="${IMG.ui_crest}" style="filter:${rk.filter}" alt=""><div><b>${rk.name}</b><small>RANK</small></div></div>
      <div class="xp-box"><span>XP</span><div class="bar"><div style="width:${pct}%"></div></div>
        <div class="xp-txt"><b>${fmt(state.xp)} / ${fmt(need)} XP</b><small>${fmt(need - state.xp)} XP to Level ${state.level + 1}</small></div></div>
    </div>
    <div class="stat3">
      <div><img class="s-ico" src="${IMG.ui_layers}" alt=""><b>${fmt(state.inventory.length)}</b><small>CARDS OWNED</small></div>
      <div><img class="s-ico" src="${IMG.ui_swords}" alt=""><b>${fmt(state.battles)}</b><small>BATTLES</small></div>
      <div><img class="s-ico" src="${IMG.ui_cup}" alt=""><b>${fmt(state.wins)}</b><small>WINS</small><em>${winRate}% WIN RATE</em></div>
    </div>
    <div class="prog-card">
      <div class="prog-top"><h3>Collection Progress</h3><span><b>${found} / ${CARDS.length}</b> <em>${cpct}%</em></span></div>
      <div class="bar big"><div style="width:${cpct}%"></div></div>
      <div class="rar-row">${["Mythic","Legendary","Epic","Rare","Uncommon","Common"].map(r => `<div><span class="dot" style="--c:${RARITIES[r].color}"></span>${r.toUpperCase()}<b style="color:${RARITIES[r].color}">${byR[r] || 0}</b></div>`).join("")}</div>
      <button class="view-all" id="viewAll">View full collection  &gt;</button>
    </div>
    <div class="eq-card">
      <div class="eq-top"><span>EQUIPPED BEST CARD</span>${best ? '<em class="eq-badge">EQUIPPED</em>' : ""}</div>
      ${best ? `<div class="eq-body"><div class="eq-art">${cardHtml(best)}</div>
        <div class="eq-info"><h3>${esc(best.name)}</h3><span class="eq-rar" style="color:${RARITIES[best.rarity].color}">${best.rarity.toUpperCase()}</span>
          <p>${esc(best.title)}. Worth $${fmt(best.value)} - your strongest pull.</p>
          <div class="eq-stats"><div><small>POWER</small><b>${power(best)}</b></div><div><small>HP</small><b>${Math.round(power(best) * 0.9)}</b></div><div><small>VALUE</small><b>${fmt(best.value)}</b></div></div></div></div>
        <button class="change-btn" id="chgBtn">CHANGE CARD</button>`
      : `<div class="empty" style="margin-top:12px"><p>Open a case to get your first card.</p></div>`}
    </div>`;
  $("renameBtn").onclick = () => {
    const nn = prompt("Your player name (max 16 characters):", state.name);
    if(nn && nn.trim()){ state.name = nn.trim().slice(0, 16); save(); render(); }
  };
  $("viewAll").onclick = () => { tab = "collection"; render(); };
  if(best) $("chgBtn").onclick = () => { profView = "pick"; render(); };
}

/* ---------- live countdown timers (update every second without redrawing) ---------- */
let lastUtcDay = utcDay();
setInterval(() => {
  const t = hms(msToMidnight());
  const d = document.getElementById("dailyTimer"); if(d) d.textContent = t;
  document.querySelectorAll(".shopTimer").forEach(e => e.textContent = t);
  if(utcDay() !== lastUtcDay){ lastUtcDay = utcDay(); if(["daily", "shop"].includes(tab) && !$("rewardModal").classList.contains("open")) render(); }
}, 1000);
$("rwOk").onclick = closeReward;

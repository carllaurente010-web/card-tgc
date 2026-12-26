/* events.js - LIMITED-TIME EVENTS (the EVENTS tab).
   MONKEY EXPLANATION
   - The event runs on the REAL clock (UTC). It is ON for 3 days (Mon, Tue, Wed) and OFF for 4 days,
     then it comes back by itself every week. Change the schedule in EVENT_CFG below.
   - When it ENDS: missions, shop and pass lock, unspent Ember Shards vanish, unclaimed rewards are lost.
     Event cards you already own stay in your collection forever.
   - When it COMES BACK: everything starts fresh (new cycle) and the countdown starts again.
   - Ember Shards come from opening cases while the event is live.
   FEATURE MAP: eventStatus, ensureEvent, eventOnCase/eventOnBattle/eventOnXp (called by other files),
                MISSIONS, MILESTONES, PASS, openDragonPack, rollBoosted, renderEvents, tickEvent. */

const EVENT_CFG = {cycleDays:7, activeDays:3, anchorDay:4};   /* anchorDay 4 = a Monday 00:00 UTC. */
const THE_EVENT = {id:"dragon", title:"MYTHIC", gold:"DRAGON", desc:"Pull exclusive Dragon cards. Earn ember shards and unlock the Mythic chest."};
const PASS_TIER_XP = 150, PASS_MULT = 2;                      /* pass XP = normal XP x 2, 150 per tier */
const DAY_MS = 86400000;
const EVENT_POOL = CARDS.filter(c => c.event === "dragon");
let EMBER_PACK_COST = 250, SHARD_COST = 400; const SHARD_LIMIT = 2;   /* prices are "let" so the Cheat Menu price editor can change them */

function eventStatus(now = Date.now()){
  const cyc = Math.floor((now / DAY_MS - EVENT_CFG.anchorDay) / EVENT_CFG.cycleDays);
  const start = (EVENT_CFG.anchorDay + cyc * EVENT_CFG.cycleDays) * DAY_MS;
  const end = start + EVENT_CFG.activeDays * DAY_MS;
  const nextStart = start + EVENT_CFG.cycleDays * DAY_MS;
  const active = now >= start && now < end;
  return {active, cycle:cyc, start, end, nextStart, msLeft:end - now, msUntil:nextStart - now};
}
const freshEvent = cycle => ({cycle, ember:0, emberTotal:0, prog:{cases:0, epic:0, battles:0},
                              mClaimed:{}, msClaimed:{}, passXp:0, passClaimed:{}, shardBought:0});
function ensureEvent(){
  const st = eventStatus();
  if(!state.event || typeof state.event !== "object" || !state.event.prog) state.event = freshEvent(-1);
  if(st.active && state.event.cycle !== st.cycle){ state.event = freshEvent(st.cycle); save(); }   /* new event = clean start */
  return st;
}
const evLive = () => { const s = ensureEvent(); return s.active && state.event.cycle === s.cycle; };

/* ---- hooks called from game.js / modes.js / economy.js ---- */
function eventOnCase(card){
  if(typeof royalOnCase === "function") royalOnCase(card);
  if(typeof galaxyOnCase === "function") galaxyOnCase(card);
  if(!evLive()) return;
  const e = state.event, gain = 15 + ({Epic:20, Legendary:40, Mythic:100}[card.rarity] || 0);
  e.prog.cases++; if(RARITIES[card.rarity].order >= 4) e.prog.epic++;
  e.ember += gain; e.emberTotal += gain;
}
/* the Royal Pass event (event_royal.js) listens too */
function eventOnBattle(win){
  if(typeof royalOnBattle === "function") royalOnBattle(win);
  if(typeof galaxyOnBattle === "function") galaxyOnBattle(win);
  if(evLive() && win) state.event.prog.battles++;
}
function eventOnXp(n){ if(evLive()) state.event.passXp += n * PASS_MULT; }

/* ---- Epic Shard boost: next 3 case openings are Epic or better ---- */
function rollBoosted(c){
  let p = rollCard(c);
  for(let i = 0; i < 80 && RARITIES[cardById(p.id).rarity].order < 4; i++) p = rollCard(c);
  return p;
}

/* ---- event card rolling ---- */
const EV_W = {Common:30, Uncommon:28, Rare:22, Epic:12, Legendary:6, Mythic:2};
function rollEventCard(minOrder){
  const rs = RARITY_LIST.filter(r => RARITIES[r].order >= minOrder && EVENT_POOL.some(c => c.rarity === r));
  let total = 0; rs.forEach(r => total += EV_W[r]);
  let roll = Math.random() * total, ch = rs[rs.length - 1];
  for(const r of rs){ if(roll < EV_W[r]){ ch = r; break; } roll -= EV_W[r]; }
  return pickOne(EVENT_POOL.filter(c => c.rarity === ch));
}
function openDragonPack(){
  const ids = [rollEventCard(3).id, rollEventCard(1).id, rollEventCard(1).id];
  ids.forEach(id => { giveCard(id); addXp(XP_BY_RARITY[cardById(id).rarity] || 5); });
  return ids;
}
const dragonMythic = () => pickOne(EVENT_POOL.filter(c => c.rarity === "Mythic")).id;

/* ---- rewards (one place that knows how to hand out every kind of prize) ---- */
function grant(r){
  const lines = [], ids = [];
  if(r.coins){ state.coins += r.coins; lines.push("+$" + fmt(r.coins) + " coins"); }
  if(r.gems){ state.gems += r.gems; lines.push("+" + r.gems + " gems"); }
  if(r.pack){ const p = CARD_PACKS.find(x => x.id === r.pack); openPack(p.cases).forEach(i => ids.push(i)); lines.push(p.name + ":"); }
  if(r.dragonPack){ openDragonPack().forEach(i => ids.push(i)); lines.push("Dragon Pack:"); }
  if(r.mythic){ const id = dragonMythic(); giveCard(id); ids.push(id); lines.push("Exclusive Mythic Dragon:"); }
  save(); return {lines, ids};
}
const rewText = r => [r.coins && "$" + fmt(r.coins), r.gems && r.gems + " gems", r.pack && (r.pack === "epic" ? "Epic Pack" : "Basic Pack"), r.dragonPack && "Dragon Pack", r.mythic && "Mythic Dragon"].filter(Boolean).join(" + ");

const MISSIONS = [
  {id:"m1", title:"Open 3 Cases",         sub:"Progress in any case",     goal:3,   get:e => e.prog.cases,     icon:"ev_m1", rew:{coins:300}},
  {id:"m2", title:"Pull an Epic or better", sub:"Any rarity Epic+ counts",  goal:1,   get:e => e.prog.epic,      icon:"ev_m2", rew:{gems:25}},
  {id:"m3", title:"Earn 500 Ember Shards", sub:"From case openings",       goal:500, get:e => e.emberTotal,     icon:"ev_m3", rew:{dragonPack:1}},
  {id:"m4", title:"Win 2 Battles",         sub:"Battle Card or Tournament", goal:2,   get:e => e.prog.battles,   icon:"ev_m1", rew:{coins:400}}
];
const MILESTONES = [
  {at:250,  rew:{coins:200}}, {at:500, rew:{dragonPack:1}}, {at:1000, rew:{gems:50}}, {at:1500, rew:{mythic:1, gems:100}}
];
const PASS = [
  {coins:100},{gems:5},{coins:200},{gems:5},{pack:"basic"},{coins:300},{gems:10},{coins:400},{gems:10},{pack:"rare"},
  {coins:500},{gems:15},{coins:800},{pack:"epic"},{mythic:1, gems:50}
];
const passTier = e => Math.min(PASS.length, Math.floor(e.passXp / PASS_TIER_XP));

function dragonClaimable(){
  if(!evLive()) return false;
  const e = state.event;
  return MISSIONS.some(m => m.get(e) >= m.goal && !e.mClaimed[m.id]) ||
         MILESTONES.some(m => e.emberTotal >= m.at && !e.msClaimed[m.at]) ||
         PASS.some((r, i) => passTier(e) > i && !e.passClaimed[i]);
}

/* ---- screens ---- */
let evView = "main", evShowAll = false;
const cdBox = (id, v, l) => `<div class="cd"><b id="${id}">${String(v).padStart(2,"0")}</b><small>${l}</small></div>`;
function splitMs(ms){ const s = Math.max(0, Math.floor(ms / 1000)); return {d:Math.floor(s/86400), h:Math.floor(s%86400/3600), m:Math.floor(s%3600/60), s:s%60}; }
function fmtWhen(t){ return new Date(t).toLocaleString("en-US", {month:"short", day:"numeric"}) + " \u2022 " + new Date(t).toLocaleTimeString("en-US", {hour:"numeric", minute:"2-digit"}); }

function renderDragonEvent(){
  const st = ensureEvent(), e = state.event, live = st.active;
  if(evView !== "main" && !live) evView = "main";
  if(evView === "rewards") return evRewards(e);
  if(evView === "pass") return evPass(e);
  const t = splitMs(live ? st.msLeft : st.msUntil);
  const owned = EVENT_POOL.filter(c => state.discovered[c.id]).length;
  let html = `
    <div class="ev-hero ${live ? "" : "ended"}" style="--art:url(${IMG.ev_hero})">
      <div class="ev-body">
        <span class="ev-tag">${live ? "LIMITED TIME" : "EVENT ENDED"}</span>
        <h2>${THE_EVENT.title} <span>${THE_EVENT.gold}</span></h2>
        <div class="ev-sub">E V E N T</div>
        <p>${live ? THE_EVENT.desc : "The dragons flew away. The event comes back by itself - missions, shop and pass reopen with fresh progress."}</p>
        <div class="ev-ends">${live ? "ENDS IN" : "RETURNS IN"}</div>
        <div class="cds">${cdBox("evD", t.d, "DAYS")}<i>:</i>${cdBox("evH", t.h, "HRS")}<i>:</i>${cdBox("evM", t.m, "MIN")}<i>:</i>${cdBox("evS", t.s, "SEC")}</div>
        ${live ? '<button class="view-rew" id="viewRew">VIEW REWARDS</button>' : ""}
        <div class="ev-date">${live ? "Ends " + fmtWhen(st.end) : "Back " + fmtWhen(st.nextStart)}</div>
      </div>
    </div>`;
  if(!live){
    html += `<div class="prog-card"><div class="prog-top"><h3>Your Dragon Cards</h3><span><b>${owned} / ${EVENT_POOL.length}</b></span></div>
      <div class="bar big"><div style="width:${Math.round(owned / EVENT_POOL.length * 100)}%"></div></div>
      <p style="color:#8da0c6;font-size:14px;line-height:1.5">Event cards stay in your collection forever. Missions, the Ember shop and the Battle Pass are locked until the event returns. Unspent Ember Shards and unclaimed rewards are gone.</p></div>`;
    $("evBody").innerHTML = html; return;
  }
  const done = MISSIONS.filter(m => e.mClaimed[m.id] || m.get(e) >= m.goal).length;
  html += `<div class="ev-sec"><i></i><h3>EVENT MISSIONS</h3><em>${done} / ${MISSIONS.length} COMPLETE</em></div><div class="ev-list">` +
    MISSIONS.map(m => {
      const v = Math.min(m.get(e), m.goal), ok = m.get(e) >= m.goal, got = e.mClaimed[m.id];
      return `<div class="ev-row"><img class="ev-ico" src="${IMG[m.icon]}" alt="">
        <div class="ev-mid"><b>${m.title}</b><small>${m.sub}</small>
          <div class="bar"><div style="width:${Math.round(v / m.goal * 100)}%"></div><span>${v} / ${m.goal}</span></div></div>
        <div class="ev-rew">${rewText(m.rew)}</div>
        ${got ? '<button class="ev-btn off" disabled>CLAIMED</button>' : ok ? `<button class="ev-btn" data-mis="${m.id}">CLAIM</button>` : `<button class="ev-btn off" disabled>${v} / ${m.goal}</button>`}
      </div>`; }).join("") + `</div>
    <div class="ev-sec"><i></i><h3>EVENT SHOP</h3><em class="ember-chip"><img class="gem-img tiny" src="${IMG.ev_ember}" alt=""> Ember: <b>${fmt(e.ember)}</b></em></div>
    <div class="shop-row two">
      <div class="shop-card ev-shop"><span class="s-badge red">EXCLUSIVE</span><img class="s-img" src="${IMG.ev_chest}" alt="">
        <div class="s-big small">Dragon Pack</div><div class="s-small">3 dragon cards, Rare+ guaranteed</div>
        <button class="s-buy red" id="buyDragon" ${e.ember >= EMBER_PACK_COST ? "" : "disabled"}><img class="gem-img tiny" src="${IMG.ev_ember}" alt=""> ${EMBER_PACK_COST}</button></div>
      <div class="shop-card ev-shop"><span class="s-badge blue">LIMITED ${e.shardBought}/${SHARD_LIMIT}</span><img class="s-img" src="${IMG.ev_shard}" alt="">
        <div class="s-big small">Epic Shard x3</div><div class="s-small">Next 3 case openings are Epic+ (${state.boost || 0} left)</div>
        <button class="s-buy orange" id="buyShard" ${e.shardBought >= SHARD_LIMIT ? "disabled" : ""}><span class="mini-coin">$</span> ${SHARD_COST}</button></div>
    </div>
    <div class="foot-note">Unspent Ember Shards vanish when the event ends.</div>`;
  const tier = passTier(e), into = e.passXp - tier * PASS_TIER_XP;
  const show = [], from = Math.max(1, Math.min(tier - 1, PASS.length - 5));
  for(let i = from; i < from + 6 && i <= PASS.length; i++) show.push(i);
  html += `<div class="ev-sec"><i></i><h3>BATTLE PASS</h3><em class="tier-chip">TIER ${tier}</em></div>
    <div class="pass-card"><div class="pass-track">${show.map((i, k) => `<div class="node ${i <= tier ? "on" : ""} ${i === tier ? "cur" : ""}">${i}</div>${k < show.length - 1 ? `<span class="seg ${i < tier ? "on" : ""}"></span>` : ""}`).join("")}</div>
      <div class="pass-row"><span>${tier >= PASS.length ? "MAX TIER" : into + " / " + PASS_TIER_XP + " XP"}</span><span>${tier < PASS.length ? "Next: " + rewText(PASS[tier]) : "All tiers reached"}</span></div>
      <div class="pass-foot"><span>Reach Tier ${PASS.length} to earn an exclusive <b>Mythic Dragon</b> card.</span><button class="view-pass" id="viewPass">VIEW PASS</button></div></div>`;
  $("evBody").innerHTML = html;
  const vr = $("viewRew"); if(vr) vr.onclick = () => { evView = "rewards"; render(); };
  $("viewPass").onclick = () => { evView = "pass"; render(); };
  $("evBody").querySelectorAll("[data-mis]").forEach(b => b.onclick = () => {
    const m = MISSIONS.find(x => x.id === b.dataset.mis); if(!evLive() || e.mClaimed[m.id]) return;
    e.mClaimed[m.id] = true; const g = grant(m.rew); showReward("MISSION COMPLETE", g.lines, g.ids);
  });
  $("buyDragon").onclick = () => {
    if(!evLive()) return; if(e.ember < EMBER_PACK_COST){ toast("Not enough ember shards."); return; }
    e.ember -= EMBER_PACK_COST; const ids = openDragonPack(); save(); showReward("DRAGON PACK", ["Your pack had 3 dragon cards:"], ids);
  };
  $("buyShard").onclick = () => {
    if(!evLive() || e.shardBought >= SHARD_LIMIT) return;
    if(!spend(SHARD_COST)) return;
    e.shardBought++; state.boost = (state.boost || 0) + 3; save(); render(); toast("Epic Shards ready: next 3 openings are Epic or better.");
  };
}
function evRewards(e){
  $("evBody").innerHTML = `<button class="back" id="evBack">BACK</button><h2 class="title">EVENT REWARDS</h2>
    <p class="subtitle">Earn <b>Ember Shards</b> by opening cases. Total earned: <b>${fmt(e.emberTotal)}</b></p>
    <div class="ev-list">${MILESTONES.map(m => { const ok = e.emberTotal >= m.at, got = e.msClaimed[m.at];
      return `<div class="ev-row"><div class="ev-mid"><b>${fmt(m.at)} Ember Shards</b><small>${rewText(m.rew)}</small>
        <div class="bar"><div style="width:${Math.min(100, Math.round(e.emberTotal / m.at * 100))}%"></div><span>${Math.min(e.emberTotal, m.at)} / ${m.at}</span></div></div>
        ${got ? '<button class="ev-btn off" disabled>CLAIMED</button>' : ok ? `<button class="ev-btn" data-ms="${m.at}">CLAIM</button>` : '<button class="ev-btn off" disabled>LOCKED</button>'}</div>`; }).join("")}</div>
    <div class="ev-sec"><i></i><h3>DRAGON CARDS</h3><em>${EVENT_POOL.filter(c => state.discovered[c.id]).length} / ${EVENT_POOL.length} found</em></div>
    <div class="grid cards">${EVENT_POOL.slice().sort((a, b) => RARITIES[b.rarity].order - RARITIES[a.rarity].order).map(c => state.discovered[c.id] ? cardHtml(c) : `<div class="card locked"><div class="q">?</div><div class="card-info"><div class="lock-row">LOCKED<small>${c.rarity.toUpperCase()}</small></div></div></div>`).join("")}</div>`;
  $("evBack").onclick = () => { evView = "main"; render(); };
  $("evBody").querySelectorAll("[data-ms]").forEach(b => b.onclick = () => {
    const m = MILESTONES.find(x => x.at === +b.dataset.ms); if(!evLive() || e.msClaimed[m.at]) return;
    e.msClaimed[m.at] = true; const g = grant(m.rew); showReward("MILESTONE REWARD", g.lines, g.ids);
  });
}
function evPass(e){
  const tier = passTier(e);
  $("evBody").innerHTML = `<button class="back" id="evBack">BACK</button><h2 class="title">BATTLE PASS</h2>
    <p class="subtitle">Tier <b>${tier}</b> of ${PASS.length}. Earn pass XP from opening cases, battles and daily rewards (${PASS_TIER_XP} per tier).</p>
    <div class="ev-list">${PASS.map((r, i) => { const n = i + 1, ok = tier >= n, got = e.passClaimed[i];
      return `<div class="ev-row ${n === PASS.length ? "gold" : ""}"><div class="node ${ok ? "on" : ""}">${n}</div><div class="ev-mid"><b>${rewText(r)}</b><small>${ok ? "Unlocked" : "Needs " + n * PASS_TIER_XP + " pass XP"}</small></div>
        ${got ? '<button class="ev-btn off" disabled>CLAIMED</button>' : ok ? `<button class="ev-btn" data-tier="${i}">CLAIM</button>` : '<button class="ev-btn off" disabled>LOCKED</button>'}</div>`; }).join("")}</div>`;
  $("evBack").onclick = () => { evView = "main"; render(); };
  $("evBody").querySelectorAll("[data-tier]").forEach(b => b.onclick = () => {
    const i = +b.dataset.tier; if(!evLive() || e.passClaimed[i] || passTier(e) <= i) return;
    e.passClaimed[i] = true; const g = grant(PASS[i]); showReward("PASS TIER " + (i + 1), g.lines, g.ids);
  });
}


/* ======== EVENT HUB: every event gets its own sub-tab inside the EVENTS tab ========
   MONKEY: to add another event later, add one line in EVENT_TABS and write its render function. */
let evTab = "dragon";
const EVENT_TABS = [
  {id:"dragon", label:"DRAGON",     live:() => eventStatus().active, alert:() => dragonClaimable(), render:() => renderDragonEvent()},
  {id:"royal",  label:"ROYAL PASS", live:() => royalStatus().active, alert:() => royalClaimable(),  render:() => renderRoyalEvent()},
  {id:"galaxy", label:"GALAXY PASS", live:() => galaxyStatus().active, alert:() => galaxyClaimable(), render:() => renderGalaxyEvent()}
];
const eventClaimable = () => EVENT_TABS.some(t => t.alert());
const anyEventLive = () => EVENT_TABS.some(t => t.live());
function renderEvents(){
  ensureEvent(); ensureRoyal(); ensureGalaxy();
  app.innerHTML = `<div class="evtabs">${EVENT_TABS.map(t => `<button class="evtab ${t.id === evTab ? "active" : ""}" data-evtab="${t.id}">
      <span class="live-dot ${t.live() ? "on" : ""}"></span>${t.label}${t.alert() ? '<i class="evalert"></i>' : ""}</button>`).join("")}</div><div id="evBody"></div>`;
  app.querySelectorAll("[data-evtab]").forEach(b => b.onclick = () => { evTab = b.dataset.evtab; evView = "main"; ryView = "main"; gxView = "main"; render(); });
  EVENT_TABS.find(t => t.id === evTab).render();
}

/* ---- live countdown + auto open/close (checks every second) ---- */
let evWasLive = eventStatus().active;
setInterval(() => {
  const st = eventStatus(), t = splitMs(st.active ? st.msLeft : st.msUntil);
  const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = String(v).padStart(2, "0"); };
  set("evD", t.d); set("evH", t.h); set("evM", t.m); set("evS", t.s);
  if(st.active !== evWasLive){            /* event just started or just ended */
    evWasLive = st.active; ensureEvent();
    if(tab === "events" && !$("rewardModal").classList.contains("open")) render();
    toast(st.active ? "The Dragon Event is back!" : "The Dragon Event has ended.");
  }
}, 1000);

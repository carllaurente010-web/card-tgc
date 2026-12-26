/* event_royal.js - the ROYAL PREMIUM PASS event (second sub-tab inside EVENTS).
   MONKEY EXPLANATION
   - Runs on the REAL clock (UTC): ON for 7 days, OFF for 7 days, then it comes back. Edit ROYAL_CFG below.
   - You earn CROWN TOKENS every time you open a case while it is live. Tokens fill the Rewards Track
     (15 tiers, 150 tokens per tier). There is a FREE row and a PREMIUM row.
   - The PREMIUM row needs the Royal Premium Pass (costs gems - no real money in this offline game).
     The pass also gives the exclusive Mythic card AURELIUS at tier 15.
   - When the event ends everything locks and unclaimed rewards are lost. Cards you own stay forever.
   - When it comes back, it starts fresh and you can buy the pass again.
   FEATURE MAP: royalStatus, ensureRoyal, royalOnCase/royalOnBattle (called from events.js),
                RMISSIONS, FREE_TRACK, PREM_TRACK, grantRoyal, openRoyalPack, renderRoyalEvent. */

const ROYAL_CFG = {cycleDays:14, activeDays:7, anchorDay:20812};
let ROYAL_TIER_COST = 150, ROYAL_PREMIUM_GEMS = 150;   /* "let" so the Cheat Menu price editor can change them */
const ROYAL_POOL = CARDS.filter(c => c.event === "royal");
function royalStatus(now = Date.now()){
  const cyc = Math.floor((now / DAY_MS - ROYAL_CFG.anchorDay) / ROYAL_CFG.cycleDays);
  const start = (ROYAL_CFG.anchorDay + cyc * ROYAL_CFG.cycleDays) * DAY_MS;
  const end = start + ROYAL_CFG.activeDays * DAY_MS, nextStart = start + ROYAL_CFG.cycleDays * DAY_MS;
  return {active: now >= start && now < end, cycle:cyc, start, end, nextStart, msLeft:end - now, msUntil:nextStart - now};
}
const freshRoyal = cycle => ({cycle, crown:0, crownTotal:0, prog:{cases:0, mythic:0, battles:0}, mClaimed:{}, freeClaimed:{}, premClaimed:{}, premium:false});
function ensureRoyal(){
  const st = royalStatus();
  if(!state.royal || typeof state.royal !== "object" || !state.royal.prog) state.royal = freshRoyal(-1);
  if(st.active && state.royal.cycle !== st.cycle){ state.royal = freshRoyal(st.cycle); save(); }
  return st;
}
const royalLive = () => { const s = ensureRoyal(); return s.active && state.royal.cycle === s.cycle; };

function royalOnCase(card){
  if(!royalLive()) return;
  const r = state.royal, gain = 30 + ({Rare:10, Epic:30, Legendary:60, Mythic:150}[card.rarity] || 0);
  r.prog.cases++; if(card.rarity === "Mythic") r.prog.mythic++;
  r.crown += gain; r.crownTotal += gain;
}
function royalOnBattle(win){ if(royalLive() && win) state.royal.prog.battles++; }

/* ---- royal cards ---- */
const RY_W = {Common:30, Uncommon:28, Rare:22, Epic:12, Legendary:6};
function rollRoyalCard(minOrder){
  const rs = RARITY_LIST.filter(r => RY_W[r] && RARITIES[r].order >= minOrder && ROYAL_POOL.some(c => c.rarity === r));
  let total = 0; rs.forEach(r => total += RY_W[r]);
  let roll = Math.random() * total, ch = rs[rs.length - 1];
  for(const r of rs){ if(roll < RY_W[r]){ ch = r; break; } roll -= RY_W[r]; }
  return pickOne(ROYAL_POOL.filter(c => c.rarity === ch));
}
function openRoyalPack(){
  const ids = [rollRoyalCard(3).id, rollRoyalCard(1).id, rollRoyalCard(1).id];
  ids.forEach(id => { giveCard(id); addXp(XP_BY_RARITY[cardById(id).rarity] || 5); });
  return ids;
}

/* ---- missions + tracks ---- */
const RMISSIONS = [
  {id:"r1", title:"Open 3 Cases",            sub:"Progress in any case",       goal:3,    get:r => r.prog.cases,    icon:"ry_m1", rew:{coins:300}},
  {id:"r2", title:"Pull a Mythic or better", sub:"Any rarity Mythic+ counts",  goal:1,    get:r => r.prog.mythic,   icon:"ry_m2", rew:{gems:150}},
  {id:"r3", title:"Earn 1,000 Crown Tokens", sub:"From case openings",         goal:1000, get:r => r.crownTotal,    icon:"ry_m3", rew:{royalPack:1}},
  {id:"r4", title:"Win 3 Battles",           sub:"Battle Card or Tournament",  goal:3,    get:r => r.prog.battles,  icon:"ry_m1", rew:{coins:400}}
];
const FREE_TRACK = [{coins:100},{gems:5},{coins:150},{pack:"basic"},{gems:10},{coins:250},{royalPack:1},{gems:15},{coins:350},{pack:"rare"},{gems:20},{coins:500},{royalPack:1},{gems:25},{goldChest:1}];
const PREM_TRACK = [{coins:500},{gems:15},{coins:800},{royalPack:1},{gems:30},{coins:1200},{pack:"rare"},{gems:50},{coins:1800},{pack:"epic"},{gems:75},{coins:2500},{royalPack:2},{gems:100},{aurelius:1, gems:100}];
const royalTier = r => Math.min(15, Math.floor(r.crownTotal / ROYAL_TIER_COST));
function grantRoyal(x){
  const lines = [], ids = [];
  if(x.coins){ state.coins += x.coins; lines.push("+$" + fmt(x.coins) + " coins"); }
  if(x.gems){ state.gems += x.gems; lines.push("+" + x.gems + " gems"); }
  if(x.pack){ const p = CARD_PACKS.find(k => k.id === x.pack); openPack(p.cases).forEach(i => ids.push(i)); lines.push(p.name + ":"); }
  if(x.royalPack){ for(let n = 0; n < x.royalPack; n++) openRoyalPack().forEach(i => ids.push(i)); lines.push("Royal Pack:"); }
  if(x.goldChest){ const c = pickOne(ROYAL_POOL.filter(k => k.rarity === "Legendary")); giveCard(c.id); ids.push(c.id); state.gems += 100; lines.push("Mythic Gold Chest: +100 gems and a Legendary royal card:"); }
  if(x.aurelius){ giveCard("royal_aurelius"); ids.push("royal_aurelius"); lines.push("Exclusive Mythic AURELIUS:"); }
  save(); return {lines, ids};
}
const rText = x => [x.coins && "$" + fmt(x.coins), x.gems && x.gems + " gems", x.pack && (x.pack === "basic" ? "Basic Pack" : x.pack === "rare" ? "Rare Pack" : "Epic Pack"),
                    x.royalPack && (x.royalPack > 1 ? x.royalPack + "x " : "1x ") + "Royal Pack", x.goldChest && "Mythic Gold Chest", x.aurelius && "AURELIUS"].filter(Boolean).join(" + ");
function royalClaimable(){
  if(!royalLive()) return false;
  const r = state.royal, t = royalTier(r);
  return RMISSIONS.some(m => m.get(r) >= m.goal && !r.mClaimed[m.id]) ||
         FREE_TRACK.some((x, i) => t > i && !r.freeClaimed[i]) || (r.premium && PREM_TRACK.some((x, i) => t > i && !r.premClaimed[i]));
}

/* ---- screens ---- */
let ryView = "main";
function buyPremium(){
  const r = state.royal; if(!royalLive() || r.premium) return;
  if(!spendGems(ROYAL_PREMIUM_GEMS)) return;
  r.premium = true; save(); render(); toast("Royal Premium Pass unlocked!");
}
function renderRoyalEvent(){
  const st = ensureRoyal(), r = state.royal, live = st.active, body = $("evBody");
  if(ryView !== "main" && !live) ryView = "main";
  if(ryView === "track") return ryTrack(r);
  const t = splitMs(live ? st.msLeft : st.msUntil), tier = royalTier(r);
  const owned = ROYAL_POOL.filter(c => state.discovered[c.id]).length;
  let html = `<div class="ry-hero ${live ? "" : "ended"}" style="--art:url(${IMG.ry_hero})"><div class="ev-body">
    <span class="ev-tag gold">${live ? "VIP EXCLUSIVE" : "EVENT ENDED"}</span>
    <h2>ROYAL <span>PREMIUM</span></h2><div class="ev-sub">P A S S &nbsp; E V E N T</div>
    <p>${live ? "Open cases. Climb the Royal track. Unlock the Mythic Gold chest." : "The palace is closed. The Royal Pass comes back by itself with fresh progress and a new chance at Aurelius."}</p>
    <div class="ev-ends">${live ? "ENDS IN" : "RETURNS IN"}</div>
    <div class="cds">${cdBox("ryD", t.d, "DAYS")}<i>:</i>${cdBox("ryH", t.h, "HRS")}<i>:</i>${cdBox("ryM", t.m, "MIN")}<i>:</i>${cdBox("ryS", t.s, "SEC")}</div>
    ${live ? '<button class="view-rew" id="ryTrackBtn">VIEW REWARDS</button>' : ""}
    <div class="ev-date">${live ? "Ends " + fmtWhen(st.end) : "Back " + fmtWhen(st.nextStart)}</div></div></div>`;
  if(!live){
    html += `<div class="prog-card"><div class="prog-top"><h3>Your Royal Cards</h3><span><b>${owned} / ${ROYAL_POOL.length}</b></span></div>
      <div class="bar big"><div style="width:${Math.round(owned / ROYAL_POOL.length * 100)}%"></div></div>
      <p style="color:#8da0c6;font-size:14px;line-height:1.5">Royal cards stay in your collection forever. Missions, the track and the Premium Pass lock until the event returns. Unclaimed rewards and Crown Tokens are gone.</p></div>`;
    body.innerHTML = html; return;
  }
  const done = RMISSIONS.filter(m => r.mClaimed[m.id] || m.get(r) >= m.goal).length;
  html += `<div class="ev-sec"><i></i><h3>PREMIUM MISSIONS</h3><em>${done} / ${RMISSIONS.length} COMPLETE</em></div><div class="ev-list">` +
    RMISSIONS.map(m => { const v = Math.min(m.get(r), m.goal), ok = m.get(r) >= m.goal, got = r.mClaimed[m.id];
      return `<div class="ev-row"><img class="ev-ico gold" src="${IMG[m.icon]}" alt=""><div class="ev-mid"><b>${m.title}</b><small>${m.sub}</small>
        <div class="bar"><div style="width:${Math.round(v / m.goal * 100)}%"></div><span>${v} / ${m.goal}</span></div></div><div class="ev-rew">${rText(m.rew)}</div>
        ${got ? '<button class="ev-btn off" disabled>CLAIMED</button>' : ok ? `<button class="ev-btn" data-rm="${m.id}">CLAIM</button>` : `<button class="ev-btn off" disabled>${v} / ${m.goal}</button>`}</div>`; }).join("") + `</div>
    <div class="ev-sec"><i></i><h3>REWARDS TRACK</h3><em class="tier-chip"><img class="gem-img tiny" src="${IMG.ry_crown}" alt=""> TIER ${tier}</em></div>`;
  const from = Math.max(0, Math.min(Math.max(tier - 2, 0), 10)), idx = [0, 1, 2, 3, 4].map(k => from + k);
  const cell = (list, claimed, i, prem) => { const ok = tier > i && (!prem || r.premium), got = claimed[i];
    return `<button class="tcell ${got ? "got" : ok ? "ready" : "lock"} ${prem ? "prem" : ""}" ${ok && !got ? `data-${prem ? "pc" : "fc"}="${i}"` : "disabled"}><small>${i + 1}</small><b>${rText(list[i])}</b></button>`; };
  html += `<div class="rtrack"><div class="rlabel">FREE</div>${idx.map(i => cell(FREE_TRACK, r.freeClaimed, i, false)).join("")}
      <div class="rlabel gold">PREMIUM</div>${idx.map(i => cell(PREM_TRACK, r.premClaimed, i, true)).join("")}</div>
    <div class="pass-foot ry-foot"><span>Reach Tier 15 to earn the <b>Mythic Gold Chest</b>.</span><button class="view-pass" id="ryTrack2">VIEW TRACK</button></div>
    <div class="ry-feature"><div class="ry-fcard">${cardHtml(cardById("royal_aurelius"))}</div><div class="ry-ftxt">
      <span class="ev-tag gold">EXCLUSIVE MYTHIC</span><h3>Aurelius</h3><div class="ry-ft2">Royal Sovereign</div>
      <p>Limited Mythic card. Only obtainable through the Royal Premium Pass.</p><div class="ry-badges"><span>MYTHIC</span><span>LIMITED</span><span>FOIL</span></div></div></div>
    <div class="ry-buy ${r.premium ? "own" : ""}"><img src="${IMG.ry_crown}" alt=""><div><b>ROYAL <span>PREMIUM</span> PASS</b><small>Unlock the Premium track, exclusive rewards &amp; Aurelius.</small></div>
      <button id="buyPrem" ${r.premium ? "disabled" : ""}>${r.premium ? "ACTIVE" : '<img class="gem-img tiny" src="' + IMG.ui_gem1 + '" alt=""> ' + ROYAL_PREMIUM_GEMS}</button></div>`;
  body.innerHTML = html;
  const tb = $("ryTrackBtn"); if(tb) tb.onclick = () => { ryView = "track"; render(); };
  $("ryTrack2").onclick = () => { ryView = "track"; render(); };
  $("buyPrem").onclick = buyPremium;
  body.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { const m = RMISSIONS.find(x => x.id === b.dataset.rm); if(!royalLive() || r.mClaimed[m.id]) return; r.mClaimed[m.id] = true; const g = grantRoyal(m.rew); showReward("MISSION COMPLETE", g.lines, g.ids); });
  body.querySelectorAll("[data-fc]").forEach(b => b.onclick = () => claimTier(+b.dataset.fc, false));
  body.querySelectorAll("[data-pc]").forEach(b => b.onclick = () => claimTier(+b.dataset.pc, true));
}
function claimTier(i, prem){
  const r = state.royal; if(!royalLive() || royalTier(r) <= i) return;
  if(prem && !r.premium){ toast("Unlock the Royal Premium Pass first."); return; }
  const claimed = prem ? r.premClaimed : r.freeClaimed; if(claimed[i]) return;
  claimed[i] = true; const g = grantRoyal((prem ? PREM_TRACK : FREE_TRACK)[i]); showReward("TIER " + (i + 1) + (prem ? " PREMIUM" : " FREE"), g.lines, g.ids);
}
function ryTrack(r){
  const tier = royalTier(r);
  $("evBody").innerHTML = `<button class="back" id="ryBack">BACK</button><h2 class="title">REWARDS TRACK</h2>
    <p class="subtitle">Tier <b>${tier}</b> of 15. Earn <b>Crown Tokens</b> by opening cases (${ROYAL_TIER_COST} per tier). Tokens: <b>${fmt(r.crownTotal)}</b></p>
    <div class="ev-list">${FREE_TRACK.map((f, i) => { const n = i + 1, ok = tier >= n;
      const b = (list, claimed, prem) => claimed[i] ? '<button class="ev-btn off" disabled>CLAIMED</button>' : (ok && (!prem || r.premium)) ? `<button class="ev-btn" data-${prem ? "pc" : "fc"}="${i}">CLAIM</button>` : `<button class="ev-btn off" disabled>${prem && !r.premium ? "PREMIUM" : "LOCKED"}</button>`;
      return `<div class="ev-row ry-trow ${n === 15 ? "gold" : ""}"><div class="node ${ok ? "on" : ""}">${n}</div><div class="ev-mid"><b>FREE: ${rText(f)}</b><small class="gold">PREMIUM: ${rText(PREM_TRACK[i])}</small></div>
        <div class="two-btn">${b(FREE_TRACK, r.freeClaimed, false)}${b(PREM_TRACK, r.premClaimed, true)}</div></div>`; }).join("")}</div>`;
  $("ryBack").onclick = () => { ryView = "main"; render(); };
  $("evBody").querySelectorAll("[data-fc]").forEach(b => b.onclick = () => claimTier(+b.dataset.fc, false));
  $("evBody").querySelectorAll("[data-pc]").forEach(b => b.onclick = () => claimTier(+b.dataset.pc, true));
}

/* ---- live countdown + auto open/close ---- */
let ryWasLive = royalStatus().active;
setInterval(() => {
  const st = royalStatus(), t = splitMs(st.active ? st.msLeft : st.msUntil);
  const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = String(v).padStart(2, "0"); };
  set("ryD", t.d); set("ryH", t.h); set("ryM", t.m); set("ryS", t.s);
  if(st.active !== ryWasLive){
    ryWasLive = st.active; ensureRoyal();
    if(tab === "events" && !$("rewardModal").classList.contains("open")) render();
    toast(st.active ? "The Royal Premium Pass event is back!" : "The Royal Premium Pass event has ended.");
  }
}, 1000);

/* event_galaxy.js - the GALAXY PREMIUM PASS event (second sub-tab inside EVENTS).
   MONKEY EXPLANATION
   - Runs on the REAL clock (UTC): ON for 7 days, OFF for 7 days, then it comes back. Edit GALAXY_CFG below.
   - You earn STAR TOKENS every time you open a case while it is live. Tokens fill the Rewards Track
     (15 tiers, 150 tokens per tier). There is a FREE row and a PREMIUM row.
   - The PREMIUM row needs the Galaxy Premium Pass (costs gems - no real money in this offline game).
     The pass also gives the exclusive Mythic card LYRA at tier 15.
   - When the event ends everything locks and unclaimed rewards are lost. Cards you own stay forever.
   - When it comes back, it starts fresh and you can buy the pass again.
   FEATURE MAP: galaxyStatus, ensureGalaxy, galaxyOnCase/galaxyOnBattle (called from events.js),
                GMISSIONS, GAL_FREE_TRACK, GAL_PREM_TRACK, grantGalaxy, openGalaxyPack, renderGalaxyEvent. */

const GALAXY_CFG = {cycleDays:14, activeDays:7, anchorDay:20819};
let GALAXY_TIER_COST = 150, GALAXY_PREMIUM_GEMS = 150;   /* "let" so the Cheat Menu price editor can change them */
const GALAXY_POOL = CARDS.filter(c => c.event === "galaxy");
function galaxyStatus(now = Date.now()){
  const cyc = Math.floor((now / DAY_MS - GALAXY_CFG.anchorDay) / GALAXY_CFG.cycleDays);
  const start = (GALAXY_CFG.anchorDay + cyc * GALAXY_CFG.cycleDays) * DAY_MS;
  const end = start + GALAXY_CFG.activeDays * DAY_MS, nextStart = start + GALAXY_CFG.cycleDays * DAY_MS;
  return {active: now >= start && now < end, cycle:cyc, start, end, nextStart, msLeft:end - now, msUntil:nextStart - now};
}
const freshGalaxy = cycle => ({cycle, star:0, starTotal:0, prog:{cases:0, mythic:0, battles:0}, mClaimed:{}, freeClaimed:{}, premClaimed:{}, premium:false});
function ensureGalaxy(){
  const st = galaxyStatus();
  if(!state.galaxy || typeof state.galaxy !== "object" || !state.galaxy.prog) state.galaxy = freshGalaxy(-1);
  if(st.active && state.galaxy.cycle !== st.cycle){ state.galaxy = freshGalaxy(st.cycle); save(); }
  return st;
}
const galaxyLive = () => { const s = ensureGalaxy(); return s.active && state.galaxy.cycle === s.cycle; };

function galaxyOnCase(card){
  if(!galaxyLive()) return;
  const r = state.galaxy, gain = 30 + ({Rare:10, Epic:30, Legendary:60, Mythic:150}[card.rarity] || 0);
  r.prog.cases++; if(card.rarity === "Mythic") r.prog.mythic++;
  r.star += gain; r.starTotal += gain;
}
function galaxyOnBattle(win){ if(galaxyLive() && win) state.galaxy.prog.battles++; }

/* ---- galaxy cards ---- */
const GX_W = {Common:30, Uncommon:28, Rare:22, Epic:12, Legendary:6};
function rollGalaxyCard(minOrder){
  const rs = RARITY_LIST.filter(r => GX_W[r] && RARITIES[r].order >= minOrder && GALAXY_POOL.some(c => c.rarity === r));
  let total = 0; rs.forEach(r => total += GX_W[r]);
  let roll = Math.random() * total, ch = rs[rs.length - 1];
  for(const r of rs){ if(roll < GX_W[r]){ ch = r; break; } roll -= GX_W[r]; }
  return pickOne(GALAXY_POOL.filter(c => c.rarity === ch));
}
function openGalaxyPack(){
  const ids = [rollGalaxyCard(3).id, rollGalaxyCard(1).id, rollGalaxyCard(1).id];
  ids.forEach(id => { giveCard(id); addXp(XP_BY_RARITY[cardById(id).rarity] || 5); });
  return ids;
}

/* ---- missions + tracks ---- */
const GMISSIONS = [
  {id:"r1", title:"Open 5 Cases",            sub:"Progress in any case",       goal:5,    get:r => r.prog.cases,    icon:"gx_m1", rew:{coins:300}},
  {id:"r2", title:"Pull a Mythic or better", sub:"Any rarity Mythic+ counts",  goal:1,    get:r => r.prog.mythic,   icon:"gx_m2", rew:{gems:150}},
  {id:"r3", title:"Earn 1,000 Star Tokens", sub:"From case openings",         goal:1000, get:r => r.starTotal,    icon:"gx_m3", rew:{galaxyPack:1}},
  {id:"r4", title:"Win 3 Battles",           sub:"Battle Card or Tournament",  goal:3,    get:r => r.prog.battles,  icon:"gx_m1", rew:{coins:400}}
];
const GAL_FREE_TRACK = [{coins:100},{gems:5},{coins:150},{pack:"basic"},{gems:10},{coins:250},{galaxyPack:1},{gems:15},{coins:350},{pack:"rare"},{gems:20},{coins:500},{galaxyPack:1},{gems:25},{goldChest:1}];
const GAL_PREM_TRACK = [{coins:500},{gems:15},{coins:800},{galaxyPack:1},{gems:30},{coins:1200},{pack:"rare"},{gems:50},{coins:1800},{pack:"epic"},{gems:75},{coins:2500},{galaxyPack:2},{gems:100},{aurelius:1, gems:100}];
const galaxyTier = r => Math.min(15, Math.floor(r.starTotal / GALAXY_TIER_COST));
function grantGalaxy(x){
  const lines = [], ids = [];
  if(x.coins){ state.coins += x.coins; lines.push("+$" + fmt(x.coins) + " coins"); }
  if(x.gems){ state.gems += x.gems; lines.push("+" + x.gems + " gems"); }
  if(x.pack){ const p = CARD_PACKS.find(k => k.id === x.pack); openPack(p.cases).forEach(i => ids.push(i)); lines.push(p.name + ":"); }
  if(x.galaxyPack){ for(let n = 0; n < x.galaxyPack; n++) openGalaxyPack().forEach(i => ids.push(i)); lines.push("Galaxy Pack:"); }
  if(x.goldChest){ const c = pickOne(GALAXY_POOL.filter(k => k.rarity === "Legendary")); giveCard(c.id); ids.push(c.id); state.gems += 100; lines.push("Mythic Gold Chest: +100 gems and a Legendary galaxy card:"); }
  if(x.aurelius){ giveCard("galaxy_lyra"); ids.push("galaxy_lyra"); lines.push("Exclusive Mythic LYRA:"); }
  save(); return {lines, ids};
}
const gxText = x => [x.coins && "$" + fmt(x.coins), x.gems && x.gems + " gems", x.pack && (x.pack === "basic" ? "Basic Pack" : x.pack === "rare" ? "Rare Pack" : "Epic Pack"),
                    x.galaxyPack && (x.galaxyPack > 1 ? x.galaxyPack + "x " : "1x ") + "Galaxy Pack", x.goldChest && "Mythic Gold Chest", x.aurelius && "LYRA"].filter(Boolean).join(" + ");
function galaxyClaimable(){
  if(!galaxyLive()) return false;
  const r = state.galaxy, t = galaxyTier(r);
  return GMISSIONS.some(m => m.get(r) >= m.goal && !r.mClaimed[m.id]) ||
         GAL_FREE_TRACK.some((x, i) => t > i && !r.freeClaimed[i]) || (r.premium && GAL_PREM_TRACK.some((x, i) => t > i && !r.premClaimed[i]));
}

/* ---- screens ---- */
let gxView = "main";
function buyGalaxyPremium(){
  const r = state.galaxy; if(!galaxyLive() || r.premium) return;
  if(!spendGems(GALAXY_PREMIUM_GEMS)) return;
  r.premium = true; save(); render(); toast("Galaxy Premium Pass unlocked!");
}
function renderGalaxyEvent(){
  const st = ensureGalaxy(), r = state.galaxy, live = st.active, body = $("evBody");
  if(gxView !== "main" && !live) gxView = "main";
  if(gxView === "track") return gxTrack(r);
  const t = splitMs(live ? st.msLeft : st.msUntil), tier = galaxyTier(r);
  const owned = GALAXY_POOL.filter(c => state.discovered[c.id]).length;
  let html = `<div class="gx-hero ${live ? "" : "ended"}" style="--art:url(${IMG.gx_hero})"><div class="ev-body">
    <span class="ev-tag gold">${live ? "VIP EXCLUSIVE" : "EVENT ENDED"}</span>
    <h2>GALAXY <span>PREMIUM</span></h2><div class="ev-sub">P A S S &nbsp; E V E N T</div>
    <p>${live ? "Open cases. Climb the Galaxy track. Unlock the Mythic Gold chest." : "The palace is closed. The Galaxy Pass comes back by itself with fresh progress and a new chance at Lyra."}</p>
    <div class="ev-ends">${live ? "ENDS IN" : "RETURNS IN"}</div>
    <div class="cds">${cdBox("gxD", t.d, "DAYS")}<i>:</i>${cdBox("gxH", t.h, "HRS")}<i>:</i>${cdBox("gxM", t.m, "MIN")}<i>:</i>${cdBox("gxS", t.s, "SEC")}</div>
    ${live ? '<button class="view-rew" id="gxTrackBtn">VIEW REWARDS</button>' : ""}
    <div class="ev-date">${live ? "Ends " + fmtWhen(st.end) : "Back " + fmtWhen(st.nextStart)}</div></div></div>`;
  if(!live){
    html += `<div class="prog-card"><div class="prog-top"><h3>Your Galaxy Cards</h3><span><b>${owned} / ${GALAXY_POOL.length}</b></span></div>
      <div class="bar big"><div style="width:${Math.round(owned / GALAXY_POOL.length * 100)}%"></div></div>
      <p style="color:#8da0c6;font-size:14px;line-height:1.5">Galaxy cards stay in your collection forever. Missions, the track and the Premium Pass lock until the event returns. Unclaimed rewards and Star Tokens are gone.</p></div>`;
    body.innerHTML = html; return;
  }
  const done = GMISSIONS.filter(m => r.mClaimed[m.id] || m.get(r) >= m.goal).length;
  html += `<div class="ev-sec"><i></i><h3>PREMIUM MISSIONS</h3><em>${done} / ${GMISSIONS.length} COMPLETE</em></div><div class="ev-list">` +
    GMISSIONS.map(m => { const v = Math.min(m.get(r), m.goal), ok = m.get(r) >= m.goal, got = r.mClaimed[m.id];
      return `<div class="ev-row"><img class="ev-ico gold" src="${IMG[m.icon]}" alt=""><div class="ev-mid"><b>${m.title}</b><small>${m.sub}</small>
        <div class="bar"><div style="width:${Math.round(v / m.goal * 100)}%"></div><span>${v} / ${m.goal}</span></div></div><div class="ev-rew">${gxText(m.rew)}</div>
        ${got ? '<button class="ev-btn off" disabled>CLAIMED</button>' : ok ? `<button class="ev-btn" data-rm="${m.id}">CLAIM</button>` : `<button class="ev-btn off" disabled>${v} / ${m.goal}</button>`}</div>`; }).join("") + `</div>
    <div class="ev-sec"><i></i><h3>REWARDS TRACK</h3><em class="tier-chip"><img class="gem-img tiny" src="${IMG.gx_star}" alt=""> TIER ${tier}</em></div>`;
  const from = Math.max(0, Math.min(Math.max(tier - 2, 0), 10)), idx = [0, 1, 2, 3, 4].map(k => from + k);
  const cell = (list, claimed, i, prem) => { const ok = tier > i && (!prem || r.premium), got = claimed[i];
    return `<button class="tcell ${got ? "got" : ok ? "ready" : "lock"} ${prem ? "prem" : ""}" ${ok && !got ? `data-${prem ? "pc" : "fc"}="${i}"` : "disabled"}><small>${i + 1}</small><b>${gxText(list[i])}</b></button>`; };
  html += `<div class="rtrack"><div class="rlabel">FREE</div>${idx.map(i => cell(GAL_FREE_TRACK, r.freeClaimed, i, false)).join("")}
      <div class="rlabel gold">PREMIUM</div>${idx.map(i => cell(GAL_PREM_TRACK, r.premClaimed, i, true)).join("")}</div>
    <div class="pass-foot gx-foot"><span>Reach Tier 15 to earn the <b>Mythic Gold Chest</b>.</span><button class="view-pass" id="gxTrack2">VIEW TRACK</button></div>
    <div class="gx-feature"><div class="gx-fcard">${cardHtml(cardById("galaxy_lyra"))}</div><div class="gx-ftxt">
      <span class="ev-tag gold">EXCLUSIVE MYTHIC</span><h3>Lyra</h3><div class="gx-ft2">Galaxy Sovereign</div>
      <p>Limited Mythic card. Only obtainable through the Galaxy Premium Pass.</p><div class="gx-badges"><span>MYTHIC</span><span>LIMITED</span><span>FOIL</span></div></div></div>
    <div class="gx-buy ${r.premium ? "own" : ""}"><img src="${IMG.gx_star}" alt=""><div><b>GALAXY <span>PREMIUM</span> PASS</b><small>Unlock the Premium track, exclusive rewards &amp; Lyra.</small></div>
      <button id="buyPrem" ${r.premium ? "disabled" : ""}>${r.premium ? "ACTIVE" : '<img class="gem-img tiny" src="' + IMG.ui_gem1 + '" alt=""> ' + GALAXY_PREMIUM_GEMS}</button></div>`;
  body.innerHTML = html;
  const tb = $("gxTrackBtn"); if(tb) tb.onclick = () => { gxView = "track"; render(); };
  $("gxTrack2").onclick = () => { gxView = "track"; render(); };
  $("buyPrem").onclick = buyGalaxyPremium;
  body.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { const m = GMISSIONS.find(x => x.id === b.dataset.rm); if(!galaxyLive() || r.mClaimed[m.id]) return; r.mClaimed[m.id] = true; const g = grantGalaxy(m.rew); showReward("MISSION COMPLETE", g.lines, g.ids); });
  body.querySelectorAll("[data-fc]").forEach(b => b.onclick = () => claimGalaxyTier(+b.dataset.fc, false));
  body.querySelectorAll("[data-pc]").forEach(b => b.onclick = () => claimGalaxyTier(+b.dataset.pc, true));
}
function claimGalaxyTier(i, prem){
  const r = state.galaxy; if(!galaxyLive() || galaxyTier(r) <= i) return;
  if(prem && !r.premium){ toast("Unlock the Galaxy Premium Pass first."); return; }
  const claimed = prem ? r.premClaimed : r.freeClaimed; if(claimed[i]) return;
  claimed[i] = true; const g = grantGalaxy((prem ? GAL_PREM_TRACK : GAL_FREE_TRACK)[i]); showReward("TIER " + (i + 1) + (prem ? " PREMIUM" : " FREE"), g.lines, g.ids);
}
function gxTrack(r){
  const tier = galaxyTier(r);
  $("evBody").innerHTML = `<button class="back" id="gxBack">BACK</button><h2 class="title">REWARDS TRACK</h2>
    <p class="subtitle">Tier <b>${tier}</b> of 15. Earn <b>Star Tokens</b> by opening cases (${GALAXY_TIER_COST} per tier). Tokens: <b>${fmt(r.starTotal)}</b></p>
    <div class="ev-list">${GAL_FREE_TRACK.map((f, i) => { const n = i + 1, ok = tier >= n;
      const b = (list, claimed, prem) => claimed[i] ? '<button class="ev-btn off" disabled>CLAIMED</button>' : (ok && (!prem || r.premium)) ? `<button class="ev-btn" data-${prem ? "pc" : "fc"}="${i}">CLAIM</button>` : `<button class="ev-btn off" disabled>${prem && !r.premium ? "PREMIUM" : "LOCKED"}</button>`;
      return `<div class="ev-row gx-trow ${n === 15 ? "gold" : ""}"><div class="node ${ok ? "on" : ""}">${n}</div><div class="ev-mid"><b>FREE: ${gxText(f)}</b><small class="gold">PREMIUM: ${gxText(GAL_PREM_TRACK[i])}</small></div>
        <div class="two-btn">${b(GAL_FREE_TRACK, r.freeClaimed, false)}${b(GAL_PREM_TRACK, r.premClaimed, true)}</div></div>`; }).join("")}</div>`;
  $("gxBack").onclick = () => { gxView = "main"; render(); };
  $("evBody").querySelectorAll("[data-fc]").forEach(b => b.onclick = () => claimGalaxyTier(+b.dataset.fc, false));
  $("evBody").querySelectorAll("[data-pc]").forEach(b => b.onclick = () => claimGalaxyTier(+b.dataset.pc, true));
}

/* ---- live countdown + auto open/close ---- */
let gxWasLive = galaxyStatus().active;
setInterval(() => {
  const st = galaxyStatus(), t = splitMs(st.active ? st.msLeft : st.msUntil);
  const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = String(v).padStart(2, "0"); };
  set("gxD", t.d); set("gxH", t.h); set("gxM", t.m); set("gxS", t.s);
  if(st.active !== gxWasLive){
    gxWasLive = st.active; ensureGalaxy();
    if(tab === "events" && !$("rewardModal").classList.contains("open")) render();
    toast(st.active ? "The Galaxy Premium Pass event is back!" : "The Galaxy Premium Pass event has ended.");
  }
}, 1000);

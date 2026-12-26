/* game.js - CORE GAME: saving, rolling, tabs (Cases / Collection / Card Index), opening popup, selling. */
/* ---------- helpers ---------- */
const $ = id => document.getElementById(id);
const app = $("app"), modal = $("modal"), toastEl = $("toast");
const fmt = n => Math.max(0, Math.floor(n)).toLocaleString("en-US");
const pad3 = n => "#" + String(n).padStart(3,"0");
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);
const cardById = id => CARDS.find(c => c.id === id);
const caseOf = id => { const cc = cardById(id); if(cc && cc.event) return cc.event === "galaxy" ? "GALAXY PASS" : cc.event === "royal" ? "ROYAL PASS" : "DRAGON EVENT"; const k = CASES.find(x => x.cards.includes(id)); return k ? k.name.replace(" Case","").toUpperCase() : "?"; };

/* ---------- 5. STATE + SAVING ---------- */
function defaultState(){
  return {coins:2500, inventory:[], opens:0, best:"None", discovered:{},
          gems:20, xp:0, level:1, name:"Player", since:Date.now(), battles:0, wins:0,
          tokens:{}, daily:{last:-1, streak:0}, shop:{day:-1, bought:{}}, equipped:null};
}
function loadState(){
  try{
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if(!s || typeof s !== "object") return defaultState();
    const st = Object.assign(defaultState(), s);
    st.inventory = (Array.isArray(st.inventory) ? st.inventory : []).filter(c => c && cardById(c.id));
    st.inventory.forEach(c => { if(!c.uid) c.uid = uid(); });
    st.coins = Number(st.coins) || 0;
    st.opens = Number(st.opens) || 0;
    /* monkey: "discovered" remembers every card you ever pulled, even after you sell it */
    if(!st.discovered || typeof st.discovered !== "object") st.discovered = {};
    st.inventory.forEach(c => { st.discovered[c.id] = true; });
    /* monkey: new fields for gems / level / daily / shop. Old saves get safe defaults. */
    const fresh = defaultState();
    ["gems","xp","level","battles","wins"].forEach(k => { st[k] = Number(st[k]); if(!isFinite(st[k])) st[k] = fresh[k]; });
    if(st.level < 1) st.level = 1;
    if(typeof st.name !== "string" || !st.name) st.name = "Player";
    if(!st.since) st.since = Date.now();
    ["tokens","daily","shop"].forEach(k => { if(!st[k] || typeof st[k] !== "object") st[k] = fresh[k]; });
    if(!st.shop.bought) st.shop.bought = {};
    return st;
  }catch(e){ return defaultState(); }
}
function save(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify(state)); }catch(e){} }

let state = loadState();
let tab = "cases", filterCol = "All", filterIdx = "All", searchCol = "", searchIdx = "";
let rolling = false, lastCase = "starter";

function toast(msg){
  toastEl.textContent = msg; toastEl.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove("show"), 2400);
}

/* monkey: which glowing frame a card wears. Mythic cards wear the Rainbow frame,
   every other card wears the frame of its rarity. Change it here. */
const frameOf = card => (card.rarity === "Mythic" ? "Rainbow" : card.rarity);

/* ---------- card picture block (shared by every screen) ---------- */
function cardHtml(card, opts = {}){
  const r = RARITIES[card.rarity].color;
  return `<div class="card${card.kind ? " " + card.kind : ""}" style="--r:${r}">
    <img src="${IMG[card.img]}" alt="${esc(card.name)}" loading="lazy" decoding="async">
    <span class="frame fr-${frameOf(card)}"></span>
    <span class="tag">${esc(card.rarity)}</span>
    ${opts.count > 1 ? `<span class="count">x${opts.count}</span>` : `<span class="num">${pad3(card.no)}</span>`}
    <div class="card-info">
      <div class="card-name">${esc(card.name)}</div>
      <div class="card-sub">${esc(card.title)}</div>
      ${opts.sellId ? `<button class="sell" data-sell="${opts.sellId}">SELL +$${fmt(card.value)}</button>`
        : `<div class="card-foot"><span>${esc(card.rarity)}</span><span class="val">$${fmt(card.value)}</span></div>`}
    </div>
  </div>`;
}

/* ---------- 6. ROLLING ---------- */
function rollCard(c){
  /* monkey: only cards listed in THIS case's "cards" can drop from it.
     Rarities this case has no cards for are skipped automatically. */
  const mine = CARDS.filter(x => c.cards.includes(x.id));
  const have = RARITY_LIST.filter(r => (c.pool[r] || 0) > 0 && mine.some(x => x.rarity === r));
  const forced = typeof cheatForcedCard === "function" ? cheatForcedCard(mine) : null;   /* Cheat Menu: Always Mythic */
  if(forced) return {uid:uid(), id:forced.id};
  const pw = r => c.pool[r] * (typeof cheatLuck === "function" ? cheatLuck(r) : 1);        /* Cheat Menu: Luck slider */
  let total = 0;
  have.forEach(r => total += pw(r));
  let roll = Math.random() * total, chosen = have[have.length - 1] || "Common";
  for(const r of have){
    if(roll < pw(r)){ chosen = r; break; }
    roll -= pw(r);
  }
  let list = mine.filter(x => x.rarity === chosen);
  if(!list.length) list = mine;
  const t = list[Math.floor(Math.random() * list.length)];
  return {uid:uid(), id:t.id};
}

/* ---------- grouped collection (duplicates stack) ---------- */
function stacks(){
  const map = {};
  state.inventory.forEach(c => { (map[c.id] = map[c.id] || {id:c.id, uids:[]}).uids.push(c.uid); });
  return Object.values(map).map(s => Object.assign({card:cardById(s.id), count:s.uids.length}, s));
}
function filterChips(active, counts, attr){
  const total = Object.values(counts).reduce((a,b) => a + b, 0);
  let h = `<div class="chips"><button class="chip ${active==="All"?"active":""}" data-${attr}="All">All <em>${total}</em></button>`;
  RARITY_LIST.forEach(r => {
    h += `<button class="chip ${active===r?"active":""}" data-${attr}="${r}"><span class="dot" style="--c:${RARITIES[r].color}"></span>${r} <em>${counts[r]||0}</em></button>`;
  });
  return h + "</div>";
}
const searchBox = (id, val) => `<label class="search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#8da0c6" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="${id}" placeholder="Search cards or names..." value="${esc(val)}"></label>`;

/* ---------- 7. TABS ---------- */
let casePage = 0;            /* monkey: which page of cases you are looking at (8 cases per page) */
const CASES_PER_PAGE = 8;
function renderCases(){
  let h = "";
  const pages = Math.ceil(CASES.length / CASES_PER_PAGE);
  if(casePage >= pages) casePage = 0;
  CASES.slice(casePage * CASES_PER_PAGE, (casePage + 1) * CASES_PER_PAGE).forEach((c, k) => {
    const i = casePage * CASES_PER_PAGE + k;
    const tk = state.tokens[c.id] || 0;
    const ok = tk > 0 || state.coins >= c.cost;
    h += `<article class="case-card">
      <div class="case-art${c.mask?" masked":""}" style="--glow:${c.glow}">
        <img src="${IMG[c.chest]}" alt="${esc(c.name)}">
        <div class="case-number">${String(i+1).padStart(2,"0")}</div>
        <div class="case-word">CASE</div>
      </div>
      <div class="case-body">
        <h3>${esc(c.name)}</h3>
        <p class="case-tagline">${esc(c.tagline)}</p>
        <div class="mini"><span style="color:var(--legendary)">LEG ${c.pool.Legendary || 0}%</span><span style="color:var(--epic)">EPIC ${c.pool.Epic || 0}%</span>${c.pool.Mythic ? `<span style="color:#ff5fd2">MYTH ${c.pool.Mythic}%</span>` : ""}</div>
        <button class="open-btn" data-open="${c.id}" ${ok?"":"disabled"}>${tk > 0 ? "OPEN FREE x"+tk : ok ? "OPEN $"+fmt(c.cost) : "NEED $"+fmt(c.cost)}</button>
      </div>
    </article>`;
  });
  app.innerHTML = `
    <h2 class="title">OPEN A CASE</h2>
    <p class="subtitle">Every case rolls one card. <b>Legendary</b> pulls are rare - that is the point.</p>
    <div class="chip-badge"><span class="dot" style="--c:#ffb11f"></span>${state.opens} cases opened</div>
    ${pages > 1 ? `<div class="chips pagechips">${Array.from({length:pages}, (_, p) => `<button class="chip ${p === casePage ? "active" : ""}" data-page="${p}">Page ${p+1} <em>${p === 0 ? "cheap" : "premium"}</em></button>`).join("")}</div>` : ""}
    <div class="grid cases">${h}</div>
    <button class="reset" id="resetBtn">RESET PROGRESS</button>`;
  app.querySelectorAll("[data-open]").forEach(b => b.onclick = () => openCase(b.dataset.open));
  app.querySelectorAll("[data-page]").forEach(b => b.onclick = () => { casePage = +b.dataset.page; renderCases(); });
  $("resetBtn").onclick = () => {
    if(confirm("Reset all coins and cards? This cannot be undone.")){
      state = defaultState(); save(); render(); toast("Progress reset.");
    }
  };
}

function renderCollection(){
  const all = stacks().sort((a,b) => RARITIES[b.card.rarity].order - RARITIES[a.card.rarity].order || b.card.value - a.card.value);
  const counts = {};
  all.forEach(s => counts[s.card.rarity] = (counts[s.card.rarity]||0) + s.count);
  const unique = all.length;
  const legend = counts.Legendary || 0;
  const worth = state.inventory.reduce((t,c) => t + cardById(c.id).value, 0);
  const pct = Math.round(unique / CARDS.length * 100);
  const q = searchCol.toLowerCase();
  const shown = all.filter(s => (filterCol==="All" || s.card.rarity===filterCol) && (!q || (s.card.name+" "+s.card.title).toLowerCase().includes(q)));
  app.innerHTML = `
    <h2 class="title">MY COLLECTION</h2>
    <p class="subtitle">Your pulls, kept. Duplicates stack - sell one at a time.</p>
    <div class="chip-badge">${state.inventory.length} cards owned</div>
    <div class="stats">
      <div><div class="stat-label">UNIQUE</div><div class="stat-val">${unique} <small>/ ${CARDS.length}</small></div></div>
      <div><div class="stat-label">LEGENDARY</div><div class="stat-val">${legend}</div></div>
      <div><div class="stat-label">EST. VALUE</div><div class="stat-val" style="color:#ffc15a">$${fmt(worth)}</div></div>
    </div>
    <div class="progress-card" style="padding:14px 20px"><div class="progress-main"><div class="progress-top"><span style="color:#8da0c6">Collection completion</span><span class="progress-pct" style="font-size:20px">${pct}%</span></div><div class="bar"><div style="width:${pct}%"></div></div></div></div>
    ${searchBox("sbox", searchCol)}
    ${filterChips(filterCol, counts, "fc")}
    ${shown.length ? `<div class="grid cards">${shown.map(s => cardHtml(s.card,{count:s.count, sellId:s.uids[s.uids.length-1]})).join("")}</div>`
      : `<div class="empty"><h3>${state.inventory.length ? "NO MATCHES" : "NO CARDS YET"}</h3><p>${state.inventory.length ? "Try another filter." : "Open a case to start your collection."}</p></div>`}`;
  app.querySelectorAll("[data-fc]").forEach(b => b.onclick = () => { filterCol = b.dataset.fc; renderCollection(); });
  app.querySelectorAll("[data-sell]").forEach(b => b.onclick = () => sell(b.dataset.sell));
  const sb = $("sbox"); sb.oninput = () => { searchCol = sb.value; const p = sb.selectionStart; renderCollection(); const n = $("sbox"); n.focus(); n.setSelectionRange(p,p); };
}

function renderIndex(){
  const owned = {};
  state.inventory.forEach(c => owned[c.id] = (owned[c.id]||0) + 1);
  const seen = id => !!(owned[id] || state.discovered[id]);
  const found = CARDS.filter(c => seen(c.id)).length;
  const pct = Math.round(found / CARDS.length * 100);
  const counts = {};
  CARDS.forEach(c => counts[c.rarity] = (counts[c.rarity]||0) + 1);
  const q = searchIdx.toLowerCase();
  const list = CARDS.filter(c => (filterIdx==="All" || (filterIdx==="Unlocked" ? seen(c.id) : c.rarity===filterIdx)) && (!q || (c.name+" "+c.title+" "+pad3(c.no)).toLowerCase().includes(q)))
    .sort((a,b) => (seen(b.id) - seen(a.id)) || RARITIES[b.rarity].order - RARITIES[a.rarity].order || a.no - b.no);
  const tiles = list.map(c => seen(c.id) ? cardHtml(c) : `
    <div class="card locked"><div class="q">?</div>
      <div class="card-info"><div class="lock-row">LOCKED<small>${esc(caseOf(c.id))} CASE</small></div></div></div>`).join("");
  app.innerHTML = `
    <h2 class="title">CARD INDEX</h2>
    <p class="subtitle">Every card in the game.<br><b>Legendary</b> finds are rare - that is the point.</p>
    <div style="height:20px"></div>
    ${searchBox("sbox", searchIdx)}
    <div class="progress-card">
      <div class="progress-ico"><i></i></div>
      <div class="progress-main">
        <div class="progress-top"><span class="progress-big">${found} <small>/ ${CARDS.length}</small></span><span style="color:#8da0c6">cards discovered</span><span class="progress-pct">${pct}%</span></div>
        <div class="bar"><div style="width:${pct}%"></div></div>
      </div>
    </div>
    ${filterChips(filterIdx, counts, "fi").replace("</button>", `</button><button class="chip ${filterIdx==="Unlocked"?"active":""}" data-fi="Unlocked">Unlocked <em>${found}</em></button>`)}
    <div class="grid cards">${tiles || ""}</div>
    ${list.length ? "" : `<div class="empty"><h3>NO MATCHES</h3><p>Try another search.</p></div>`}`;
  app.querySelectorAll("[data-fi]").forEach(b => b.onclick = () => { filterIdx = b.dataset.fi; renderIndex(); });
  const sb = $("sbox"); sb.oninput = () => { searchIdx = sb.value; const p = sb.selectionStart; renderIndex(); const n = $("sbox"); n.focus(); n.setSelectionRange(p,p); };
}

function render(){
  $("coinCount").textContent = fmt(state.coins);
  $("gemCount").textContent = fmt(state.gems);
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === tab));
  const dt = document.querySelector('.tab[data-tab="daily"]');
  if(dt) dt.classList.toggle("alert", !dailyInfo().claimed);   /* red dot when a reward is waiting */
  const et = document.querySelector('.tab[data-tab="events"]');
  if(et){ ensureEvent(); ensureRoyal(); et.classList.toggle("alert", eventClaimable()); et.classList.toggle("live", anyEventLive()); }
  const act = document.querySelector(".tab.active"), nav = document.querySelector(".tabs");
  if(act && nav) nav.scrollLeft = act.offsetLeft - (nav.clientWidth - act.offsetWidth) / 2;
  if(tab === "cases") renderCases();
  else if(tab === "collection") renderCollection();
  else if(tab === "modes") renderModes();
  else if(tab === "shop") renderShop();
  else if(tab === "daily") renderDaily();
  else if(tab === "profile") renderProfile();
  else if(tab === "events") renderEvents();
  else renderIndex();
}

/* ---------- 9. OPENING POPUP ---------- */
const host = $("reelHost"), glow = $("reelGlow"), actions = $("actions"), kicker = $("kicker");
function showReel(card, rolling){
  host.innerHTML = cardHtml(card).replace('class="card', 'class="' + (rolling ? 'rolling ' : '') + 'card');
  glow.style.setProperty("--r", RARITIES[card.rarity].color);
}
function openCase(id){
  if(rolling) return;
  const c = CASES.find(x => x.id === id);
  if(!c) return;
  const useToken = (state.tokens[id] || 0) > 0;   /* monkey: free case tokens from the Shop are used first */
  if(!useToken && state.coins < c.cost){ toast("Not enough coins for " + c.name + "."); return; }
  rolling = true; lastCase = id;
  actions.classList.remove("show");
  kicker.textContent = "OPENING " + c.name.toUpperCase();
  modal.classList.add("open"); document.body.style.overflow = "hidden";

  if(useToken) state.tokens[id]--; else state.coins -= c.cost;
  let pulled;
  if((state.boost || 0) > 0){ state.boost--; pulled = rollBoosted(c); }   /* Epic Shard from the event shop */
  else pulled = rollCard(c);
  const card = cardById(pulled.id);
  eventOnCase(card);                                                    /* ember shards + event progress */
  addXp(XP_BY_RARITY[card.rarity] || 5);
  state.inventory.push(pulled); state.opens++; state.discovered[pulled.id] = true;
  if(state.best === "None" || RARITIES[card.rarity].order > RARITIES[state.best].order) state.best = card.rarity;
  save(); $("coinCount").textContent = fmt(state.coins);

  const openMs = typeof cheatMs === "function" ? cheatMs(1900) : 1900;      /* Cheat Menu: speed / auto open */
  const spin = setInterval(() => showReel(CARDS[Math.floor(Math.random()*CARDS.length)], true), Math.max(25, openMs / 21));
  setTimeout(() => {
    clearInterval(spin); rolling = false;
    showReel(card, false);
    const el = host.firstElementChild; el.classList.add("shake");
    kicker.textContent = "CARD REVEALED";
    actions.classList.add("show");
    if(card.rarity === "Mythic") toast("MYTHIC PULL: " + card.name + "!!!");
    else if(card.rarity === "Legendary") toast("LEGENDARY PULL: " + card.name + "!");
    else if(card.rarity === "Epic") toast("Epic pull: " + card.name + "!");
    render();
  }, openMs);
}
function closeModal(){
  if(rolling) return;
  modal.classList.remove("open"); document.body.style.overflow = ""; render();
}

/* ---------- 10. SELLING ---------- */
function sell(u){
  const i = state.inventory.findIndex(c => c.uid === u);
  if(i < 0) return;
  const card = cardById(state.inventory[i].id);
  state.inventory.splice(i, 1);
  state.coins += card.value;
  save(); render(); toast("Sold " + card.name + " for $" + fmt(card.value) + ".");
}



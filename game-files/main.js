/* main.js - STARTUP: connects the buttons and draws the first screen. Loaded LAST. */
/* ---------- wiring ---------- */
document.querySelectorAll(".tab").forEach(t => t.onclick = () => { tab = t.dataset.tab; render(); });
$("collectBtn").onclick = closeModal;
$("againBtn").onclick = () => { if(rolling) return; modal.classList.remove("open"); document.body.style.overflow = ""; setTimeout(() => openCase(lastCase), 80); };
modal.addEventListener("click", e => { if(e.target === modal) closeModal(); });
document.addEventListener("keydown", e => { if(e.key === "Escape") closeModal(); });
render();
/* monkey: game started fine, so hide the loading box */
(function(){ var m = document.getElementById("loadmsg"); if(m) m.style.display = "none"; })();

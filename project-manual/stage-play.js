// Sahne senaryosu: tek halka, harf aralığı, halkalanan öğeye kaydırma.
// Kullanım: login / tarama / inceleme / adaylar / form / pozisyonlar / süreçler sahneleri.

const HANDOVER_RING_MS = 1000;
const HANDOVER_TYPE_MS = 200;
let ringTimer = null;
const scrollAnims = new WeakMap();
const SCROLL_MS = 480;

// Bekler. Kullanım: pace; typeInto; sahne senaryo adımları.
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Oynatma sırasında mıyız. Sahne scenarioPlaying tanımlamazsa adımlar bekler.
// Kullanım: pace.
function handoverPlaying() {
  if (typeof scenarioPlaying === "undefined") return true;
  return !!scenarioPlaying;
}

// Kaydırmayı ortaya doğru akıtır. Hedef taşarsa kaydırılabilen son noktada durur.
// Kullanım: revealStageControl.
function smoothScrollTo(scroller, targetTop) {
  const start = scroller.scrollTop;
  const change = targetTop - start;
  const prev = scrollAnims.get(scroller);
  if (prev) cancelAnimationFrame(prev);
  if (!change) return;
  const t0 = performance.now();
  function frame(now) {
    const t = Math.min(1, (now - t0) / SCROLL_MS);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    scroller.scrollTop = start + change * eased;
    if (t < 1) scrollAnims.set(scroller, requestAnimationFrame(frame));
    else scrollAnims.delete(scroller);
  }
  scrollAnims.set(scroller, requestAnimationFrame(frame));
}

// Öğeyi bu kaydırıcının ortasına getirmek için scrollTop farkını döner.
// Kullanım: revealStageControl.
function centerScrollDelta(scroller, el) {
  const elRect = el.getBoundingClientRect();
  const scRect = scroller.getBoundingClientRect();
  const delta = (elRect.top + elRect.height / 2) - (scRect.top + scRect.height / 2);
  const max = scroller.scrollHeight - scroller.clientHeight;
  const next = Math.max(0, Math.min(max, scroller.scrollTop + delta));
  return next - scroller.scrollTop;
}

// Öğeyi kaydıran en yakın kutuyu bulur. Kullanım: revealStageControl.
function nearestScroller(el) {
  let node = el.parentElement;
  while (node && node !== document.documentElement) {
    const oy = getComputedStyle(node).overflowY;
    if ((oy === "auto" || oy === "scroll" || oy === "overlay") && node.scrollHeight > node.clientHeight + 1) {
      return node;
    }
    node = node.parentElement;
  }
  const root = document.scrollingElement;
  if (root && root.scrollHeight > root.clientHeight + 1) return root;
  return null;
}

// Halkalanan öğeyi, sahnenin içindeki kaydırıcıda ortaya akıtır.
// Sahneyi taşıyan dış sütun kaymaz.
// Kullanım: ring.
function revealStageControl(el) {
  if (!el) return;
  const scroller = nearestScroller(el);
  const shift = scroller ? centerScrollDelta(scroller, el) : 0;
  if (scroller && shift) smoothScrollTo(scroller, scroller.scrollTop + shift);
}

// Tek öğeyi halkalar ve ekranı ona kaydırır. Önceki halka söner.
// holdMs yoksa 1 sn. Kullanım: pace; typeInto; parent ring; tıklama.
function ring(el, holdMs) {
  document.querySelectorAll(".handover-ring").forEach((node) => node.classList.remove("handover-ring"));
  if (ringTimer) {
    clearTimeout(ringTimer);
    ringTimer = null;
  }
  if (!el) return;
  el.classList.add("handover-ring");
  revealStageControl(el);
  const target = el;
  const life = holdMs == null ? HANDOVER_RING_MS : holdMs;
  ringTimer = setTimeout(() => {
    ringTimer = null;
    if (target.classList.contains("handover-ring")) target.classList.remove("handover-ring");
  }, life);
}

// Öğeyi 1 sn halkalar. Oynatmada süre bitmeden dönmez.
// Kullanım: senaryo düğme ve seçim adımları.
async function pace(el) {
  ring(el);
  if (el && handoverPlaying()) await wait(HANDOVER_RING_MS);
}

// Öğeleri sırayla halkalar. Aynı anda iki halka yanmaz.
// Kullanım: adaylar seçim senaryoları.
async function paceEach(els) {
  for (const el of els || []) {
    if (el) await pace(el);
  }
}

// Metin alanını halkalar, ekranı ona kaydırır ve metni harf harf yazar.
// stepMs: harf aralığı (ms). Verilmezse HANDOVER_TYPE_MS.
// Aralık 1 sn’den kısaysa halka son harfte biter; değilse en az 1 sn kalır.
// Kullanım: giriş fillLogin, tarama addBad/addOk, adaylar search, form dirtyLocation, pozisyonlar jobsSearch/jobsAdd, pozisyon sayfası playReqMatch.
async function typeInto(input, text, stepMs) {
  if (!input) return;
  const step = stepMs == null ? HANDOVER_TYPE_MS : stepMs;
  const value = text == null ? "" : String(text);
  const typingMs = Math.max(0, value.length - 1) * step;
  const life = step < HANDOVER_RING_MS ? Math.max(step, typingMs) : Math.max(HANDOVER_RING_MS, typingMs);
  input.focus({ preventScroll: true });
  ring(input, life);
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  for (let i = 0; i < value.length; i += 1) {
    if (i > 0) await wait(step);
    input.value = value.slice(0, i + 1);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const rest = life - typingMs;
  if (rest > 0) await wait(rest);
}

// Açık seçim menüsünü kapatır.
// Kullanım: playDropList; form clearChrome / closePipelinePanel; pozisyon applyJobKind.
function closeDropList() {
  const menu = document.getElementById("dropListMenu");
  if (menu) menu.remove();
}

// Kapalı kutunun altında, verilen içerikle seçenek menüsünü açar.
// Kullanım: playDropList.
function openDropList(select, items) {
  closeDropList();
  if (!select) return null;
  const menu = document.createElement("div");
  menu.id = "dropListMenu";
  menu.className = "job-pick-menu";
  const rect = select.getBoundingClientRect();
  menu.style.left = rect.left + "px";
  menu.style.top = rect.bottom + "px";
  menu.style.width = rect.width + "px";
  (items || []).forEach((item, index) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "job-pick-option" + (index === 0 ? " is-current" : "");
    row.textContent = item.label;
    row.dataset.value = item.value;
    menu.appendChild(row);
  });
  document.body.appendChild(menu);
  return menu;
}

// Kutuyu halkalar, listeyi açar, pick satırını mavi yapıp halkalar ve kapatır.
// items: [{ value, label, pick? }]. stepMs her geçişin süresidir; verilmezse HANDOVER_RING_MS.
// Kullanım: adaylar filter*; form startStep2 / startOk / startFail / startAssigned / startAuth / activityOk / activityFail / activityAuth.
async function playDropList(select, stepMs, items) {
  if (!select) return;
  const step = stepMs == null ? HANDOVER_RING_MS : stepMs;
  const list = items || [];
  const picked = list.find((item) => item.pick) || list[0];
  ring(select, step);
  await wait(step);
  const menu = openDropList(select, list);
  await wait(step);
  const choice = menu && picked ? menu.querySelector('[data-value="' + picked.value + '"]') : null;
  if (menu) menu.querySelectorAll("button").forEach((btn) => btn.classList.remove("is-current"));
  if (choice) choice.classList.add("is-hover");
  ring(choice, step);
  await wait(step);
  if (picked) select.value = picked.value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  closeDropList();
}

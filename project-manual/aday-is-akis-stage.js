// Aday iş akış sahnesi: defter, aktivite güncelle ve son adımı geri al.
// Oynatma halkalar, sonra düğmenin kendi click dinleyicisini çalıştırır.
// Kullanım: aday-is-akis-stage.html; giris.js tt-aday-is-akis-report.

const CAPSULE_MS = 2000;
const SESSION_CAPSULE = "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";
const ACTIVITIES = [
  { id: 21, name: "Başvuru alındı" },
  { id: 22, name: "Ön eleme" },
  { id: 23, name: "Mülakat" },
  { id: 24, name: "Teklif" },
  { id: 25, name: "Mail gönderildi" }
];
const SEED = [
  {
    id: 1,
    job_title: "Yazılım Geliştirici",
    activity_name: "Mülakat",
    logs: [
      { id: 11, activity_id: 22, activity_name: "Ön eleme", changed_at: "2026-09-12T09:00:00" },
      { id: 12, activity_id: 23, activity_name: "Mülakat", changed_at: "2026-09-18T14:30:00" }
    ]
  },
  {
    id: 2,
    job_title: "Ürün Yöneticisi",
    activity_name: "Başvuru alındı",
    logs: [
      { id: 21, activity_id: 21, activity_name: "Başvuru alındı", changed_at: "2026-09-20T10:00:00" }
    ]
  }
];

let applications = [];
let updateApp = null;
let logSeq = 100;
let statusHideTimer = null;
let toastHideTimer = null;
let playGen = 0;
let loadMode = "ok";
let scenarioDrivesLoad = false;
let pendingResult = "ok";

// Sıfırlama, süren senaryonun bekleyişini keser. Sayfa yenilenmez.
// Kullanım: resetAdayIsAkis; pace içindeki wait.
const handoverWait = wait;
wait = async function (ms) {
  const gen = playGen;
  await handoverWait(ms);
  if (gen !== playGen) {
    const err = new Error("play-stopped");
    err.name = "PlayStopped";
    throw err;
  }
};

// Bekler. Sıfırlama keserse false döner.
// Kullanım: submitUpdate; undoApp; reloadLedger.
async function pause(ms) {
  try {
    await wait(ms);
    return true;
  } catch (err) {
    if (err && err.name === "PlayStopped") return false;
    throw err;
  }
}

// Alt #status kapsülünü boyar. Hata ve bilgi 2 sn sonra silinir.
// Kullanım: reloadLedger; submitUpdate; undoApp; showLoginLock.
function setStatus(msg, tone) {
  const el = document.getElementById("status");
  const text = msg == null ? "" : String(msg);
  el.textContent = text;
  el.classList.remove("is-error", "is-info", "is-ok", "is-busy");
  if (statusHideTimer) {
    clearTimeout(statusHideTimer);
    statusHideTimer = null;
  }
  if (!text) return;
  el.classList.add(tone === "error" ? "is-error" : "is-info");
  statusHideTimer = setTimeout(() => {
    if (el.textContent !== text) return;
    el.textContent = "";
    el.classList.remove("is-error", "is-info", "is-ok", "is-busy");
  }, CAPSULE_MS);
}

// Kısa bildirim. Popup showToast.
// Kullanım: submitUpdate; undoApp.
function showToast(message, tone) {
  const dock = document.getElementById("toastDock");
  dock.innerHTML = "";
  if (toastHideTimer) clearTimeout(toastHideTimer);
  const bubble = document.createElement("div");
  bubble.className = "toast-bubble " + (tone || "success");
  bubble.textContent = message;
  dock.appendChild(bubble);
  requestAnimationFrame(() => bubble.classList.add("show"));
  toastHideTimer = setTimeout(() => {
    bubble.classList.remove("show");
    bubble.classList.add("hide");
    setTimeout(() => {
      if (bubble.parentNode === dock) bubble.remove();
    }, 280);
  }, CAPSULE_MS);
}

// Log zamanını kısa tr-TR metne çevirir. Popup formatProcessWhen.
// Kullanım: paintJobBlock.
function formatProcessWhen(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch (_) {
    return "";
  }
}

// Geçilmiş aktivite kimlikleri. Popup usedActivityIds.
// Kullanım: openUpdate; submitUpdate.
function usedActivityIds(app) {
  const ids = [];
  for (const log of (app && app.logs) || []) {
    if (log && log.activity_id) ids.push(Number(log.activity_id));
  }
  return ids;
}

// Seçili option yazısını özel düğmeye yazar. Popup syncSelectDisplay.
// Kullanım: mountActivityPick; closeUpdate.
function syncSelectDisplay(select) {
  const wrap = select && select.closest(".act-pick");
  const btn = wrap && wrap.querySelector(".act-pick-btn");
  const opt = select && select.options[select.selectedIndex];
  if (btn) btn.textContent = (opt && opt.textContent) || "";
}

// Geçilmiş satırlı aktivite menüsü. Popup mountActivityPick.
// Kullanım: fillActivitySelect.
function mountActivityPick(select) {
  let wrap = select.closest(".act-pick");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "act-pick";
    select.parentNode.insertBefore(wrap, select);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "act-pick-btn";
    const list = document.createElement("div");
    list.className = "act-pick-list hidden";
    wrap.append(btn, list, select);
  }
  select.classList.add("act-pick-native");
  const btn = wrap.querySelector(".act-pick-btn");
  const list = wrap.querySelector(".act-pick-list");
  list.innerHTML = "";
  [...select.options].forEach((opt) => {
    const used = !!opt.disabled;
    const row = document.createElement(used ? "div" : "button");
    if (!used) row.type = "button";
    row.className = "act-pick-item" + (used ? " is-used" : "");
    row.textContent = opt.textContent;
    if (!used) {
      row.addEventListener("click", (e) => {
        e.stopPropagation();
        select.value = opt.value;
        btn.textContent = opt.textContent;
        list.classList.add("hidden");
      });
    }
    list.append(row);
  });
  syncSelectDisplay(select);
  btn.onclick = (e) => {
    e.stopPropagation();
    const willOpen = list.classList.contains("hidden");
    document.querySelectorAll(".act-pick-list").forEach((el) => el.classList.add("hidden"));
    if (!willOpen) return;
    const rect = btn.getBoundingClientRect();
    list.style.left = rect.left + "px";
    list.style.top = (rect.bottom + 4) + "px";
    list.style.width = rect.width + "px";
    list.classList.remove("hidden");
  };
}

// Aktivite kutusunu doldurur. Popup fillSelect.
// Kullanım: openUpdate.
function fillActivitySelect(select, usedIds) {
  select.innerHTML = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = "Aktivite seç…";
  select.append(first);
  const used = new Set(usedIds || []);
  ACTIVITIES.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = String(item.id);
    if (used.has(item.id)) {
      opt.disabled = true;
      opt.textContent = item.name + " (Geçildi)";
    } else {
      opt.textContent = item.name;
    }
    select.append(opt);
  });
  mountActivityPick(select);
}

// Aktivite panelini kapatır. Popup closeProcessUpdatePanel.
// Kullanım: İptal; Kaydet; Escape; resetAdayIsAkis; showLoginLock.
function closeUpdate() {
  updateApp = null;
  const panel = document.getElementById("processUpdatePanel");
  panel.classList.add("hidden");
  panel.setAttribute("aria-hidden", "true");
  const select = document.getElementById("processUpdateActivity");
  select.value = "";
  syncSelectDisplay(select);
  document.getElementById("processUpdateHint").textContent = "";
  document.querySelectorAll(".act-pick-list").forEach((el) => el.classList.add("hidden"));
}

// Aktivite panelini açar. Popup openProcessUpdatePanel.
// Kullanım: Aktivite güncelle.
function openUpdate(app) {
  updateApp = app;
  document.getElementById("processUpdateHint").textContent =
    (app.job_title || "") + (app.activity_name ? " · Şu an: " + app.activity_name : "");
  fillActivitySelect(document.getElementById("processUpdateActivity"), usedActivityIds(app));
  const panel = document.getElementById("processUpdatePanel");
  panel.classList.remove("hidden");
  panel.setAttribute("aria-hidden", "false");
}

// Seçilen aktiviteyi loga ekler. Boş veya geçilmiş seçim istek atmaz.
// Oturum veya 404 seçilmişse yazılmaz. Başarıda defter yeniden yüklenir.
// Kullanım: #processUpdateSubmit.
async function submitUpdate() {
  const select = document.getElementById("processUpdateActivity");
  const activityId = select.value ? Number(select.value) : 0;
  const app = updateApp;
  const mode = pendingResult;
  pendingResult = "ok";
  if (!app || !activityId || usedActivityIds(app).indexOf(activityId) !== -1) {
    showToast("Geçilmiş bir aktivite seçilemez.", "error");
    return;
  }
  setStatus("Aktivite güncelleniyor...");
  if (!(await pause(400))) return;
  if (mode === "auth") {
    closeUpdate();
    showLoginLock();
    return;
  }
  if (mode === "fail") {
    showToast("İş akışı bulunamadı.", "error");
    setStatus("");
    return;
  }
  const item = ACTIVITIES.find((row) => row.id === activityId);
  app.logs.push({
    id: ++logSeq,
    activity_id: activityId,
    activity_name: item ? item.name : "—",
    changed_at: new Date().toISOString()
  });
  app.activity_name = item ? item.name : app.activity_name;
  closeUpdate();
  showToast("İş akışı güncellendi.", "success");
  loadMode = "ok";
  await reloadLedger();
}

// Son adımı geri alma onayı. Popup askUndoLastActivity.
// Kullanım: undoApp.
function askUndo(logCount) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "handover-modal";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";
    const title = document.createElement("div");
    title.style.cssText = "font-weight:bold;margin-bottom:6px;";
    title.textContent = "Son adımı geri al";
    const warn = document.createElement("div");
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = logCount > 1
      ? "Son aktivite logdan silinecek ve bir önceki adım yüklenecek."
      : "Bu başvurunun tek adımı var. Geri alınca başvuru kalkar.";
    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";
    const no = document.createElement("button");
    no.type = "button";
    no.textContent = "İptal";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";
    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Geri al";
    yes.style.cssText = "flex:1;padding:8px;background:#8a6d00;color:#fff;border:none;border-radius:6px;cursor:pointer;";
    const finish = (value) => { overlay.remove(); resolve(value); };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));
    btns.append(no, yes);
    box.append(title, warn, btns);
    overlay.append(box);
    document.body.appendChild(overlay);
  });
}

// Son logu siler. Tek adım başvuruyu kaldırır. Popup undoProcessApp.
// Oturum veya !ok seçilmişse adım durur. Başarıda defter yeniden yüklenir.
// Kullanım: Geri al onayı.
async function undoApp(app) {
  const ok = await askUndo((app.logs && app.logs.length) || 1);
  if (!ok) return;
  const mode = pendingResult;
  pendingResult = "ok";
  setStatus("Son adım geri alınıyor...");
  if (!(await pause(400))) return;
  if (mode === "auth") {
    showLoginLock();
    return;
  }
  if (mode === "fail") {
    showToast("Son adım geri alınamadı.", "error");
    setStatus("");
    return;
  }
  app.logs.pop();
  if (!app.logs.length) {
    applications = applications.filter((row) => row.id !== app.id);
  } else {
    app.activity_name = app.logs[app.logs.length - 1].activity_name;
  }
  showToast("Son adım geri alındı.", "success");
  loadMode = "ok";
  await reloadLedger();
}

// Bir işin başlığını, günlüğünü ve son adımdaki Geri al düğmesini basar.
// Popup paintProcessJobBlock.
// Kullanım: paintLedger.
function paintJobBlock(app) {
  const block = document.createElement("div");
  block.className = "process-job";
  const head = document.createElement("div");
  head.className = "process-job-head";
  const title = document.createElement("div");
  title.className = "process-job-title";
  title.textContent = app.job_title || "İsimsiz pozisyon";
  const upd = document.createElement("button");
  upd.type = "button";
  upd.id = "update-" + app.id;
  upd.textContent = "Aktivite güncelle";
  upd.addEventListener("click", () => openUpdate(app));
  head.append(title, upd);
  block.append(head);
  const logs = app.logs || [];
  if (!logs.length) {
    const empty = document.createElement("div");
    empty.className = "process-log";
    empty.textContent = "Bu işte henüz aktivite kaydı yok.";
    block.append(empty);
    return block;
  }
  const last = logs[logs.length - 1];
  logs.forEach((log) => {
    const row = document.createElement("div");
    row.className = "process-log" + (log.id === last.id ? " is-current" : "");
    const when = document.createElement("span");
    when.className = "when";
    when.textContent = formatProcessWhen(log.changed_at) || "—";
    const name = document.createElement("span");
    name.className = "act";
    name.textContent = log.activity_name || "—";
    row.append(when, name);
    if (log.id === last.id) {
      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "undo-app-btn";
      undo.id = "undo-" + app.id;
      undo.textContent = "Geri al";
      undo.addEventListener("click", () => undoApp(app));
      row.append(undo);
    }
    block.append(row);
  });
  return block;
}

// Adayın iş bloklarını basar. Popup paintProcessLedger.
// Kullanım: reloadLedger; resetAdayIsAkis.
function paintLedger() {
  const list = document.getElementById("processDetailList");
  list.innerHTML = "";
  if (!applications.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu adayın iş akışı yok.";
    list.appendChild(empty);
    return;
  }
  applications.forEach((app) => list.appendChild(paintJobBlock(app)));
}

// Defteri yeniden ister. Popup showProcessDetail yüklemesi.
// Kullanım: Yenile; submitUpdate; undoApp; playTopic.
async function reloadLedger() {
  const token = playGen;
  const list = document.getElementById("processDetailList");
  const refreshBtn = document.getElementById("processDetailRefreshBtn");
  list.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "hist-loading";
  const spin = document.createElement("div");
  spin.className = "hist-spinner";
  spin.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "hist-loading-text";
  label.textContent = "Yükleniyor...";
  wrap.append(spin, label);
  list.appendChild(wrap);
  if (refreshBtn) refreshBtn.disabled = true;
  setStatus("Süreç yükleniyor...");
  if (!(await pause(500))) return;
  if (token !== playGen) return;
  if (refreshBtn) refreshBtn.disabled = false;
  if (loadMode === "auth") {
    showLoginLock();
    return;
  }
  if (loadMode === "none") {
    list.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Süreç yüklenemedi.";
    list.appendChild(empty);
    setStatus("Bu adayın iş akışı yok.", "error");
    return;
  }
  paintLedger();
  setStatus("");
}

// Açık geri-al onayını iptal eder. Kullanım: resetAdayIsAkis; showLoginLock.
function dismissUndo() {
  document.querySelectorAll(".handover-modal button").forEach((btn) => {
    if (btn.textContent === "İptal") btn.click();
  });
  document.querySelectorAll(".handover-modal").forEach((el) => el.remove());
}

// Oturum düşünce Giriş’i açar. Ekran silik kalır; ortada Sahneyi sıfırla durur.
// Kullanım: reloadLedger auth; submitUpdate; undoApp.
function showLoginLock() {
  closeUpdate();
  dismissUndo();
  document.getElementById("processDetailView").classList.add("hidden");
  document.getElementById("loginView").classList.remove("hidden");
  document.getElementById("appTabs").classList.add("hidden");
  document.getElementById("popupChrome").classList.add("dimmed");
  document.getElementById("loginBlocker").classList.remove("hidden");
  setStatus(SESSION_CAPSULE, "error");
}

// Giriş kilidini kapatır. Kullanım: resetAdayIsAkis.
function hideLoginLock() {
  document.getElementById("popupChrome").classList.remove("dimmed");
  document.getElementById("loginBlocker").classList.add("hidden");
  document.getElementById("loginView").classList.add("hidden");
  document.getElementById("processDetailView").classList.remove("hidden");
  document.getElementById("appTabs").classList.remove("hidden");
}

// Defteri açılıştaki iki başvuruya döndürür. Sayfa yenilenmez.
// Kullanım: playTopic başı; tt-aday-is-akis-report reset; Sahneyi sıfırla.
function resetAdayIsAkis() {
  playGen += 1;
  applications = JSON.parse(JSON.stringify(SEED));
  logSeq = 100;
  loadMode = "ok";
  scenarioDrivesLoad = false;
  pendingResult = "ok";
  hideLoginLock();
  dismissUndo();
  closeUpdate();
  document.getElementById("toastDock").innerHTML = "";
  document.getElementById("processDetailTitle").textContent = "Demo-Aday";
  const refreshBtn = document.getElementById("processDetailRefreshBtn");
  if (refreshBtn) refreshBtn.disabled = false;
  setStatus("");
  paintLedger();
}

// Halkalar, sonra düğmenin click dinleyicisini çalıştırır. Kullanım: playTopic.
async function press(el) {
  await pace(el);
  if (el) el.click();
}

// Yazılım Geliştirici güncellemesini açar ve Teklif’i seçer.
// Boş Kaydet yalnız başarılı güncellemede gösterilir.
// Kullanım: playTopic activityOk / activityFail / activityAuth.
async function playUpdate(mode) {
  await press(document.getElementById("update-1"));
  if (mode === "ok") await press(document.getElementById("processUpdateSubmit"));
  await press(document.querySelector(".act-pick-btn"));
  const teklif = [...document.querySelectorAll(".act-pick-item")].find((el) => el.textContent === "Teklif");
  await press(teklif);
  pendingResult = mode;
  await press(document.getElementById("processUpdateSubmit"));
}

// Yazılım Geliştirici veya tek adımlı başvurunun son adımını onaylar.
// Kullanım: playTopic undoOk / undoSole / undoFail / undoAuth.
async function playUndo(mode, undoId) {
  await press(document.getElementById(undoId || "undo-1"));
  const yes = [...document.querySelectorAll(".handover-modal button")].find((el) => el.textContent === "Geri al");
  pendingResult = mode;
  await press(yes);
}

// Üst sayfadaki Oynat hedefini sahnede gösterir. Kullanım: tt-aday-is-akis-report play.
async function playTopic(topic) {
  resetAdayIsAkis();
  try {
    if (topic === "ledgerOk" || topic === "ledgerNone" || topic === "flowAuth") {
      scenarioDrivesLoad = true;
      loadMode = topic === "ledgerNone" ? "none" : topic === "flowAuth" ? "auth" : "ok";
      await press(document.getElementById("processDetailRefreshBtn"));
      scenarioDrivesLoad = false;
      return;
    }
    if (topic === "activityOk") await playUpdate("ok");
    else if (topic === "activityFail") await playUpdate("fail");
    else if (topic === "activityAuth") await playUpdate("auth");
    else if (topic === "undoOk") await playUndo("ok");
    else if (topic === "undoSole") await playUndo("ok", "undo-2");
    else if (topic === "undoFail") await playUndo("fail");
    else if (topic === "undoAuth") await playUndo("auth");
  } catch (err) {
    if (!err || err.name !== "PlayStopped") throw err;
  }
}

document.getElementById("processUpdateClose").addEventListener("click", closeUpdate);
document.getElementById("processUpdateCancel").addEventListener("click", closeUpdate);
document.getElementById("processUpdateSubmit").addEventListener("click", () => {
  void submitUpdate();
});
document.getElementById("processDetailRefreshBtn").addEventListener("click", () => {
  if (!scenarioDrivesLoad) loadMode = "ok";
  void reloadLedger();
});
document.getElementById("loginResetBtn").addEventListener("click", resetAdayIsAkis);
document.addEventListener("click", () => {
  document.querySelectorAll(".act-pick-list").forEach((el) => el.classList.add("hidden"));
});
document.addEventListener("keydown", (e) => {
  const panel = document.getElementById("processUpdatePanel");
  if (e.key === "Escape" && panel && !panel.classList.contains("hidden")) closeUpdate();
});

resetAdayIsAkis();

window.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.source !== "tt-aday-is-akis-report") return;
  if (data.type === "reset") resetAdayIsAkis();
  if (data.type === "play") void playTopic(data.topic);
});

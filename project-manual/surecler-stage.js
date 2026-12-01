// Süreçler sahnesi: iş akışı listesi, arama, defter, aktivite güncelle ve geri al.
// Yerleşim popup #processesView / #processDetailView ve processes-ui.js ile aynıdır.
// Kullanım: surecler-stage.html; giris.js tt-surecler-report.

const SESSION_CAPSULE = "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";
const CAPSULE_MS = 2000;
const ACTIVITIES = [
  { id: 21, name: "Başvuru alındı" },
  { id: 22, name: "Ön eleme" },
  { id: 23, name: "Mülakat" },
  { id: 24, name: "Teklif" },
  { id: 25, name: "Mail gönderildi" }
];
const SEED = [
  {
    name: "Demo-Aday",
    linkedin_handle: "demo-aday",
    cardId: "procMert",
    applications: [
      {
        id: 1,
        job_title: "Yazılım Geliştirici",
        activity_name: "Mülakat",
        logs: [
          { id: 11, activity_id: 21, activity_name: "Başvuru alındı", changed_at: "2026-09-25T00:32:00" },
          { id: 12, activity_id: 23, activity_name: "Mülakat", changed_at: "2026-09-27T00:28:00" }
        ]
      }
    ]
  },
  {
    name: "Demo-Basvuru",
    linkedin_handle: "demo-basvuru",
    cardId: "procDemo",
    applications: [
      {
        id: 2,
        job_title: "Yazılım Geliştirici",
        activity_name: "Ön eleme",
        logs: [
          { id: 21, activity_id: 21, activity_name: "Başvuru alındı", changed_at: "2026-09-18T09:00:00" },
          { id: 22, activity_id: 22, activity_name: "Ön eleme", changed_at: "2026-09-22T11:15:00" }
        ]
      },
      {
        id: 3,
        job_title: "Ürün Yöneticisi",
        activity_name: "Başvuru alındı",
        logs: [
          { id: 31, activity_id: 21, activity_name: "Başvuru alındı", changed_at: "2026-09-20T10:00:00" }
        ]
      }
    ]
  }
];

let candidates = [];
let openHandle = "";
let updateApp = null;
let logSeq = 100;
let statusHideTimer = null;
let toastHideTimer = null;
let playGen = 0;
let listMode = "ok";

// Alt #status kapsülünü boyar. Hata ve bilgi 2 sn sonra silinir; meşgul kalır.
// Popup süreç bağlaması yükleme cümlesini info olarak basar.
// Kullanım: loadList; openDetail; showLoginLock; arama.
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
  let kind = "is-info";
  if (tone === "error") kind = "is-error";
  else if (tone === "busy") kind = "is-busy";
  else if (tone === "ok" || tone === "success") kind = "is-ok";
  el.classList.add(kind);
  if (kind === "is-busy") return;
  statusHideTimer = setTimeout(() => {
    if (el.textContent !== text) return;
    el.textContent = "";
    el.classList.remove("is-error", "is-info", "is-ok", "is-busy");
  }, CAPSULE_MS);
}

// Kısa bildirim. Popup showToast ile aynı sınıflar.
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
// Kullanım: mountActivityPick.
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

// Liste hedefine spinner basar; aramayı ve Yenile’yi kilitler. Popup showProcessLoading.
// Kullanım: loadList; openDetail.
function showLoading(target, refreshBtn) {
  document.getElementById("processesFilters").classList.add("disabled");
  target.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "hist-loading";
  const spin = document.createElement("div");
  spin.className = "hist-spinner";
  spin.setAttribute("aria-hidden", "true");
  const label = document.createElement("div");
  label.className = "hist-loading-text";
  label.textContent = "Yükleniyor...";
  wrap.append(spin, label);
  target.appendChild(wrap);
  if (refreshBtn) refreshBtn.disabled = true;
}

// Arama kutusuna göre adayları süzer. Popup filterProcessCandidates.
// Kullanım: paintList.
function filteredCandidates() {
  const q = (document.getElementById("processesSearch").value || "").trim().toLowerCase();
  const listed = candidates.filter((person) => (person.applications || []).length);
  if (!q) return { all: listed, shown: listed };
  const shown = listed.filter((person) => {
    const hay = [person.name, person.linkedin_handle].filter(Boolean).join(" ").toLowerCase();
    return hay.indexOf(q) !== -1;
  });
  return { all: listed, shown: shown };
}

// Süreç kartını çizer. Rozet başvuru sayısıdır. Popup buildProcessRow.
// Kullanım: paintList.
function buildRow(person) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "hist-item";
  btn.id = person.cardId || "";
  const body = document.createElement("div");
  body.className = "hist-body";
  const main = document.createElement("div");
  main.className = "hist-main";
  const nameEl = document.createElement("div");
  nameEl.className = "hist-name";
  nameEl.textContent = person.name || person.linkedin_handle || "İsimsiz aday";
  const handleEl = document.createElement("div");
  handleEl.className = "hist-id";
  handleEl.textContent = person.linkedin_handle ? "/" + person.linkedin_handle : "—";
  main.append(nameEl, handleEl);
  const badges = document.createElement("div");
  badges.className = "hist-badges";
  const badge = document.createElement("span");
  badge.className = "hist-badge sent";
  badge.textContent = (person.applications || []).length + " iş";
  badges.append(badge);
  body.append(main, badges);
  btn.append(body);
  btn.addEventListener("click", () => openDetail(person.linkedin_handle));
  return btn;
}

// Listeyi aramaya göre basar. Popup paintProcessList.
// Kullanım: loadList; arama; resetStage.
function paintList() {
  const list = document.getElementById("processesList");
  list.innerHTML = "";
  const pack = filteredCandidates();
  if (!pack.all.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu şirkette iş akışı olan aday yok.";
    list.appendChild(empty);
    setStatus("");
    return;
  }
  if (!pack.shown.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Aramayla eşleşen aday yok.";
    list.appendChild(empty);
    setStatus(pack.all.length + " kayıttan 0 gösteriliyor.");
    return;
  }
  pack.shown.forEach((person) => list.appendChild(buildRow(person)));
  setStatus(pack.shown.length === pack.all.length
    ? ""
    : pack.all.length + " kayıttan " + pack.shown.length + " gösteriliyor.");
}

// Listeyi yükler. Hata ve oturum senaryoları kart çizmez.
// Kullanım: Yenile; playTopic procLoad / procFail / procAuth; Geri.
async function loadList(mode) {
  listMode = mode || "ok";
  const list = document.getElementById("processesList");
  const refreshBtn = document.getElementById("processesRefreshBtn");
  const token = playGen;
  showLoading(list, refreshBtn);
  setStatus("Süreçler yükleniyor...");
  await wait(600);
  if (token !== playGen) return;
  refreshBtn.disabled = false;
  document.getElementById("processesFilters").classList.remove("disabled");
  if (listMode === "auth") {
    showLoginLock();
    return;
  }
  if (listMode === "fail") {
    list.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Süreçler yüklenemedi. Yenile’yi deneyin.";
    list.appendChild(empty);
    setStatus("Süreçler yüklenemedi.", "error");
    return;
  }
  paintList();
}

// Aktivite panelini kapatır. Popup closeProcessUpdatePanel.
// Kullanım: İptal; Kaydet; Geri; Escape; resetStage.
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
  document.getElementById("processUpdateTitle").textContent = "Aktivite güncelle";
  document.getElementById("processUpdateHint").textContent =
    (app.job_title || "") + (app.activity_name ? " · Şu an: " + app.activity_name : "");
  fillActivitySelect(document.getElementById("processUpdateActivity"), usedActivityIds(app));
  const panel = document.getElementById("processUpdatePanel");
  panel.classList.remove("hidden");
  panel.setAttribute("aria-hidden", "false");
}

// Seçilen aktiviteyi loga ekler. Geçilmiş veya boş seçim yerelde kalır.
// Kullanım: #processUpdateSubmit.
function submitUpdate() {
  const select = document.getElementById("processUpdateActivity");
  const activityId = select.value ? Number(select.value) : 0;
  const app = updateApp;
  if (!app || !activityId || usedActivityIds(app).indexOf(activityId) !== -1) {
    showToast("Geçilmiş bir aktivite seçilemez.", "error");
    return;
  }
  const item = ACTIVITIES.find((row) => row.id === activityId);
  setStatus("Aktivite güncelleniyor...");
  app.logs.push({
    id: ++logSeq,
    activity_id: activityId,
    activity_name: item ? item.name : "—",
    changed_at: new Date().toISOString()
  });
  app.activity_name = item ? item.name : app.activity_name;
  closeUpdate();
  showToast("İş akışı güncellendi.", "success");
  paintDetail();
  setStatus("");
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

// Son logu siler. Tek adım başvuruyu kaldırır. Popup undoProcessApp sonucu.
// Kullanım: Geri al onayı.
async function undoApp(app) {
  const person = candidates.find((row) => row.linkedin_handle === openHandle);
  if (!person || !app) return;
  const ok = await askUndo((app.logs && app.logs.length) || 1);
  if (!ok) return;
  setStatus("Son adım geri alınıyor...");
  app.logs.pop();
  if (!app.logs.length) {
    person.applications = person.applications.filter((row) => row.id !== app.id);
  } else {
    app.activity_name = app.logs[app.logs.length - 1].activity_name;
  }
  showToast("Son adım geri alındı.", "success");
  paintDetail();
  setStatus("");
}

// Bir işin başlığını, günlüğünü ve son adımdaki Geri al düğmesini basar.
// Popup paintProcessJobBlock.
// Kullanım: paintDetail.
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
      undo.textContent = "Geri al";
      undo.addEventListener("click", () => undoApp(app));
      row.append(undo);
    }
    block.append(row);
  });
  return block;
}

// Açık adayın iş bloklarını basar. Popup paintProcessLedger.
// Kullanım: openDetail; submitUpdate; undoApp.
function paintDetail() {
  const person = candidates.find((row) => row.linkedin_handle === openHandle);
  const title = document.getElementById("processDetailTitle");
  const list = document.getElementById("processDetailList");
  title.textContent = (person && (person.name || person.linkedin_handle)) || "Süreç";
  list.innerHTML = "";
  const apps = (person && person.applications) || [];
  if (!apps.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu adayın iş akışı yok.";
    list.appendChild(empty);
    return;
  }
  apps.forEach((app) => list.appendChild(paintJobBlock(app)));
}

// Defteri silik gösterir. Tıklanmaz; ortada Sahneyi sıfırla durur.
// İş akışının kendisi Aday İş Akış sahnesindedir.
// Kullanım: openDetail.
function showFlowLock() {
  document.getElementById("popupChrome").classList.add("handover-form");
  document.getElementById("flowLock").classList.remove("hidden");
}

// Defter kilidini kaldırır. Kullanım: hideLoginLock; showList; showLoginLock.
function hideFlowLock() {
  document.getElementById("popupChrome").classList.remove("handover-form");
  document.getElementById("flowLock").classList.add("hidden");
}

// Defter ekranını açar, sonra kilitler. Popup showProcessDetail yerleşimi.
// Kullanım: kart tıklama; defter Yenile.
async function openDetail(handle) {
  openHandle = handle || openHandle;
  closeUpdate();
  document.getElementById("processesView").classList.add("hidden");
  document.getElementById("processDetailView").classList.remove("hidden");
  document.body.dataset.page = "process-detail";
  showFlowLock();
  const list = document.getElementById("processDetailList");
  const refreshBtn = document.getElementById("processDetailRefreshBtn");
  const token = playGen;
  showLoading(list, refreshBtn);
  setStatus("Süreç yükleniyor...");
  await wait(500);
  if (token !== playGen) return;
  refreshBtn.disabled = false;
  document.getElementById("processesFilters").classList.remove("disabled");
  paintDetail();
  setStatus("");
}

// Liste ekranına döner ve listeyi yeniden ister. Popup detay Geri → showProcesses.
// Kullanım: #processDetailBackBtn.
function showList() {
  closeUpdate();
  dismissUndo();
  hideFlowLock();
  document.getElementById("processDetailView").classList.add("hidden");
  document.getElementById("processesView").classList.remove("hidden");
  document.body.dataset.page = "processes";
  openHandle = "";
  void loadList("ok");
}

// Oturum düşünce Giriş’i açar. Liste çizilmez. Ortada Sahneyi sıfırla durur.
// Kullanım: loadList auth.
function showLoginLock() {
  closeUpdate();
  hideFlowLock();
  document.getElementById("processesView").classList.add("hidden");
  document.getElementById("processDetailView").classList.add("hidden");
  document.getElementById("loginView").classList.remove("hidden");
  document.getElementById("appTabs").classList.add("hidden");
  document.getElementById("popupChrome").classList.add("dimmed");
  document.getElementById("loginBlocker").classList.remove("hidden");
  setStatus(SESSION_CAPSULE, "error");
}

// Giriş kilidini kapatır. Kullanım: resetStage.
function hideLoginLock() {
  hideFlowLock();
  document.getElementById("popupChrome").classList.remove("dimmed");
  document.getElementById("loginBlocker").classList.add("hidden");
  document.getElementById("loginView").classList.add("hidden");
  document.getElementById("appTabs").classList.remove("hidden");
  document.getElementById("processesView").classList.remove("hidden");
  document.getElementById("processDetailView").classList.add("hidden");
}

// Açık geri-al onayını iptal eder. Kullanım: resetStage; showList.
function dismissUndo() {
  document.querySelectorAll(".handover-modal button").forEach((btn) => {
    if (btn.textContent === "İptal") btn.click();
  });
  document.querySelectorAll(".handover-modal").forEach((el) => el.remove());
}

// Sahneyi yüklü listeye döndürür. Kullanım: playTopic başı; parent reset; Sahneyi sıfırla.
function resetStage() {
  playGen += 1;
  candidates = JSON.parse(JSON.stringify(SEED));
  logSeq = 100;
  listMode = "ok";
  openHandle = "";
  hideLoginLock();
  closeUpdate();
  dismissUndo();
  document.getElementById("toastDock").innerHTML = "";
  document.getElementById("processesSearch").value = "";
  document.getElementById("processesFilters").classList.remove("disabled");
  document.getElementById("processesRefreshBtn").disabled = false;
  document.getElementById("processDetailRefreshBtn").disabled = false;
  document.body.dataset.page = "processes";
  setStatus("");
  paintList();
}

// Üst sayfadaki Oynat hedefini sahnede gösterir. Kullanım: tt-surecler-report play.
async function playTopic(topic) {
  resetStage();
  const gen = playGen;
  if (topic === "procLoad" || topic === "procFail" || topic === "procAuth") {
    await pace(document.getElementById("processesRefreshBtn"));
    if (playGen !== gen) return;
  }
  if (topic === "procLoad") {
    await loadList("ok");
    return;
  }
  if (topic === "procFail") {
    await loadList("fail");
    return;
  }
  if (topic === "procAuth") {
    await loadList("auth");
    return;
  }
  if (topic === "procSearch") {
    const search = document.getElementById("processesSearch");
    await typeInto(search, "Mert");
    if (playGen !== gen) return;
    await wait(800);
    if (playGen !== gen) return;
    await typeInto(search, "zzz");
  }
}

document.getElementById("processesSearch").addEventListener("input", () => {
  if (document.getElementById("processesFilters").classList.contains("disabled")) return;
  if (listMode === "fail") return;
  paintList();
});
document.getElementById("processesRefreshBtn").addEventListener("click", () => {
  void loadList("ok");
});
document.getElementById("processDetailRefreshBtn").addEventListener("click", () => {
  if (openHandle) void openDetail(openHandle);
});
document.getElementById("processDetailBackBtn").addEventListener("click", showList);
document.getElementById("processUpdateClose").addEventListener("click", closeUpdate);
document.getElementById("processUpdateCancel").addEventListener("click", closeUpdate);
document.getElementById("processUpdateSubmit").addEventListener("click", submitUpdate);
document.getElementById("loginResetBtn").addEventListener("click", resetStage);
document.getElementById("flowResetBtn").addEventListener("click", resetStage);
document.addEventListener("click", () => {
  document.querySelectorAll(".act-pick-list").forEach((el) => el.classList.add("hidden"));
});
document.addEventListener("keydown", (e) => {
  const panel = document.getElementById("processUpdatePanel");
  if (e.key === "Escape" && panel && !panel.classList.contains("hidden")) closeUpdate();
});

resetStage();

window.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.source !== "tt-surecler-report") return;
  if (data.type === "play") void playTopic(data.topic);
  if (data.type === "reset") resetStage();
  if (data.type === "ring") ring(document.getElementById(data.id));
});

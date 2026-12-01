// =============================================================================
// pipeline-ui.js — İnceleme formunda işe alım süreci UI
// =============================================================================
// #reviewView altındaki “İşe alım süreci başlat” ve mevcut başvurular tablosunu
// yönetir. Satırdaki Güncelle, o iş için süreç paneline (processes) yönlendirir.
//
// İçerik / görev:
// - pipelineState + bindPipelineUi geri çağrıları (toast, status, auth).
// - refreshReviewPipeline / lock / start formu (iş seç → aktivite → başlat).
// - pipelinePanel overlay adımları.
//
// api.js pipeline endpoint’lerine bağlıdır; yalnızca sent + depoda kayıtlı
// adaylarda tam işlevseldir. Taslak veya depoda yoksa UI kilitlenir.
// =============================================================================
// İnceleme formundaki işe alım süreci: başlat + tablo; satırdaki Güncelle o işin süreç panelini açar.
let pipelineState = null;
let pipelineOpts = {
  getProfileUrl: () => "",
  onToast: () => {},
  onStatus: () => {},
  onAuthExpired: () => {}
};

let pipelineUnlocked = false;
let pipelineIsSent = false;

// pipelineEls — Süreç UI DOM referanslarını (başlat butonu, tablo, overlay adımları, select’ler) tek nesnede toplar.
// Kullanım: pipeline-ui.js (setPipelineLocked, renderPipelineApps, panel aç/kapa, submit, draft, bindPipelineUi).
function pipelineEls() {
  return {
    startBtn: document.getElementById("startPipelineBtn"),
    hint: document.getElementById("pipelineHint"),
    stack: document.getElementById("pipelineStack"),
    block: document.getElementById("pipelineBlock"),
    appsBox: document.getElementById("pipelineApps"),
    panel: document.getElementById("pipelinePanel"),
    title: document.getElementById("pipelinePanelTitle"),
    closeBtn: document.getElementById("pipelinePanelClose"),
    startForm: document.getElementById("pipelineStartForm"),
    startStep1: document.getElementById("pipelineStartStep1"),
    startStep2: document.getElementById("pipelineStartStep2"),
    startJob: document.getElementById("pipelineStartJob"),
    startActivity: document.getElementById("pipelineStartActivity"),
    startJobHint: document.getElementById("pipelineStartJobHint")
  };
}

// usedActivityIds — Başvurudaki kullanılmış / güncel aktivite id’lerini dizi olarak döner; tekrar seçilemez adımlar için.
// Önce used_activity_ids; yoksa activity_id + logs[].activity_id birleşimi.
// Kullanım: processes-ui.js (openProcessUpdatePanel fillSelect, submitProcessUpdate geçilmiş kontrolü).
function usedActivityIds(app) {
  if (app && Array.isArray(app.used_activity_ids) && app.used_activity_ids.length) {
    return app.used_activity_ids.map(Number);
  }
  const ids = [];
  if (app && app.activity_id) ids.push(Number(app.activity_id));
  for (const log of (app && app.logs) || []) {
    if (log && log.activity_id) ids.push(Number(log.activity_id));
  }
  return ids;
}

// fillSelect — <select>’i boşaltıp placeholder + id/title (veya name) seçeneklerini yazar.
// usedIds verilirse geçilmiş adımlar disabled + “(Geçildi)” olur ve mountActivityPick ile özel menü kurulur.
// Kullanım: jobs-ui.js (aktivite select’leri), pipeline-ui.js (iş/aktivite adımları), processes-ui.js (aktivite güncelle).
function fillSelect(select, items, placeholder, usedIds) {
  if (!select) return;
  select.innerHTML = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = placeholder;
  select.append(first);
  const used = new Set();
  const raw = Array.isArray(usedIds) ? usedIds : (usedIds != null && usedIds !== "" ? [usedIds] : []);
  for (const id of raw) {
    const n = Number(id);
    if (!Number.isNaN(n)) used.add(n);
  }
  const markUsed = usedIds !== undefined;
  for (const item of items || []) {
    const opt = document.createElement("option");
    opt.value = String(item.id);
    const label = item.title || item.name || "";
    if (markUsed && used.has(Number(item.id))) {
      opt.disabled = true;
      opt.textContent = label + " (Geçildi)";
    } else {
      opt.textContent = label;
    }
    select.append(opt);
  }
  if (markUsed) mountActivityPick(select);
}

// syncSelectDisplay — Özel .act-pick buton metnini native <select>’teki seçili option ile senkronlar.
// Kullanım: jobs-ui.js (draft restore), processes-ui.js (restoreProcessPanelDraft aktivite seçimi).
function syncSelectDisplay(select) {
  if (!select) return;
  const wrap = select.closest(".act-pick");
  const btn = wrap && wrap.querySelector(".act-pick-btn");
  const opt = select.options[select.selectedIndex];
  if (btn) btn.textContent = (opt && opt.textContent) || "";
}

// mountActivityPick — Geçilmiş (disabled) satırları özel açılır menüde gösterir; hover mavi, tıklama yok.
// Native select’i .act-pick sarmalayıcısına alır; kullanılabilir satırlar seçimi yazar.
// Kullanım: pipeline-ui.js (yalnızca fillSelect, usedIds işaretliyken).
function mountActivityPick(select) {
  if (!select) return;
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
    if (used) {
      row.addEventListener("click", (e) => e.stopPropagation());
    } else {
      row.addEventListener("click", (e) => {
        e.stopPropagation();
        select.value = opt.value;
        btn.textContent = opt.textContent;
        list.classList.add("hidden");
      });
    }
    list.append(row);
  });
  const cur = select.options[select.selectedIndex];
  btn.textContent = (cur && cur.textContent) || "";
  btn.onclick = (e) => {
    e.stopPropagation();
    const willOpen = list.classList.contains("hidden");
    document.querySelectorAll(".act-pick-list").forEach((el) => el.classList.add("hidden"));
    if (!willOpen) return;
    const r = btn.getBoundingClientRect();
    list.style.left = r.left + "px";
    list.style.top = r.bottom + 4 + "px";
    list.style.width = r.width + "px";
    list.classList.remove("hidden");
  };
  if (!window._actPickBound) {
    window._actPickBound = true;
    document.addEventListener("click", () => {
      document.querySelectorAll(".act-pick-list").forEach((el) => el.classList.add("hidden"));
    });
  }
}

// setPipelineLocked — İnceleme süreç alanını kilitler/açar: başlat butonu, stack/block sınıfları, hint metni.
// Kullanım: pipeline-ui.js (refreshReviewPipelineQuiet, refreshReviewPipeline kilit/aç yolları).
function setPipelineLocked(locked, message) {
  pipelineUnlocked = !locked;
  const { startBtn, hint, stack, block } = pipelineEls();
  if (startBtn) startBtn.disabled = !!locked;
  if (stack) stack.classList.toggle("locked", !!locked);
  if (block) block.classList.toggle("inactive", !!locked);
  if (hint) {
    if (locked && message) {
      hint.textContent = message;
      hint.classList.remove("hidden");
    } else {
      hint.textContent = "";
      hint.classList.add("hidden");
    }
  }
}

// renderPipelineApps — Depodan gelen başvuruları iş/aktivite tablosuna çizer; boş/hata halinde bilgi kutusu basar.
// Satırdaki “Güncelle” openJobAppProcessPanel açar; onAfterChange = refreshReviewPipelineQuiet.
// Kullanım: pipeline-ui.js (quiet/normal yenileme, submitStartPipeline sonrası).
function renderPipelineApps(state) {
  const { appsBox } = pipelineEls();
  if (!appsBox) return;
  appsBox.innerHTML = "";

  if (!state) {
    const empty = document.createElement("div");
    empty.className = "app-empty";
    empty.textContent = "İş akışları yüklenemedi.";
    appsBox.append(empty);
    return;
  }

  const apps = state.applications || [];
  if (!apps.length) {
    const empty = document.createElement("div");
    empty.className = "app-empty";
    empty.textContent = "Bu aday henüz bir iş akışında değil.";
    appsBox.append(empty);
    return;
  }

  const table = document.createElement("table");
  table.className = "app-table";
  table.innerHTML = "<thead><tr><th>İş</th><th>Aktivite</th><th></th></tr></thead>";
  const tbody = document.createElement("tbody");
  for (const app of apps) {
    const tr = document.createElement("tr");
    const jobTd = document.createElement("td");
    jobTd.textContent = app.job_title || "—";
    const actTd = document.createElement("td");
    actTd.textContent = app.activity_name || "—";
    const actionTd = document.createElement("td");
    actionTd.className = "actions";
    const upd = document.createElement("button");
    upd.type = "button";
    upd.className = "update-app-btn";
    upd.textContent = "Güncelle";
    upd.addEventListener("click", () => {
      openJobAppProcessPanel(
        {
          id: app.id,
          linkedin_handle: state.linkedin_handle,
          job_title: app.job_title
        },
        {
          title: app.job_title || "Süreç",
          onAfterChange: refreshReviewPipelineQuiet
        }
      );
    });
    actionTd.append(upd);
    tr.append(jobTd, actTd, actionTd);
    tbody.append(tr);
  }
  table.append(tbody);
  appsBox.append(table);
}

// refreshReviewPipelineQuiet — Panelden güncelle/geri al sonrası tabloyu inceleme formundan ayrılmadan sessizce yeniler.
// Kullanım: pipeline-ui.js (renderPipelineApps → openJobAppProcessPanel onAfterChange); doğrudan dış çağrı yok.
async function refreshReviewPipelineQuiet() {
  if (!pipelineIsSent) return;
  const url = pipelineOpts.getProfileUrl();
  if (!url) return;
  try {
    pipelineState = await fetchCandidatePipeline(url);
    if (pipelineState && pipelineState.in_depot) {
      setPipelineLocked(false);
      renderPipelineApps(pipelineState);
    }
  } catch (err) {
    if (handleAuthExpired(err, pipelineOpts.onAuthExpired)) return;
  }
}

// closePipelinePanel — Süreç başlat overlay’ini kapatır; adımları ve select değerlerini sıfırlar, draft zamanlar.
// Kullanım: main.js (hideAllViews), pipeline-ui.js (açılış/sıfırlama, Escape, submit başarı, bind close).
function closePipelinePanel() {
  const els = pipelineEls();
  if (!els.panel) return;
  els.panel.classList.add("hidden");
  els.panel.setAttribute("aria-hidden", "true");
  els.startForm.classList.remove("hidden");
  els.startStep1.classList.remove("hidden");
  els.startStep2.classList.add("hidden");
  if (els.startJob) els.startJob.value = "";
  if (els.startActivity) els.startActivity.value = "";
  els.title.textContent = "İşe alım süreci başlat";
  if (typeof schedulePersistOpenPanelDraft === "function") schedulePersistOpenPanelDraft();
}

// openPipelinePanel — Hazırlanmış süreç başlat overlay’ini görünür yapar (aria-hidden=false).
// Kullanım: pipeline-ui.js (openStartPipelinePanel iş yok / iş seç adımları).
function openPipelinePanel() {
  const { panel } = pipelineEls();
  panel.classList.remove("hidden");
  panel.setAttribute("aria-hidden", "false");
}

// openStartPipelinePanel — Kilit açık ve aday depodaysa “süreç başlat” panelini açar.
// İş kalmadıysa bilgi + Kapat; varsa iş seç → İleri (goPipelineStartStep2) formunu kurar.
// Kullanım: pipeline-ui.js (restorePipelinePanelDraft, bindPipelineUi startBtn click).
function openStartPipelinePanel() {
  if (!pipelineUnlocked) return;
  const url = pipelineOpts.getProfileUrl();
  if (!url) {
    pipelineOpts.onToast("Profil URL’si yok. Süreç başlatılamaz.", "error");
    return;
  }
  if (!pipelineState || !pipelineState.in_depot) {
    pipelineOpts.onToast("İş akışları yüklenemedi.", "error");
    return;
  }

  const els = pipelineEls();
  closePipelinePanel();
  els.title.textContent = "İşe alım süreci başlat";
  els.startForm.classList.remove("hidden");

  const jobs = pipelineState.available_jobs || [];
  const activities = pipelineState.activities || [];
  els.startStep1.innerHTML = "";
  els.startStep2.classList.add("hidden");

  if (!jobs.length) {
    const hint = document.createElement("p");
    hint.className = "hint";
    hint.textContent = "Şirketteki tüm açık pozisyonlarda bu aday var.";
    const actions = document.createElement("div");
    actions.className = "panel-actions";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn-ghost";
    close.textContent = "Kapat";
    close.addEventListener("click", closePipelinePanel);
    actions.append(close);
    els.startStep1.append(hint, actions);
    openPipelinePanel();
    if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
    return;
  }

  const jobLabel = document.createElement("label");
  jobLabel.setAttribute("for", "pipelineStartJob");
  jobLabel.textContent = "İş";
  const jobSelect = document.createElement("select");
  jobSelect.id = "pipelineStartJob";
  fillSelect(jobSelect, jobs, "İş seç…");

  const actions1 = document.createElement("div");
  actions1.className = "panel-actions";
  const cancel1 = document.createElement("button");
  cancel1.type = "button";
  cancel1.className = "btn-ghost";
  cancel1.textContent = "İptal";
  cancel1.addEventListener("click", closePipelinePanel);
  const next = document.createElement("button");
  next.type = "button";
  next.textContent = "İleri";
  next.addEventListener("click", () => {
    if (!jobSelect.value) {
      jobSelect.focus();
      return;
    }
    goPipelineStartStep2();
    if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
  });
  actions1.append(cancel1, next);
  els.startStep1.append(jobLabel, jobSelect, actions1);
  openPipelinePanel();
  if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
}

// submitStartPipeline — Paneldeki iş + aktiviteyi startCandidatePipeline ile API’ye gönderir.
// Başarıda tabloyu yeniler, paneli kapatır, toast basar; AUTH_EXPIRED’te onAuthExpired.
// Kullanım: pipeline-ui.js (yalnızca bindPipelineUi → pipelineStartSubmit click).
async function submitStartPipeline() {
  if (!pipelineUnlocked) return;
  const els = pipelineEls();
  const jobSelect = document.getElementById("pipelineStartJob");
  const jobId = jobSelect && jobSelect.value;
  const activityId = els.startActivity && els.startActivity.value;
  if (!jobId || !activityId || els.startStep2.classList.contains("hidden")) return;
  try {
    pipelineOpts.onStatus("Süreç başlatılıyor...");
    pipelineState = await startCandidatePipeline(
      pipelineOpts.getProfileUrl(),
      Number(jobId),
      Number(activityId)
    );
    renderPipelineApps(pipelineState);
    closePipelinePanel();
    pipelineOpts.onStatus("");
    pipelineOpts.onToast("İşe alım süreci başlatıldı.", "success");
  } catch (err) {
    pipelineOpts.onStatus("");
    if (handleAuthExpired(err, pipelineOpts.onAuthExpired)) return;
    pipelineOpts.onToast((err && err.message) || "Süreç başlatılamadı.", "error");
  }
}

// renderPipelinePlaceholder — İş akışları kutusuna tablo yerine tek satırlık durum/boş metni basar.
// Kullanım: pipeline-ui.js (refreshReviewPipeline: taslak, yükleniyor, depoda yok, hata).
function renderPipelinePlaceholder(text) {
  const { appsBox } = pipelineEls();
  if (!appsBox) return;
  appsBox.innerHTML = "";
  const empty = document.createElement("div");
  empty.className = "app-empty";
  empty.textContent = text;
  appsBox.append(empty);
}

// refreshReviewPipeline — İnceleme açılınca süreç UI’sini yükler.
// Taslak veya depoda yoksa kilitler; sent+kayıtlıysa fetchCandidatePipeline ile tabloyu çeker.
// Kullanım: main.js (showReview / applyReviewSaveMode sonrası süreç yenileme).
async function refreshReviewPipeline(opts) {
  pipelineIsSent = !!(opts && opts.sent);
  closePipelinePanel();

  if (!pipelineIsSent) {
    pipelineState = { in_depot: false, applications: [], available_jobs: [], activities: [] };
    setPipelineLocked(
      true,
      "İşe alım süreci başlatmak için adayı önce kaydedin."
    );
    renderPipelinePlaceholder("Kayıt sonrası iş akışları burada listelenir.");
    return;
  }

  renderPipelinePlaceholder("İş akışları yükleniyor...");
  const url = pipelineOpts.getProfileUrl();
  if (!url) {
    pipelineState = { in_depot: false, applications: [], available_jobs: [], activities: [] };
    setPipelineLocked(true, "İşe alım süreci başlatmak için adayı önce kaydedin.");
    renderPipelinePlaceholder("Kayıt sonrası iş akışları burada listelenir.");
    return;
  }
  try {
    pipelineState = await fetchCandidatePipeline(url);
    if (!pipelineState.in_depot) {
      setPipelineLocked(
        true,
        "Bu aday şirket deposunda kayıtlı değil. Süreç için adayı kaydedin."
      );
      renderPipelinePlaceholder("Kayıt sonrası iş akışları burada listelenir.");
      return;
    }
    setPipelineLocked(false);
    renderPipelineApps(pipelineState);
  } catch (err) {
    if (handleAuthExpired(err, pipelineOpts.onAuthExpired)) return;
    pipelineState = null;
    setPipelineLocked(true, "İş akışları yüklenemedi. Biraz sonra tekrar deneyin.");
    renderPipelinePlaceholder("İş akışları yüklenemedi.");
  }
}

// goPipelineStartStep2 — Seçilen işe göre aktivite select’ini doldurur; adım 1’i gizleyip adım 2’yi açar.
// Kullanım: pipeline-ui.js (openStartPipelinePanel İleri, restorePipelinePanelDraft step===2).
function goPipelineStartStep2() {
  const els = pipelineEls();
  const jobSelect = document.getElementById("pipelineStartJob");
  if (!jobSelect || !jobSelect.value) return;
  const activities = (pipelineState && pipelineState.activities) || [];
  const label = jobSelect.options[jobSelect.selectedIndex]
    ? jobSelect.options[jobSelect.selectedIndex].textContent
    : "";
  if (els.startJobHint) els.startJobHint.textContent = "İş: " + label;
  fillSelect(els.startActivity, activities, "Aktivite seç…");
  els.startStep1.classList.add("hidden");
  els.startStep2.classList.remove("hidden");
}

// snapshotPipelinePanelDraft — Açık süreç başlat panelinin adım/iş/aktivite taslağını döner; kapalıysa null.
// Kullanım: pipeline-ui.js (registerPanelDraftCollector ile; doğrudan çağrı yok).
function snapshotPipelinePanelDraft() {
  const els = pipelineEls();
  if (!els.panel || els.panel.classList.contains("hidden")) return null;
  const jobSelect = document.getElementById("pipelineStartJob");
  const step2 = !!(els.startStep2 && !els.startStep2.classList.contains("hidden"));
  return {
    kind: "pipeline",
    step: step2 ? 2 : 1,
    jobId: jobSelect && jobSelect.value ? Number(jobSelect.value) : 0,
    activityId: els.startActivity && els.startActivity.value ? Number(els.startActivity.value) : 0
  };
}

// restorePipelinePanelDraft — Saklı kind:"pipeline" taslağını paneli açıp iş/adım/aktivite değerleriyle geri yükler.
// Kullanım: history.js (applyPopupPanelDraft pipeline dalı).
async function restorePipelinePanelDraft(draft) {
  if (!draft || draft.kind !== "pipeline") return false;
  if (!pipelineUnlocked || !pipelineState || !pipelineState.in_depot) return true;
  openStartPipelinePanel();
  const els = pipelineEls();
  const jobSelect = document.getElementById("pipelineStartJob");
  if (jobSelect && draft.jobId) jobSelect.value = String(draft.jobId);
  if (draft.step === 2 && jobSelect && jobSelect.value) {
    goPipelineStartStep2();
    if (els.startActivity && draft.activityId) {
      els.startActivity.value = String(draft.activityId);
    }
  }
  return true;
}

// bindPipelineUi — Toast/status/profil URL geri çağrılarını bağlar; başlat, kapat, Escape, form ve draft toplayıcıyı dinler.
// Kullanım: main.js (popup init).
function bindPipelineUi(opts) {
  pipelineOpts = Object.assign(pipelineOpts, opts || {});
  const els = pipelineEls();
  if (!els.startBtn || !els.panel) return;

  els.startBtn.addEventListener("click", openStartPipelinePanel);
  els.closeBtn.addEventListener("click", closePipelinePanel);
  if (typeof ignoreOverlayBackdropClick === "function") ignoreOverlayBackdropClick(els.panel);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && els.panel && !els.panel.classList.contains("hidden")) {
      closePipelinePanel();
    }
  });

  document.getElementById("pipelineStartBack").addEventListener("click", () => {
    els.startStep2.classList.add("hidden");
    els.startStep1.classList.remove("hidden");
    if (typeof persistOpenPanelDraft === "function") void persistOpenPanelDraft();
  });
  document.getElementById("pipelineStartSubmit").addEventListener("click", submitStartPipeline);
  if (typeof registerPanelDraftCollector === "function") {
    registerPanelDraftCollector(snapshotPipelinePanelDraft);
  }
}

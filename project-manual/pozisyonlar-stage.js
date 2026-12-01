// Pozisyonlar sahnesi: liste, arama, ekleme ve silme.
// Kart açılınca pozisyon sayfası silik kalır; ortada Sahneyi sıfırla durur.
// Kullanım: pozisyonlar-stage.html; giris.js tt-pozisyonlar-report.

let nextJobId = 13;
let toastTimer = null;
let statusTimer = null;
let deleteAuthPlay = false;
let jobViewSeq = 0;
const JOB_PREVIEWS = {
  "11": {
    title: "Yazılım Geliştirici",
    reqCount: 5,
    apps: [
      { name: "Demo-Aday", handle: "demo-aday", activity: "Mülakat" },
      { name: "Demo-Basvuru", handle: "demo-basvuru", activity: "Ön eleme" }
    ]
  },
  "12": {
    title: "Ürün Yöneticisi",
    reqCount: 0,
    apps: []
  }
};
const SESSION_CAPSULE = "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";

// Kısa bildirim. Orijinal showToast ile aynı sınıflar; 2 sn sonra silinir.
// Kullanım: submitJobAdd (boş ad, aynı ad, başarı).
function showToast(message, tone) {
  const dock = document.getElementById("toastDock");
  dock.innerHTML = "";
  if (toastTimer) clearTimeout(toastTimer);
  const bubble = document.createElement("div");
  bubble.className = "toast-bubble " + (tone || "success");
  bubble.textContent = message;
  dock.appendChild(bubble);
  requestAnimationFrame(() => bubble.classList.add("show"));
  toastTimer = setTimeout(() => {
    bubble.classList.add("hide");
    setTimeout(() => bubble.remove(), 280);
  }, 2000);
}

// Formu boş oluşturma haline döndürür.
// Kullanım: openJobAddPanel.
function resetJobAddForm() {
  document.getElementById("jobReqJobTitle").value = "";
  document.getElementById("jobReqSkillInput").value = "";
  document.getElementById("jobReqLocation").value = "";
  document.getElementById("jobReqSkills").innerHTML = "";
  document.getElementById("jobReqEducation").innerHTML = "";
  document.getElementById("jobReqWork").innerHTML = "";
  document.getElementById("jobReqLanguages").innerHTML = "";
  document.querySelector('input[name="jobReqSkillsMode"][value="and"]').checked = true;
}

// Pozisyon ekle panelini boş formla açar.
// Kullanım: #jobsAddBtn.
function openJobAddPanel() {
  resetJobAddForm();
  const panel = document.getElementById("jobReqPanel");
  panel.classList.remove("hidden");
  panel.setAttribute("aria-hidden", "false");
  document.getElementById("jobReqJobTitle").focus();
}

// Paneli kapatır.
// Kullanım: #jobReqClose, #jobReqCancel, submitJobAdd başarı.
function closeJobAddPanel() {
  const panel = document.getElementById("jobReqPanel");
  panel.classList.add("hidden");
  panel.setAttribute("aria-hidden", "true");
}

// Yetenek rozeti ekler; aynı ad yok sayılır.
// Kullanım: #jobReqAddSkill, yetenek alanında Enter, submitJobAdd.
function addSkillBadge(name) {
  const clean = (name || "").trim();
  if (!clean) return;
  const box = document.getElementById("jobReqSkills");
  const exists = [...box.querySelectorAll(".rv-badge")].some((badge) =>
    (badge.dataset.name || "").toLowerCase() === clean.toLowerCase()
  );
  if (exists) return;
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "rv-badge-x";
  remove.title = "Kaldır";
  remove.textContent = "×";
  const badge = document.createElement("span");
  badge.className = "rv-badge";
  badge.dataset.name = clean;
  badge.append(clean + " ", remove);
  remove.addEventListener("click", () => badge.remove());
  box.appendChild(badge);
}

// Etiket + alan çifti.
// Kullanım: addEduCard, addWorkCard, addLangCard.
function fieldGroup(label, input) {
  const wrap = document.createElement("label");
  wrap.className = "rv-field";
  const text = document.createElement("span");
  text.textContent = label;
  wrap.append(text, input);
  return wrap;
}

// Eğitim kartı ekler.
// Kullanım: #jobReqAddEdu.
function addEduCard() {
  const card = document.createElement("div");
  card.className = "rv-card";
  const del = document.createElement("button");
  del.type = "button";
  del.className = "rv-del";
  del.title = "Sil";
  del.textContent = "×";
  del.addEventListener("click", () => card.remove());
  const inst = document.createElement("input");
  inst.type = "text";
  inst.className = "job-req-edu-inst";
  inst.placeholder = "Okul";
  const area = document.createElement("input");
  area.type = "text";
  area.className = "job-req-edu-area";
  area.placeholder = "Bölüm";
  const kind = document.createElement("input");
  kind.type = "text";
  kind.className = "job-req-edu-type";
  kind.placeholder = "Eğitim düzeyi";
  const cols = document.createElement("div");
  cols.className = "rv-2col";
  cols.append(fieldGroup("Bölüm", area), fieldGroup("Eğitim düzeyi", kind));
  card.append(del, fieldGroup("Okul", inst), cols);
  document.getElementById("jobReqEducation").appendChild(card);
}

// İş yeri kartı ekler.
// Kullanım: #jobReqAddWork.
function addWorkCard() {
  const card = document.createElement("div");
  card.className = "rv-card";
  const del = document.createElement("button");
  del.type = "button";
  del.className = "rv-del";
  del.title = "Sil";
  del.textContent = "×";
  del.addEventListener("click", () => card.remove());
  const company = document.createElement("input");
  company.type = "text";
  company.className = "job-req-work-company";
  company.placeholder = "Şirket";
  const position = document.createElement("input");
  position.type = "text";
  position.className = "job-req-work-position";
  position.placeholder = "Ünvan";
  const cols = document.createElement("div");
  cols.className = "rv-2col";
  cols.append(fieldGroup("Şirket", company), fieldGroup("Ünvan", position));
  card.append(del, cols);
  document.getElementById("jobReqWork").appendChild(card);
}

// Dil kartı ekler.
// Kullanım: #jobReqAddLang.
function addLangCard() {
  const card = document.createElement("div");
  card.className = "rv-card";
  const del = document.createElement("button");
  del.type = "button";
  del.className = "rv-del";
  del.title = "Sil";
  del.textContent = "×";
  del.addEventListener("click", () => card.remove());
  const name = document.createElement("input");
  name.type = "text";
  name.className = "job-req-lang-name";
  name.placeholder = "Dil";
  const level = document.createElement("input");
  level.type = "text";
  level.className = "job-req-lang-level";
  level.placeholder = "Seviye";
  const cols = document.createElement("div");
  cols.className = "rv-2col";
  cols.append(fieldGroup("Dil", name), fieldGroup("Seviye", level));
  card.append(del, cols);
  document.getElementById("jobReqLanguages").appendChild(card);
}

// Dolu gereklilik var mı. Rozet için.
// Kullanım: submitJobAdd.
function formHasRequirements() {
  if (document.getElementById("jobReqSkills").children.length) return true;
  if ((document.getElementById("jobReqLocation").value || "").trim()) return true;
  const filled = (selector) => [...document.querySelectorAll(selector)].some((input) => input.value.trim());
  return filled(".job-req-edu-inst, .job-req-edu-area, .job-req-edu-type, .job-req-work-company, .job-req-work-position, .job-req-lang-name, .job-req-lang-level");
}

// Silme onayı. true → Sil, false → Vazgeç.
// Kullanım: bindJobDelete.
function askDeleteJob(title) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "job-del-ask";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9999;padding:12px;";
    const box = document.createElement("div");
    box.style.cssText = "background:#fff;color:#222;border-radius:8px;padding:16px;max-width:280px;font-size:13px;line-height:1.45;box-shadow:0 6px 24px rgba(0,0,0,.3);";
    const heading = document.createElement("div");
    heading.style.cssText = "font-weight:bold;margin-bottom:6px;";
    heading.textContent = "Pozisyon silinsin mi?";
    const info = document.createElement("div");
    info.style.cssText = "margin:6px 0;color:#555;word-break:break-word;";
    info.textContent = title || "İsimsiz pozisyon";
    const warn = document.createElement("div");
    warn.style.cssText = "margin:8px 0;color:#555;";
    warn.textContent = "Yalnızca sizin eklediğiniz ve başvurusu olmayan pozisyonlar silinir. Şirketin pozisyon listesinden kalkar.";
    const btns = document.createElement("div");
    btns.style.cssText = "display:flex;gap:8px;margin-top:12px;";
    const no = document.createElement("button");
    no.type = "button";
    no.textContent = "Vazgeç";
    no.style.cssText = "flex:1;padding:8px;background:#eee;color:#333;border:none;border-radius:6px;cursor:pointer;";
    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Sil";
    yes.style.cssText = "flex:1;padding:8px;background:#b00020;color:#fff;border:none;border-radius:6px;cursor:pointer;";
    const finish = (value) => { overlay.remove(); resolve(value); };
    no.addEventListener("click", () => finish(false));
    yes.addEventListener("click", () => finish(true));
    btns.append(no, yes);
    box.append(heading, info, warn, btns);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  });
}

// Silinebilir çöp düğmesini onaya bağlar. Kilitli düğmeye dokunmaz.
// Kullanım: sayfa açılışı; appendJobRow.
function bindJobDelete(row) {
  const button = row.querySelector(".hist-del");
  if (!button || button.classList.contains("is-disabled")) return;
  button.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    const title = (row.querySelector(".hist-name") || {}).textContent || "";
    const confirmed = await askDeleteJob(title.trim());
    if (!confirmed) return;
    if (deleteAuthPlay) {
      deleteAuthPlay = false;
      showLoginLock();
      return;
    }
    row.remove();
    showToast("Pozisyon silindi.", "info");
  });
}

const jobOpenBound = new WeakSet();

// Kart tıklanınca pozisyon sayfasını açar. Sil düğmesi bu dinleyiciye düşmez.
// Kullanım: sayfa açılışı; appendJobRow; resetPozisyonStage.
function bindJobOpen(row) {
  const btn = row.querySelector(".hist-item");
  if (!btn || jobOpenBound.has(btn)) return;
  jobOpenBound.add(btn);
  btn.addEventListener("click", () => openJobPreview(row));
}

// Pozisyon sayfası önizlemesi. Bilinen kartlar hazır kayıt; yeni kart satırdan okunur.
// Kullanım: openJobPreview.
function jobPreviewOf(row) {
  const known = JOB_PREVIEWS[row.dataset.jobId];
  if (known) return known;
  const title = (row.querySelector(".hist-name") || {}).textContent || "Pozisyon";
  const hasReq = [...row.querySelectorAll(".hist-badge")].some((badge) => badge.textContent === "Gereklilik");
  return { title: title.trim(), reqCount: hasReq ? 1 : 0, apps: [] };
}

// Atanmış aday kartı. Popup paintJobDetail satırı.
// Kullanım: paintJobPreview.
function jobAppCard(app) {
  const row = document.createElement("div");
  row.className = "hist-row";
  const card = document.createElement("button");
  card.type = "button";
  card.className = "hist-item jobs-app-card";
  const body = document.createElement("div");
  body.className = "hist-body";
  const main = document.createElement("div");
  main.className = "hist-main";
  const nameEl = document.createElement("div");
  nameEl.className = "hist-name";
  nameEl.textContent = app.name;
  const handleEl = document.createElement("div");
  handleEl.className = "hist-id";
  handleEl.textContent = "/" + app.handle;
  main.append(nameEl, handleEl);
  const badges = document.createElement("div");
  badges.className = "hist-badges";
  const badge = document.createElement("span");
  badge.className = "hist-badge sent";
  badge.textContent = app.activity;
  badges.append(badge);
  body.append(main, badges);
  card.append(body);
  row.append(card);
  return row;
}

// Detayı popup yerleşimiyle basar. Kullanım: openJobPreview.
function paintJobPreview(preview) {
  document.getElementById("jobDetailTitle").textContent = preview.title || "Pozisyon";
  document.getElementById("jobReqBox").classList.remove("hidden");
  document.getElementById("jobReqSummary").textContent = preview.reqCount
    ? preview.reqCount + " gereklilik"
    : "Gereklilik yok";
  const list = document.getElementById("jobDetailList");
  list.innerHTML = "";
  const apps = preview.apps || [];
  if (!apps.length) {
    const empty = document.createElement("div");
    empty.className = "hist-empty";
    empty.textContent = "Bu pozisyona henüz aday atanmadı.";
    list.appendChild(empty);
  } else {
    apps.forEach((app) => list.appendChild(jobAppCard(app)));
  }
  const assign = document.getElementById("jobAssignBox");
  const open = document.getElementById("jobAssignOpenBtn");
  const hint = document.getElementById("jobAssignHint");
  assign.classList.remove("hidden");
  open.classList.remove("hidden");
  hint.textContent = "";
  hint.classList.add("hidden");
}

// Sayfayı silik bırakır. Tıklanmaz; ortada Sahneyi sıfırla durur.
// Kullanım: openJobPreview.
function showJobLock() {
  document.getElementById("popupChrome").classList.add("handover-form");
  document.getElementById("jobFlowLock").classList.remove("hidden");
}

// Pozisyon sayfası kilidini kaldırır. Kullanım: closeJobPreview; showLoginLock.
function hideJobLock() {
  document.getElementById("popupChrome").classList.remove("handover-form");
  document.getElementById("jobFlowLock").classList.add("hidden");
}

// Listeye döner. Kullanım: resetPozisyonStage; hideLoginLock.
function closeJobPreview() {
  hideJobLock();
  document.getElementById("jobDetailView").classList.add("hidden");
  if (document.getElementById("loginView").classList.contains("hidden")) {
    document.getElementById("jobsView").classList.remove("hidden");
    document.body.dataset.page = "jobs";
  }
}

// Kartın pozisyon sayfasını açar ve kilitler. Popup showJobDetail yerleşimi.
// Kullanım: bindJobOpen.
async function openJobPreview(row) {
  const token = jobViewSeq;
  closeJobAddPanel();
  const preview = jobPreviewOf(row);
  document.getElementById("jobsView").classList.add("hidden");
  document.getElementById("jobDetailView").classList.remove("hidden");
  document.body.dataset.page = "job-detail";
  showJobLock();
  const list = document.getElementById("jobDetailList");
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
  document.getElementById("jobDetailTitle").textContent = preview.title;
  setStatus("Pozisyon yükleniyor...");
  await wait(500);
  if (token !== jobViewSeq) return;
  paintJobPreview(preview);
  setStatus("");
}

// Listeye başvurusuz, silinebilir pozisyon kartı ekler.
// Kullanım: submitJobAdd.
function appendJobRow(title, hasReq) {
  const sample = document.querySelector("#jobsList .hist-row");
  const row = sample.cloneNode(true);
  row.dataset.jobId = String(nextJobId);
  row.querySelector(".hist-name").textContent = title;
  row.querySelector(".hist-name").title = title;
  row.querySelector(".hist-meta").textContent = "ID " + nextJobId;
  const badges = row.querySelector(".hist-badges");
  badges.innerHTML = "";
  const badge = document.createElement("span");
  badge.className = "hist-badge draft";
  badge.textContent = "Başvuru yok";
  badges.appendChild(badge);
  if (hasReq) {
    const req = document.createElement("span");
    req.className = "hist-badge sent";
    req.textContent = "Gereklilik";
    badges.appendChild(req);
  }
  const del = row.querySelector(".hist-del");
  del.classList.remove("is-disabled");
  del.disabled = false;
  del.removeAttribute("aria-disabled");
  del.tabIndex = 0;
  del.setAttribute("aria-label", "Pozisyonu sil");
  const wrap = row.querySelector(".hist-del-wrap");
  wrap.removeAttribute("data-tip");
  document.getElementById("jobsList").appendChild(row);
  bindJobDelete(row);
  bindJobOpen(row);
  nextJobId += 1;
}

document.querySelectorAll("#jobsList .hist-row").forEach((row) => {
  bindJobDelete(row);
  bindJobOpen(row);
});

// Ad boşsa orijinal hata bildirimi. Doluysa listeye ekler ve paneli kapatır.
// Kullanım: #jobReqSubmit; playPozisyon jobsAdd / jobsAddEmpty.
function submitJobAdd() {
  addSkillBadge(document.getElementById("jobReqSkillInput").value);
  document.getElementById("jobReqSkillInput").value = "";
  const title = document.getElementById("jobReqJobTitle").value.trim();
  if (!title) {
    showToast("Pozisyon adı boş olamaz.", "error");
    document.getElementById("jobReqJobTitle").focus();
    return;
  }
  const names = [...document.querySelectorAll("#jobsList .hist-name")].map((el) => el.textContent.trim().toLowerCase());
  if (names.includes(title.toLowerCase())) {
    showToast("Bu pozisyon zaten var: " + title, "error");
    return;
  }
  appendJobRow(title, formHasRequirements());
  closeJobAddPanel();
  showToast("Pozisyon eklendi.", "success");
}

document.getElementById("jobsAddBtn").addEventListener("click", openJobAddPanel);
document.getElementById("jobReqClose").addEventListener("click", closeJobAddPanel);
document.getElementById("jobReqCancel").addEventListener("click", closeJobAddPanel);
document.getElementById("jobReqSubmit").addEventListener("click", submitJobAdd);
document.getElementById("jobReqAddSkill").addEventListener("click", () => {
  addSkillBadge(document.getElementById("jobReqSkillInput").value);
  document.getElementById("jobReqSkillInput").value = "";
});
document.getElementById("jobReqSkillInput").addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  addSkillBadge(event.target.value);
  event.target.value = "";
});
document.getElementById("jobReqAddEdu").addEventListener("click", addEduCard);
document.getElementById("jobReqAddWork").addEventListener("click", addWorkCard);
document.getElementById("jobReqAddLang").addEventListener("click", addLangCard);

const jobsListEl = document.getElementById("jobsList");
const initialJobsHtml = jobsListEl.innerHTML;

// Durum kapsülü. Hata ve bilgi 2 sn sonra silinir; meşgul kalır.
// Kullanım: playPozisyon; showLoginLock.
function setStatus(message, tone) {
  const el = document.getElementById("status");
  el.className = "";
  el.textContent = message || "";
  if (statusTimer) {
    clearTimeout(statusTimer);
    statusTimer = null;
  }
  if (!message) return;
  const kind = tone === "error" ? "is-error" : tone === "busy" ? "is-busy" : "is-info";
  el.classList.add(kind);
  if (kind === "is-busy") return;
  statusTimer = setTimeout(() => {
    if (el.textContent !== message) return;
    el.textContent = "";
    el.className = "";
  }, 2000);
}

// Oturum düşünce Giriş’i açar. Ekran silik kalır; ortada Sahneyi sıfırla durur.
// Kapsül kırmızı oturum cümlesidir.
// Kullanım: playPozisyon jobsAuth / jobsAddAuth / jobsDeleteAuth.
function showLoginLock() {
  jobViewSeq += 1;
  closeJobAddPanel();
  hideJobLock();
  document.getElementById("jobDetailView").classList.add("hidden");
  document.querySelectorAll(".job-del-ask").forEach((el) => el.remove());
  document.getElementById("jobsView").classList.add("hidden");
  document.getElementById("loginView").classList.remove("hidden");
  document.getElementById("appTabs").classList.add("hidden");
  document.getElementById("popupChrome").classList.add("dimmed");
  document.getElementById("loginBlocker").classList.remove("hidden");
  setStatus(SESSION_CAPSULE, "error");
}

// Giriş kilidini kapatır.
// Kullanım: resetPozisyonStage.
function hideLoginLock() {
  closeJobPreview();
  document.getElementById("popupChrome").classList.remove("dimmed");
  document.getElementById("loginBlocker").classList.add("hidden");
  document.getElementById("loginView").classList.add("hidden");
  document.getElementById("jobsView").classList.remove("hidden");
  document.getElementById("appTabs").classList.remove("hidden");
}

// Listeyi ilk iki karta döndürür; panelleri kapatır.
// Kullanım: playPozisyon başı; Sahneyi sıfırla.
function resetPozisyonStage() {
  jobViewSeq += 1;
  hideLoginLock();
  closeJobAddPanel();
  document.querySelectorAll(".job-del-ask").forEach((el) => el.remove());
  document.getElementById("toastDock").innerHTML = "";
  setStatus("");
  document.getElementById("jobsSearch").value = "";
  jobsListEl.innerHTML = initialJobsHtml;
  nextJobId = 13;
  document.querySelectorAll("#jobsList .hist-row").forEach((row) => {
    bindJobDelete(row);
    bindJobOpen(row);
  });
}

// Üst sayfadaki Oynat hedefini sahnede gösterir.
// Kullanım: message tt-pozisyonlar-report play.
async function playPozisyon(topic) {
  resetPozisyonStage();
  if (topic === "jobsLoad" || topic === "jobsEmpty" || topic === "jobsFail" || topic === "jobsAuth") {
    await pace(document.getElementById("jobsRefreshBtn"));
  }
  if (topic === "jobsLoad") {
    setStatus("Pozisyonlar yükleniyor...", "busy");
    await wait(700);
    setStatus("");
    return;
  }
  if (topic === "jobsEmpty") {
    jobsListEl.innerHTML = "<div class=\"hist-empty\">Bu şirkette açık pozisyon yok. Aşağıdan ekleyin.</div>";
    return;
  }
  if (topic === "jobsFail") {
    jobsListEl.innerHTML = "<div class=\"hist-empty\">Pozisyonlar yüklenemedi. Yenile’yi deneyin.</div>";
    setStatus("Pozisyonlar yüklenemedi. Yenile’yi deneyin.", "error");
    return;
  }
  if (topic === "jobsAuth") {
    showLoginLock();
    return;
  }
  if (topic === "jobsSearch") {
    const search = document.getElementById("jobsSearch");
    await typeInto(search, "Yazılım");
    await wait(1400);
    await typeInto(search, "zzz");
    return;
  }
  if (topic === "jobsAddEmpty") {
    await pace(document.getElementById("jobsAddBtn"));
    openJobAddPanel();
    await pace(document.getElementById("jobReqJobTitle"));
    await pace(document.getElementById("jobReqSubmit"));
    submitJobAdd();
    return;
  }
  if (topic === "jobsAdd" || topic === "jobsAddAuth") {
    await pace(document.getElementById("jobsAddBtn"));
    openJobAddPanel();
    await typeInto(document.getElementById("jobReqJobTitle"), "İK Stajyeri");
    await pace(document.getElementById("jobReqSubmit"));
    if (topic === "jobsAddAuth") {
      showLoginLock();
      return;
    }
    submitJobAdd();
    return;
  }
  if (topic === "jobsDelete" || topic === "jobsDeleteAuth") {
    const del = document.getElementById("jobDelOk");
    await pace(del);
    if (del) del.click();
    await wait(400);
    const button = [...document.querySelectorAll(".job-del-ask button")].find((el) => el.textContent === "Sil");
    await pace(button);
    if (topic === "jobsDeleteAuth") deleteAuthPlay = true;
    if (button) button.click();
    return;
  }
}

document.getElementById("jobsSearch").addEventListener("input", () => {
  const query = document.getElementById("jobsSearch").value.trim().toLowerCase();
  const rows = [...document.querySelectorAll("#jobsList .hist-row")];
  let shown = 0;
  rows.forEach((row) => {
    const name = (row.querySelector(".hist-name") || {}).textContent || "";
    const match = !query || name.toLowerCase().includes(query);
    row.hidden = !match;
    if (match) shown += 1;
  });
  let empty = document.getElementById("jobsSearchEmpty");
  if (!rows.length) return;
  if (query && !shown) {
    if (!empty) {
      empty = document.createElement("div");
      empty.id = "jobsSearchEmpty";
      empty.className = "hist-empty";
      empty.textContent = "Aramayla eşleşen pozisyon yok.";
      jobsListEl.appendChild(empty);
    }
    setStatus(rows.length + " kayıttan 0 gösteriliyor.", "info");
  } else {
    if (empty) empty.remove();
    setStatus(query ? rows.length + " kayıttan " + shown + " gösteriliyor." : "", "info");
  }
});

document.getElementById("loginResetBtn").addEventListener("click", resetPozisyonStage);
document.getElementById("jobFlowResetBtn").addEventListener("click", resetPozisyonStage);

window.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.source !== "tt-pozisyonlar-report") return;
  if (data.type === "play") void playPozisyon(data.topic);
  if (data.type === "reset") resetPozisyonStage();
  if (data.type === "ring") ring(document.getElementById(data.id));
});

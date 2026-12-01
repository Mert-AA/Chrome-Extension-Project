// Pozisyon sayfası sahnesi. Gereklilikli ve gerekliliksiz görünüm; incele / düzenle / aday ata / süreç panelleri.
// Atama listesindeki İncele salt okunur aday formunu açar.
// Kullanım: giris.html pozisyonSayfasi; tt-pozisyon-sayfasi-report kind.

const CANDIDATES = [
  {
    name: "Demo-Taslak", handle: "demo-taslak", age: "1 hafta", tone: "aging",
    profile: {
      skills: ["JavaScript"],
      education: [{ institution: "Örnek Üniversite", area: "İşletme", studyType: "Lisans" }],
      work: [{ company: "Örnek Ltd.", position: "İK Uzmanı" }],
      location: "İstanbul",
      languages: [{ language: "İngilizce", fluency: "İleri" }]
    }
  },
  {
    name: "Demo-Hafta", handle: "demo-hafta", age: "2 gün", tone: "fresh",
    profile: {
      skills: ["Python"],
      education: [{ institution: "Ankara Üniversitesi", area: "Hukuk", studyType: "Lisans" }],
      work: [{ company: "Demo Holding", position: "Stajyer" }],
      location: "Ankara",
      languages: [{ language: "Türkçe", fluency: "Ana dil" }]
    }
  },
  {
    name: "Demo-Ay", handle: "demo-ay", age: "6 gün", tone: "aging",
    profile: {
      skills: ["JavaScript", "Excel"],
      education: [{ institution: "Ankara Üniversitesi", area: "Tıp", studyType: "Lisans" }],
      work: [{ company: "Başka A.Ş.", position: "Analist" }],
      location: "İstanbul",
      languages: [{ language: "İngilizce", fluency: "Orta" }]
    }
  },
  {
    name: "Demo-Eski", handle: "demo-eski", age: "Bugün", tone: "fresh",
    profile: {
      skills: ["JavaScript"],
      education: [{ institution: "Örnek Üniversite", area: "İşletme", studyType: "Lisans" }],
      work: [{ company: "Demo Holding", position: "Stajyer" }],
      location: "İstanbul",
      languages: [{ language: "İngilizce", fluency: "Başlangıç" }]
    }
  },
  {
    name: "Demo-Kayit", handle: "demo-kayit", age: "7 gün", tone: "stale",
    profile: {
      skills: ["JavaScript"],
      education: [{ institution: "Örnek Üniversite", area: "İşletme", studyType: "Lisans" }],
      work: [{ company: "Örnek Ltd.", position: "İK Uzmanı" }],
      location: "İstanbul",
      languages: [{ language: "Almanca", fluency: "Orta" }]
    }
  }
];
const ACTIVITIES = ["Ön eleme", "Mülakat", "Teklif"];
const JOB_ACTIVITIES = [
  { id: 21, name: "Başvuru alındı" },
  { id: 22, name: "Ön eleme" },
  { id: 23, name: "Mülakat" },
  { id: 24, name: "Teklif" },
  { id: 25, name: "Mail gönderildi" }
];
const initialAppsHtml = document.getElementById("jobDetailList").innerHTML;
const assignedHandles = new Set();
let hasReq = true;
let requirements = reqWith();
let applications = [];
let openAppId = 0;

// Boş gereklilik. Kullanım: applyJobKind; reqTemplate.
function emptyReq() {
  return { skills_mode: "and", skills: [], education: [], work: [], location: "", languages: [] };
}

// Gereklilikli sahnenin başlangıç kaydı. Kullanım: applyJobKind.
function reqWith() {
  return {
    skills_mode: "and",
    skills: ["JavaScript"],
    education: [{ institution: "Örnek Üniversite", area: "İşletme", studyType: "Lisans" }],
    work: [
      { company: "Örnek Ltd.", position: "İK Uzmanı" },
      { company: "Örnek A.Ş.", position: "Yazılım Geliştirici" }
    ],
    location: "İstanbul",
    languages: []
  };
}

// Atanacak aday kalmadıysa düğmeyi gizler ve ipucunu yazar.
// Kullanım: submitAssign; applyJobKind.
function paintAssignBox() {
  const open = document.getElementById("jobAssignOpenBtn");
  const hint = document.getElementById("jobAssignHint");
  const left = CANDIDATES.some((person) => !assignedHandles.has(person.handle));
  open.classList.toggle("hidden", !left);
  if (left) {
    hint.textContent = "";
    hint.classList.add("hidden");
    return;
  }
  hint.textContent = "Bu şirkette atanacak aday kalmadı.";
  hint.classList.remove("hidden");
}

// Metni eşleştirme için katlar. Kullanım: reqContains; skillEqual.
function foldText(value) {
  return String(value || "").trim().toLocaleLowerCase("tr").replace(/\s+/g, " ");
}

// İğne boşsa geçer; değilse samanlıkta aranır. Kullanım: candidateMatches.
function reqContains(hay, needle) {
  const need = foldText(needle);
  if (!need) return true;
  return foldText(hay).indexOf(need) !== -1;
}

// Yetenek adları birebir eşleşir. Kullanım: skillsMatch.
function skillEqual(left, right) {
  const a = foldText(left);
  const b = foldText(right);
  return !!a && a === b;
}

// AND hepsini, OR en az birini ister. Boş liste geçer. Kullanım: candidateMatches.
function skillsMatch(need, mode, have) {
  if (!need.length) return true;
  const hits = need.map((name) => (have || []).some((item) => skillEqual(name, item)));
  return mode === "or" ? hits.some(Boolean) : hits.every(Boolean);
}

// İstenen değerlerden biri, aday değerlerinden birinin içindeyse geçer.
// Kullanım: candidateMatches.
function poolMatch(needles, haystacks) {
  if (!needles.length) return true;
  return needles.some((need) => haystacks.some((hay) => reqContains(hay, need)));
}

// Aday profili kayıtlı gerekliliğe uyuyor mu. Boş gereklilik herkese uyar.
// Kullanım: paintAssignList.
function candidateMatches(person, req) {
  const data = req || emptyReq();
  const groups = reqGroups(data);
  if (!groups.count) return true;
  const profile = person.profile || {};
  if (!skillsMatch(data.skills || [], groups.skills_mode, profile.skills || [])) return false;
  const inst = (data.education || []).map((row) => row.institution).filter(Boolean);
  const areas = (data.education || []).map((row) => row.area).filter(Boolean);
  const types = (data.education || []).map((row) => row.studyType).filter(Boolean);
  const candEdu = profile.education || [];
  if (!poolMatch(inst, candEdu.map((row) => row.institution || ""))) return false;
  if (!poolMatch(areas, candEdu.map((row) => row.area || ""))) return false;
  if (!poolMatch(types, candEdu.map((row) => row.studyType || ""))) return false;
  const companies = (data.work || []).map((row) => row.company).filter(Boolean);
  const positions = (data.work || []).map((row) => row.position).filter(Boolean);
  const candWork = profile.work || [];
  if (!poolMatch(companies, candWork.map((row) => row.company || ""))) return false;
  if (!poolMatch(positions, candWork.map((row) => row.position || ""))) return false;
  if (data.location && !reqContains(profile.location || "", data.location)) return false;
  const langs = profile.languages || [];
  const langOk = (data.languages || []).every((card) => langs.some((have) => {
    const langPass = card.language ? reqContains(have.language || "", card.language) : true;
    const levelPass = card.fluency ? reqContains(have.fluency || "", card.fluency) : true;
    return langPass && levelPass;
  }));
  return langOk;
}

// Gereklilik satırlarını ve sayısını çıkarır. Kullanım: paintSummary; paintReqView; saveReq.
function reqGroups(req) {
  const data = req || emptyReq();
  const skills = (data.skills || []).filter(Boolean);
  const education = (data.education || []).map((row) => [row.institution, row.area, row.studyType].filter(Boolean).join(" · ")).filter(Boolean);
  const work = (data.work || []).map((row) => [row.company, row.position].filter(Boolean).join(" · ")).filter(Boolean);
  const location = data.location ? [data.location] : [];
  const languages = (data.languages || []).map((row) => [row.language, row.fluency].filter(Boolean).join(" · ")).filter(Boolean);
  return {
    skills: skills,
    education: education,
    work: work,
    location: location,
    languages: languages,
    skills_mode: data.skills_mode === "or" ? "or" : "and",
    count: skills.length + education.length + work.length + location.length + languages.length
  };
}

// Gereklilik özetini kayıt sayısına göre yazar. Kullanım: applyJobKind; saveReq.
function paintSummary() {
  const count = reqGroups(requirements).count;
  hasReq = count > 0;
  document.getElementById("jobReqSummary").textContent = hasReq ? count + " gereklilik" : "Gereklilik yok";
}

// Salt okunur gereklilik gövdesini kayıttan doldurur. Kullanım: openReqView.
function paintReqView() {
  const body = document.getElementById("jobReqViewBody");
  body.innerHTML = "";
  const groups = reqGroups(requirements);
  if (!groups.count) {
    const empty = document.createElement("div");
    empty.className = "job-req-view-empty";
    empty.textContent = "Gereklilik yok. Atamada tüm atanmamış adaylar görünür.";
    body.appendChild(empty);
    return;
  }
  const rows = document.createElement("div");
  rows.className = "job-req-rows";
  [
    [groups.skills_mode === "or" ? "Yetenek · biri" : "Yetenek", groups.skills],
    ["Eğitim", groups.education],
    ["İş yeri", groups.work],
    ["Konum", groups.location],
    ["Dil", groups.languages]
  ].forEach((pair) => {
    if (!pair[1].length) return;
    const row = document.createElement("div");
    row.className = "job-req-row";
    const label = document.createElement("div");
    label.className = "job-req-row-label";
    label.textContent = pair[0];
    const chips = document.createElement("div");
    chips.className = "job-req-chips";
    pair[1].forEach((text) => {
      const chip = document.createElement("span");
      chip.className = "job-req-chip";
      chip.textContent = text;
      chips.appendChild(chip);
    });
    row.append(label, chips);
    rows.appendChild(row);
  });
  body.appendChild(rows);
}

// Etiket + input sarmalayıcısı. Kullanım: addEduCard; addWorkCard; addLangCard.
function fieldWrap(label, input) {
  const wrap = document.createElement("label");
  wrap.append(document.createTextNode(label), input);
  return wrap;
}

// Yetenek rozeti ekler. Kullanım: fillReqForm; #jobReqAddSkill.
function addSkillBadge(name) {
  const clean = (name || "").trim();
  const box = document.getElementById("jobReqSkills");
  if (!clean || !box) return;
  const exists = [...box.querySelectorAll(".rv-badge")].some((badge) => (badge.dataset.name || "").toLowerCase() === clean.toLowerCase());
  if (exists) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "rv-badge-x";
  btn.title = "Kaldır";
  btn.textContent = "×";
  const badge = document.createElement("span");
  badge.className = "rv-badge";
  badge.dataset.name = clean;
  badge.append(document.createTextNode(clean + " "), btn);
  box.appendChild(badge);
}

// Eğitim kartı ekler. Kullanım: fillReqForm; #jobReqAddEdu.
function addEduCard(edu) {
  edu = edu || {};
  const card = document.createElement("div");
  card.className = "rv-card";
  const del = document.createElement("button");
  del.type = "button";
  del.className = "rv-del";
  del.title = "Sil";
  del.textContent = "×";
  const inst = document.createElement("input");
  inst.type = "text";
  inst.className = "job-req-edu-inst";
  inst.value = edu.institution || "";
  inst.placeholder = "Okul";
  const area = document.createElement("input");
  area.type = "text";
  area.className = "job-req-edu-area";
  area.value = edu.area || "";
  area.placeholder = "Bölüm";
  const type = document.createElement("input");
  type.type = "text";
  type.className = "job-req-edu-type";
  type.value = edu.studyType || "";
  type.placeholder = "Eğitim düzeyi";
  const cols = document.createElement("div");
  cols.className = "rv-2col";
  cols.append(fieldWrap("Bölüm", area), fieldWrap("Eğitim düzeyi", type));
  card.append(del, fieldWrap("Okul", inst), cols);
  document.getElementById("jobReqEducation").appendChild(card);
}

// İş yeri kartı ekler. Kullanım: fillReqForm; #jobReqAddWork.
function addWorkCard(exp) {
  exp = exp || {};
  const card = document.createElement("div");
  card.className = "rv-card";
  const del = document.createElement("button");
  del.type = "button";
  del.className = "rv-del";
  del.title = "Sil";
  del.textContent = "×";
  const company = document.createElement("input");
  company.type = "text";
  company.className = "job-req-work-company";
  company.value = exp.company || "";
  company.placeholder = "Şirket";
  const position = document.createElement("input");
  position.type = "text";
  position.className = "job-req-work-position";
  position.value = exp.position || "";
  position.placeholder = "Ünvan";
  const cols = document.createElement("div");
  cols.className = "rv-2col";
  cols.append(fieldWrap("Şirket", company), fieldWrap("Ünvan", position));
  card.append(del, cols);
  document.getElementById("jobReqWork").appendChild(card);
}

// Dil kartı ekler. Kullanım: fillReqForm; #jobReqAddLang.
function addLangCard(lang) {
  lang = lang || {};
  const card = document.createElement("div");
  card.className = "rv-card";
  const del = document.createElement("button");
  del.type = "button";
  del.className = "rv-del";
  del.title = "Sil";
  del.textContent = "×";
  const name = document.createElement("input");
  name.type = "text";
  name.className = "job-req-lang-name";
  name.value = lang.language || "";
  name.placeholder = "Dil";
  const level = document.createElement("input");
  level.type = "text";
  level.className = "job-req-lang-level";
  level.value = lang.fluency || "";
  level.placeholder = "Seviye";
  const cols = document.createElement("div");
  cols.className = "rv-2col";
  cols.append(fieldWrap("Dil", name), fieldWrap("Seviye", level));
  card.append(del, cols);
  document.getElementById("jobReqLanguages").appendChild(card);
}

// Formu kayıttan doldurur. Gereklilik yoksa boş kalır.
// Kullanım: openReqEdit.
function fillReqForm(req) {
  const data = req || emptyReq();
  document.getElementById("jobReqSkills").innerHTML = "";
  document.getElementById("jobReqEducation").innerHTML = "";
  document.getElementById("jobReqWork").innerHTML = "";
  document.getElementById("jobReqLanguages").innerHTML = "";
  document.getElementById("jobReqSkillInput").value = "";
  document.getElementById("jobReqLocation").value = data.location || "";
  const mode = data.skills_mode === "or" ? "or" : "and";
  document.querySelectorAll('input[name="jobReqSkillsMode"]').forEach((el) => {
    el.checked = el.value === mode;
  });
  (data.skills || []).forEach(addSkillBadge);
  (data.education || []).forEach(addEduCard);
  (data.work || []).forEach(addWorkCard);
  (data.languages || []).forEach(addLangCard);
}

// Formdaki gerekliliği okur. Boş kartlar düşer; yazılmamış yetenek rozete çevrilir.
// Kullanım: saveReq.
function collectReq() {
  const skillInput = document.getElementById("jobReqSkillInput");
  if (skillInput && skillInput.value.trim()) {
    addSkillBadge(skillInput.value);
    skillInput.value = "";
  }
  const modeEl = document.querySelector('input[name="jobReqSkillsMode"]:checked');
  const skills = [...document.querySelectorAll("#jobReqSkills .rv-badge")].map((badge) => (badge.dataset.name || "").trim()).filter(Boolean);
  const education = [...document.querySelectorAll("#jobReqEducation .rv-card")].map((card) => ({
    institution: (card.querySelector(".job-req-edu-inst").value || "").trim(),
    area: (card.querySelector(".job-req-edu-area").value || "").trim(),
    studyType: (card.querySelector(".job-req-edu-type").value || "").trim()
  })).filter((row) => row.institution || row.area || row.studyType);
  const work = [...document.querySelectorAll("#jobReqWork .rv-card")].map((card) => ({
    company: (card.querySelector(".job-req-work-company").value || "").trim(),
    position: (card.querySelector(".job-req-work-position").value || "").trim()
  })).filter((row) => row.company || row.position);
  const languages = [...document.querySelectorAll("#jobReqLanguages .rv-card")].map((card) => ({
    language: (card.querySelector(".job-req-lang-name").value || "").trim(),
    fluency: (card.querySelector(".job-req-lang-level").value || "").trim()
  })).filter((row) => row.language || row.fluency);
  return {
    skills_mode: modeEl && modeEl.value === "or" ? "or" : "and",
    skills: skills,
    education: education,
    work: work,
    location: (document.getElementById("jobReqLocation").value || "").trim(),
    languages: languages
  };
}

// Kaydı forma yazar ve paneli kapatır. Özet ve inceleme bu kayıttan gelir.
// Kullanım: #jobReqSubmit.
function saveReq() {
  requirements = collectReq();
  paintSummary();
  setPanel("jobReqPanel", false);
  showToast("Gereklilikler kaydedildi.");
}

// Paneli gösterir veya gizler. Süreç ve aktivite panelleri de buradan kapanır.
// Kullanım: incele / düzenle / ata / süreç aç-kapa.
function setPanel(id, open) {
  const panel = document.getElementById(id);
  panel.classList.toggle("hidden", !open);
  panel.setAttribute("aria-hidden", open ? "false" : "true");
}

function closeAll() {
  setPanel("jobReqViewPanel", false);
  setPanel("jobReqPanel", false);
  setPanel("jobAssignPanel", false);
  setPanel("processUpdatePanel", false);
  setPanel("jobAppProcessPanel", false);
  setPanel("jobCandidateReviewPanel", false);
}

// İncele panelini açar. Kullanım: #jobReqViewBtn.
function openReqView() {
  closeAll();
  paintReqView();
  setPanel("jobReqViewPanel", true);
}

// Düzenleme panelini açar. Kullanım: sayfa Düzenle; incele Düzenle.
function openReqEdit() {
  closeAll();
  fillReqForm(requirements);
  setPanel("jobReqPanel", true);
}

// Aday satırını çizer. İncele salt okunur formu açar. Kullanım: paintAssignList.
function assignRow(person) {
  const row = document.createElement("div");
  row.className = "check-row";
  const select = document.createElement("label");
  select.className = "check-row-select";
  const box = document.createElement("input");
  box.type = "checkbox";
  box.className = "job-cand-check";
  box.value = person.handle;
  const main = document.createElement("span");
  main.className = "check-row-main";
  const handle = document.createElement("span");
  handle.className = "hist-id";
  handle.textContent = "/" + person.handle;
  const line = document.createElement("span");
  line.className = "check-row-name-line";
  const name = document.createElement("span");
  name.className = "check-row-name";
  name.textContent = person.name;
  const age = document.createElement("span");
  age.className = "hist-age hist-age-" + person.tone;
  age.textContent = person.age;
  line.append(name, age);
  main.append(handle, line);
  select.append(box, main);
  const actions = document.createElement("div");
  actions.className = "check-row-actions";
  const review = document.createElement("button");
  review.type = "button";
  review.className = "job-cand-review";
  review.textContent = "İncele";
  review.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openCandidateReview(person);
  });
  const linkedin = document.createElement("button");
  linkedin.type = "button";
  linkedin.className = "hist-open";
  linkedin.textContent = "in";
  actions.append(review, linkedin);
  row.append(select, actions);
  return row;
}

// Etiket ve salt okunur alan ekler. Kullanım: openCandidateReview.
function appendReviewField(root, label, value) {
  const lab = document.createElement("label");
  lab.textContent = label;
  const input = document.createElement("input");
  input.type = "text";
  input.readOnly = true;
  input.value = value || "";
  root.append(lab, input);
}

// Bölüm başlığı ekler. Kullanım: openCandidateReview.
function appendReviewHead(root, text) {
  const head = document.createElement("h4");
  const span = document.createElement("span");
  span.textContent = text;
  head.appendChild(span);
  root.appendChild(head);
}

// Atama listesindeki İncele: aday formunu salt okunur panelde açar. Atama paneli altta kalır.
// Kullanım: assignRow.
function openCandidateReview(person) {
  const profile = person.profile || {};
  document.getElementById("jobCandidateReviewTitle").textContent = person.name || "Aday İnceleme";
  const mount = document.getElementById("jobCandidateReviewMount");
  mount.innerHTML = "";
  const view = document.createElement("div");
  view.id = "reviewView";
  appendReviewField(view, "Ad Soyad", person.name);
  appendReviewField(view, "E-posta", "");
  appendReviewField(view, "Konum", profile.location || "");
  appendReviewHead(view, "Yetenekler");
  const skills = document.createElement("div");
  skills.className = "rv-skills";
  (profile.skills || []).forEach((skill) => {
    const badge = document.createElement("span");
    badge.className = "rv-badge";
    badge.textContent = skill;
    skills.appendChild(badge);
  });
  view.appendChild(skills);
  appendReviewHead(view, "Eğitim");
  const education = document.createElement("div");
  (profile.education || []).forEach((edu) => {
    const card = document.createElement("div");
    card.className = "rv-card";
    const inst = document.createElement("input");
    inst.readOnly = true;
    inst.value = edu.institution || "";
    const area = document.createElement("input");
    area.readOnly = true;
    area.value = edu.area || "";
    const type = document.createElement("input");
    type.readOnly = true;
    type.value = edu.studyType || "";
    const cols = document.createElement("div");
    cols.className = "rv-2col";
    const areaLab = document.createElement("label");
    areaLab.textContent = "Bölüm";
    areaLab.appendChild(area);
    const typeLab = document.createElement("label");
    typeLab.textContent = "Eğitim düzeyi";
    typeLab.appendChild(type);
    cols.append(areaLab, typeLab);
    const instLab = document.createElement("label");
    instLab.textContent = "Okul";
    instLab.appendChild(inst);
    card.append(instLab, cols);
    education.appendChild(card);
  });
  view.appendChild(education);
  appendReviewHead(view, "Deneyim");
  const work = document.createElement("div");
  (profile.work || []).forEach((exp) => {
    const card = document.createElement("div");
    card.className = "rv-card";
    const cols = document.createElement("div");
    cols.className = "rv-2col";
    const company = document.createElement("input");
    company.readOnly = true;
    company.value = exp.company || "";
    const position = document.createElement("input");
    position.readOnly = true;
    position.value = exp.position || "";
    const companyLab = document.createElement("label");
    companyLab.textContent = "Şirket";
    companyLab.appendChild(company);
    const positionLab = document.createElement("label");
    positionLab.textContent = "Ünvan";
    positionLab.appendChild(position);
    cols.append(companyLab, positionLab);
    card.appendChild(cols);
    work.appendChild(card);
  });
  view.appendChild(work);
  appendReviewHead(view, "Diller");
  const languages = document.createElement("div");
  (profile.languages || []).forEach((lang) => {
    const card = document.createElement("div");
    card.className = "rv-card";
    const cols = document.createElement("div");
    cols.className = "rv-2col";
    const name = document.createElement("input");
    name.readOnly = true;
    name.value = lang.language || "";
    const level = document.createElement("input");
    level.readOnly = true;
    level.value = lang.fluency || "";
    const nameLab = document.createElement("label");
    nameLab.textContent = "Dil";
    nameLab.appendChild(name);
    const levelLab = document.createElement("label");
    levelLab.textContent = "Seviye";
    levelLab.appendChild(level);
    cols.append(nameLab, levelLab);
    card.appendChild(cols);
    languages.appendChild(card);
  });
  view.appendChild(languages);
  mount.appendChild(view);
  setPanel("jobCandidateReviewPanel", true);
}

// Atama adım-1 listesini basar. Eşleşen aday yoksa arama ve İleri gizlenir.
// Kullanım: openAssign; eşleşme kutusu.
function paintAssignList() {
  const list = document.getElementById("jobAssignCheckList");
  const empty = document.getElementById("jobAssignEmpty");
  const filter = document.getElementById("jobAssignFilter");
  const next = document.getElementById("jobAssignNext");
  const cancel = document.getElementById("jobAssignCancel1");
  const matchOnly = hasReq && document.getElementById("jobAssignMatchOnly").checked;
  const all = CANDIDATES.filter((person) => !assignedHandles.has(person.handle));
  const available = all.filter((person) => !matchOnly || candidateMatches(person, requirements));
  list.innerHTML = "";
  if (!all.length) {
    list.classList.add("hidden");
    empty.textContent = "Bu şirketteki tüm kayıtlı adaylar bu pozisyona atanmış.";
    empty.classList.remove("hidden");
    filter.classList.add("hidden");
    next.classList.add("hidden");
    cancel.textContent = "Kapat";
    return;
  }
  if (!available.length) {
    list.classList.add("hidden");
    empty.textContent = "Gerekliliğe uyan aday yok. Filtreyi kapatarak tüm adayları görebilirsiniz.";
    empty.classList.remove("hidden");
    filter.classList.add("hidden");
    next.classList.add("hidden");
    cancel.textContent = "İptal";
    return;
  }
  list.classList.remove("hidden");
  empty.classList.add("hidden");
  filter.classList.remove("hidden");
  next.classList.remove("hidden");
  cancel.textContent = "İptal";
  available.forEach((person) => list.appendChild(assignRow(person)));
  filterAssignRows();
}

// Arama kutusuna göre satırları gizler. Kullanım: paintAssignList; #jobAssignFilter.
function filterAssignRows() {
  const query = document.getElementById("jobAssignFilter").value.trim().toLowerCase();
  document.querySelectorAll("#jobAssignCheckList .check-row").forEach((row) => {
    const hay = (row.textContent || "").toLowerCase();
    row.classList.toggle("hidden", !!(query && hay.indexOf(query) === -1));
  });
}

// Atama panelini adım 1’de açar. Gereklilik yoksa eşleşme kutusu gizlidir.
// Kullanım: #jobAssignOpenBtn.
function openAssign() {
  closeAll();
  document.getElementById("jobAssignTitle").textContent = "Pozisyona Aday Ata";
  document.getElementById("jobAssignStep1").classList.remove("hidden");
  document.getElementById("jobAssignStep2").classList.add("hidden");
  document.getElementById("jobAssignMatchWrap").classList.toggle("hidden", !hasReq);
  document.getElementById("jobAssignMatchOnly").checked = hasReq;
  document.getElementById("jobAssignFilter").value = "";
  paintAssignList();
  setPanel("jobAssignPanel", true);
}

// Aktivite seçeneklerini boş ilk satırla doldurur. Kullanım: goAssignStep2.
function fillActivitySelect(sel) {
  sel.innerHTML = "";
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "Aktivite seç…";
  sel.appendChild(blank);
  ACTIVITIES.forEach((label) => {
    const opt = document.createElement("option");
    opt.value = label;
    opt.textContent = label;
    sel.appendChild(opt);
  });
  sel.value = "";
}

// Seçilen adaylarla aktivite adımını açar. Kutular boş başlar. Tek adayda toplu kutu yoktur.
// Kullanım: #jobAssignNext.
function goAssignStep2() {
  const handles = [...document.querySelectorAll(".job-cand-check:checked")].map((box) => box.value);
  if (!handles.length) {
    showToast("En az bir aday seçin.", "error");
    return;
  }
  const selected = handles.map((handle) => CANDIDATES.find((person) => person.handle === handle)).filter(Boolean);
  document.getElementById("jobAssignTitle").textContent = "Aktivite seç";
  const bulk = document.getElementById("jobAssignBulk");
  bulk.value = "";
  document.getElementById("jobAssignBulkWrap").classList.toggle("hidden", selected.length < 2);
  const rows = document.getElementById("jobAssignRows");
  rows.innerHTML = "";
  selected.forEach((person) => {
    const row = document.createElement("div");
    row.className = "jobs-assign-row";
    row.dataset.handle = person.handle;
    const name = document.createElement("div");
    name.className = "name";
    name.textContent = person.name;
    const sel = document.createElement("select");
    sel.className = "job-row-activity";
    fillActivitySelect(sel);
    row.append(name, sel);
    rows.appendChild(row);
  });
  document.getElementById("jobAssignStep1").classList.add("hidden");
  document.getElementById("jobAssignStep2").classList.remove("hidden");
}

// Atanan adayı pozisyon listesine ekler ve süreç kaydı açar. Kullanım: submitAssign.
function appendAssignedCard(person, activity) {
  const row = document.createElement("div");
  row.className = "hist-row";
  row.innerHTML = "<button type=\"button\" class=\"hist-item jobs-app-card\"><div class=\"hist-body\"><div class=\"hist-main\"><div class=\"hist-name\"></div><div class=\"hist-id\"></div></div><div class=\"hist-badges\"><span class=\"hist-badge sent\"></span></div></div></button>";
  const card = row.querySelector(".jobs-app-card");
  card.dataset.handle = person.handle;
  row.querySelector(".hist-name").textContent = person.name;
  row.querySelector(".hist-id").textContent = "/" + person.handle;
  row.querySelector(".hist-badge").textContent = activity;
  document.getElementById("jobDetailList").appendChild(row);
  const known = JOB_ACTIVITIES.find((item) => item.name === activity);
  applications.push({
    id: Date.now(),
    handle: person.handle,
    name: person.name,
    activity_name: activity,
    logs: [{
      id: Date.now() + 1,
      activity_id: known ? known.id : 0,
      activity_name: activity,
      changed_at: new Date().toISOString()
    }]
  });
  bindAppCards();
}

// Seçilen aktiviteyle adayları pozisyona yazar ve atama listesinden düşer.
// Kullanım: #jobAssignSubmit.
function submitAssign() {
  const rows = [...document.querySelectorAll("#jobAssignRows .jobs-assign-row")];
  const ready = [];
  for (const row of rows) {
    const activity = (row.querySelector("select") || {}).value || "";
    if (!activity) {
      showToast("Her aday için aktivite seçin.", "error");
      return;
    }
    const person = CANDIDATES.find((item) => item.handle === row.dataset.handle);
    if (person) ready.push({ person: person, activity: activity });
  }
  ready.forEach((item) => {
    assignedHandles.add(item.person.handle);
    appendAssignedCard(item.person, item.activity);
  });
  setPanel("jobAssignPanel", false);
  paintAssignBox();
  showToast(ready.length > 1 ? ready.length + " aday pozisyona atandı." : "Aday pozisyona atandı.");
}

// Kısa bildirim. Kullanım: Kaydet; submitAssign; submitProcessUpdate; undoProcessApp.
function showToast(message, tone) {
  const dock = document.getElementById("toastDock");
  dock.innerHTML = "";
  const bubble = document.createElement("div");
  bubble.className = "toast-bubble " + (tone === "error" ? "error" : "success") + " show";
  bubble.textContent = message;
  dock.appendChild(bubble);
  setTimeout(() => bubble.remove(), 2000);
}

let statusTimer = null;

// Durum kapsülü. Hata ve bilgi 2 sn sonra silinir; meşgul kalır.
// Kullanım: playTopic.
function setStatus(message, tone) {
  const el = document.getElementById("status");
  if (!el) return;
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

// Üst sayfadaki gereklilik düğmesini yakar. Kullanım: playTopic; playReqMatch.
function reportKind(kind) {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "tt-pozisyon-sayfasi-stage", type: "kindUi", kind: kind }, "*");
  }
}

let playGen = 0;

// Sıfırlama, süren senaryonun bekleyişini keser. Sayfa yenilenmez.
// Kullanım: reset mesajı; pace, typeInto ve playDropList içindeki wait.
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

// Halkalar, sonra düğmenin click dinleyicisini çalıştırır. Kullanım: playTopic; playReqMatch.
async function press(el) {
  await pace(el);
  if (el) el.click();
}

// Gereklilikli / gerekliliksiz sayfayı kurar, panelleri kapatır, süreç kayıtlarını başa alır.
// 404 senaryosunda gizlenen gereklilik ve atama kutularını yeniden gösterir.
// Kullanım: yükleme; tt-pozisyon-sayfasi-report kind ve reset; playTopic başı.
function applyJobKind(kind) {
  hasReq = kind !== "none";
  requirements = JSON.parse(JSON.stringify(hasReq ? reqWith() : emptyReq()));
  assignedHandles.clear();
  applications = appSeed();
  openAppId = 0;
  document.getElementById("jobDetailList").innerHTML = initialAppsHtml;
  bindAppCards();
  document.getElementById("jobReqBox").classList.remove("hidden");
  document.getElementById("jobAssignBox").classList.remove("hidden");
  paintSummary();
  paintAssignBox();
  closeAll();
  closeDropList();
  document.querySelectorAll(".handover-modal button").forEach((btn) => {
    if (btn.textContent === "İptal") btn.click();
  });
  document.querySelectorAll(".handover-modal").forEach((el) => el.remove());
  const dock = document.getElementById("toastDock");
  if (dock) dock.innerHTML = "";
}

// Sayfadaki iki atanmış adayın süreç defteri. Kullanım: applyJobKind; yükleme.
function appSeed() {
  return [
    {
      id: 1,
      handle: "demo-aday",
      name: "Demo-Aday",
      activity_name: "Mülakat",
      logs: [
        { id: 11, activity_id: 21, activity_name: "Başvuru alındı", changed_at: "2026-09-25T00:32:00" },
        { id: 12, activity_id: 23, activity_name: "Mülakat", changed_at: "2026-09-27T00:28:00" }
      ]
    },
    {
      id: 2,
      handle: "demo-basvuru",
      name: "Demo-Basvuru",
      activity_name: "Ön eleme",
      logs: [
        { id: 21, activity_id: 21, activity_name: "Başvuru alındı", changed_at: "2026-09-18T09:00:00" },
        { id: 22, activity_id: 22, activity_name: "Ön eleme", changed_at: "2026-09-22T11:15:00" }
      ]
    }
  ];
}

// Log zamanını kısa tarihe çevirir. Kullanım: paintJobAppBody.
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

// Geçilmiş aktivite kimlikleri. Kullanım: openProcessUpdate; submitProcessUpdate.
function usedActivityIds(app) {
  const ids = [];
  for (const log of (app && app.logs) || []) {
    if (log && log.activity_id) ids.push(Number(log.activity_id));
  }
  return ids;
}

// Karttaki son aktivite rozetini kayda eşitler. Kullanım: submitProcessUpdate; undoProcessApp.
function syncAppBadge(app) {
  const card = document.querySelector('#jobDetailList .jobs-app-card[data-handle="' + app.handle + '"]');
  const badge = card && card.querySelector(".hist-badge");
  if (badge) badge.textContent = app.activity_name || "—";
}

// Atanmış kartlara süreç panelini bağlar. Kullanım: applyJobKind; appendAssignedCard; yükleme.
function bindAppCards() {
  document.querySelectorAll("#jobDetailList .jobs-app-card").forEach((card) => {
    if (card.dataset.bound === "1") return;
    card.dataset.bound = "1";
    card.addEventListener("click", () => openJobAppProcess(card.dataset.handle));
  });
}

// Süreç gövdesini bu başvurunun günlüğünden basar. Kullanım: openJobAppProcess; submitProcessUpdate; undoProcessApp.
function paintJobAppBody(app) {
  const body = document.getElementById("jobAppProcessBody");
  body.innerHTML = "";
  const block = document.createElement("div");
  block.className = "process-job";
  const head = document.createElement("div");
  head.className = "process-job-head";
  const title = document.createElement("div");
  title.className = "process-job-title";
  title.textContent = document.getElementById("jobDetailTitle").textContent || "Pozisyon";
  const upd = document.createElement("button");
  upd.type = "button";
  upd.id = "processActBtn";
  upd.textContent = "Aktivite güncelle";
  upd.addEventListener("click", () => openProcessUpdate(app));
  head.append(title, upd);
  block.append(head);
  const logs = app.logs || [];
  const lastId = logs.length ? logs[logs.length - 1].id : null;
  logs.forEach((log) => {
    const row = document.createElement("div");
    row.className = "process-log" + (log.id === lastId ? " is-current" : "");
    const when = document.createElement("span");
    when.className = "when";
    when.textContent = formatProcessWhen(log.changed_at) || "—";
    const name = document.createElement("span");
    name.className = "act";
    name.textContent = log.activity_name || "—";
    row.append(when, name);
    if (log.id === lastId) {
      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "undo-app-btn";
      undo.id = "undoAppBtn";
      undo.textContent = "Geri al";
      undo.addEventListener("click", () => { void undoProcessApp(app); });
      row.append(undo);
    }
    block.append(row);
  });
  body.appendChild(block);
}

// Aday kartından süreç panelini açar. Başlık aday adıdır. Kullanım: bindAppCards.
function openJobAppProcess(handle) {
  const app = applications.find((item) => item.handle === handle);
  if (!app) return;
  openAppId = app.id;
  setPanel("jobReqViewPanel", false);
  setPanel("jobReqPanel", false);
  setPanel("jobAssignPanel", false);
  setPanel("processUpdatePanel", false);
  document.getElementById("jobAppProcessTitle").textContent = app.name;
  paintJobAppBody(app);
  setPanel("jobAppProcessPanel", true);
}

// Aktivite güncelle panelini açar. Geçilmiş adımlar kapalıdır. Kullanım: paintJobAppBody.
function openProcessUpdate(app) {
  const hint = document.getElementById("processUpdateHint");
  const select = document.getElementById("processUpdateActivity");
  const jobTitle = document.getElementById("jobDetailTitle").textContent || "";
  hint.textContent = jobTitle + (app.activity_name ? " · Şu an: " + app.activity_name : "");
  select.innerHTML = "";
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "Aktivite seç…";
  select.appendChild(blank);
  const used = new Set(usedActivityIds(app));
  JOB_ACTIVITIES.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = String(item.id);
    if (used.has(item.id)) {
      opt.disabled = true;
      opt.textContent = item.name + " (Geçildi)";
    } else {
      opt.textContent = item.name;
    }
    select.appendChild(opt);
  });
  select.value = "";
  setPanel("processUpdatePanel", true);
}

// Seçilen aktiviteyi günlüğe yazar ve kart rozetini günceller. Kullanım: #processUpdateSubmit.
function submitProcessUpdate() {
  const app = applications.find((item) => item.id === openAppId);
  const select = document.getElementById("processUpdateActivity");
  const activityId = select && select.value ? Number(select.value) : 0;
  if (!app || !activityId || usedActivityIds(app).indexOf(activityId) !== -1) {
    showToast("Geçilmiş bir aktivite seçilemez.", "error");
    return;
  }
  const picked = JOB_ACTIVITIES.find((item) => item.id === activityId);
  const name = picked ? picked.name : "";
  app.logs.push({
    id: Date.now(),
    activity_id: activityId,
    activity_name: name,
    changed_at: new Date().toISOString()
  });
  app.activity_name = name;
  syncAppBadge(app);
  setPanel("processUpdatePanel", false);
  paintJobAppBody(app);
  showToast("İş akışı güncellendi.");
}

// Son adımı geri alma onayı. true ise geri alınır. handover-modal sınıfını applyJobKind kaldırır.
// Kullanım: undoProcessApp.
function askUndoLastActivity(logCount) {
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
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  });
}

// Son logu siler. Tek adım kaldıysa kartı ve paneli kapatır. Kullanım: paintJobAppBody Geri al.
async function undoProcessApp(app) {
  const logCount = (app.logs && app.logs.length) || 1;
  const ok = await askUndoLastActivity(logCount);
  if (!ok) return;
  if (logCount > 1) {
    app.logs.pop();
    const prev = app.logs[app.logs.length - 1];
    app.activity_name = prev ? prev.activity_name : "";
    syncAppBadge(app);
    paintJobAppBody(app);
  } else {
    applications = applications.filter((item) => item.id !== app.id);
    const card = document.querySelector('#jobDetailList .jobs-app-card[data-handle="' + app.handle + '"]');
    const row = card && card.closest(".hist-row");
    if (row) row.remove();
    openAppId = 0;
    setPanel("jobAppProcessPanel", false);
  }
  setPanel("processUpdatePanel", false);
  showToast("Son adım geri alındı.");
}

document.getElementById("jobReqPanel").addEventListener("click", (event) => {
  const badgeX = event.target.closest(".rv-badge-x");
  if (badgeX) {
    const badge = badgeX.closest(".rv-badge");
    if (badge) badge.remove();
    return;
  }
  const del = event.target.closest(".rv-del");
  if (del) {
    const card = del.closest(".rv-card");
    if (card) card.remove();
  }
});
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
document.getElementById("jobReqAddEdu").addEventListener("click", () => addEduCard());
document.getElementById("jobReqAddWork").addEventListener("click", () => addWorkCard());
document.getElementById("jobReqAddLang").addEventListener("click", () => addLangCard());
document.getElementById("jobReqViewBtn").addEventListener("click", openReqView);
document.getElementById("jobReqViewClose").addEventListener("click", () => setPanel("jobReqViewPanel", false));
document.getElementById("jobReqViewCloseX").addEventListener("click", () => setPanel("jobReqViewPanel", false));
document.getElementById("jobReqViewEdit").addEventListener("click", openReqEdit);
document.getElementById("jobReqEditBtn").addEventListener("click", openReqEdit);
document.getElementById("jobReqClose").addEventListener("click", () => setPanel("jobReqPanel", false));
document.getElementById("jobReqCancel").addEventListener("click", () => setPanel("jobReqPanel", false));
document.getElementById("jobReqSubmit").addEventListener("click", saveReq);
paintSummary();
applications = appSeed();
bindAppCards();
document.getElementById("jobCandidateReviewClose").addEventListener("click", () => setPanel("jobCandidateReviewPanel", false));
document.getElementById("jobAppProcessClose").addEventListener("click", () => setPanel("jobAppProcessPanel", false));
document.getElementById("processUpdateClose").addEventListener("click", () => setPanel("processUpdatePanel", false));
document.getElementById("processUpdateCancel").addEventListener("click", () => setPanel("processUpdatePanel", false));
document.getElementById("processUpdateSubmit").addEventListener("click", submitProcessUpdate);
document.getElementById("jobAssignOpenBtn").addEventListener("click", openAssign);
document.getElementById("jobAssignClose").addEventListener("click", () => setPanel("jobAssignPanel", false));
document.getElementById("jobAssignCancel1").addEventListener("click", () => setPanel("jobAssignPanel", false));
document.getElementById("jobAssignMatchOnly").addEventListener("change", paintAssignList);
document.getElementById("jobAssignFilter").addEventListener("input", filterAssignRows);
document.getElementById("jobAssignNext").addEventListener("click", goAssignStep2);
document.getElementById("jobAssignBack").addEventListener("click", () => {
  document.getElementById("jobAssignTitle").textContent = "Pozisyona Aday Ata";
  document.getElementById("jobAssignStep2").classList.add("hidden");
  document.getElementById("jobAssignStep1").classList.remove("hidden");
});
document.getElementById("jobAssignBulk").addEventListener("change", () => {
  const value = document.getElementById("jobAssignBulk").value;
  if (!value) return;
  document.querySelectorAll(".job-row-activity").forEach((sel) => { sel.value = value; });
});
document.getElementById("jobAssignSubmit").addEventListener("click", submitAssign);

// Gereklilik değişince atama listesinin süzeldiğini gösterir. Dil alanı 80 ms arayla yazılır.
// Paneller, çarpı, + Ekle ve Kaydet halkadan sonra düğmenin click dinleyicisiyle işler.
// Kullanım: playTopic jobReqMatch.
async function playReqMatch() {
  applyJobKind("req");
  reportKind("req");
  const assignOpen = document.getElementById("jobAssignOpenBtn");
  await press(assignOpen);
  await wait(1200);
  await press(document.getElementById("jobAssignClose"));
  await press(document.getElementById("jobReqEditBtn"));
  await press(document.getElementById("jobReqAddLang"));
  const lang = document.querySelector("#jobReqLanguages .job-req-lang-name");
  await typeInto(lang, "Almanca", 80);
  await press(document.getElementById("jobReqSubmit"));
  await press(assignOpen);
}

// Sayfa açılışını gösterir. Kullanım: playTopic jobDetail.
async function playJobDetail() {
  applyJobKind("req");
  reportKind("req");
  setStatus("Pozisyon yükleniyor...", "busy");
  await press(document.getElementById("jobDetailRefreshBtn"));
  setStatus("");
}

// 404 kapsülünü ve boş listeyi gösterir. Kullanım: playTopic jobMissing.
async function playJobMissing() {
  closeAll();
  document.getElementById("jobReqBox").classList.add("hidden");
  document.getElementById("jobAssignBox").classList.add("hidden");
  document.getElementById("jobDetailList").innerHTML = "<div class=\"hist-empty\">Pozisyon yüklenemedi.</div>";
  setStatus("Pozisyon yükleniyor...", "busy");
  await press(document.getElementById("jobDetailRefreshBtn"));
  setStatus("Pozisyon bulunamadı.", "error");
}

// İncele istek atmaz; Kaydet gerekliliği yazar. Kullanım: playTopic jobReq.
async function playJobReq() {
  applyJobKind("req");
  reportKind("req");
  await press(document.getElementById("jobReqViewBtn"));
  await press(document.getElementById("jobReqViewClose"));
  await press(document.getElementById("jobReqEditBtn"));
  setStatus("Gereklilikler kaydediliyor...", "busy");
  await press(document.getElementById("jobReqSubmit"));
  setStatus("");
}

// Seçimsiz aktivitede uyarı, sonra Mülakat ile atama. Kullanım: playTopic jobAssign.
async function playJobAssign() {
  applyJobKind("req");
  reportKind("req");
  await press(document.getElementById("jobAssignOpenBtn"));
  const box = document.querySelector('.job-cand-check[value="demo-taslak"]');
  await pace(box);
  if (box) box.click();
  await press(document.getElementById("jobAssignNext"));
  await press(document.getElementById("jobAssignSubmit"));
  const sel = document.querySelector(".job-row-activity");
  await playDropList(sel, 1000, [
    { value: "Ön eleme", label: "Ön eleme" },
    { value: "Mülakat", label: "Mülakat", pick: true },
    { value: "Teklif", label: "Teklif" }
  ]);
  setStatus("Adaylar atanıyor...", "busy");
  await press(document.getElementById("jobAssignSubmit"));
  setStatus("");
}

// Geri düğmesini halkalar. Listeye dönüş sunucuya gitmez. Kullanım: playTopic jobBack.
async function playJobBack() {
  applyJobKind("req");
  reportKind("req");
  await press(document.getElementById("jobDetailBackBtn"));
}

// Demo-Aday kartından süreç panelini açar. Kullanım: playTopic jobApp / jobActivity / jobUndo.
async function openMertProcess() {
  applyJobKind("req");
  reportKind("req");
  const card = document.querySelector('.jobs-app-card[data-handle="demo-aday"]');
  await press(card);
}

// Aktivite güncelle panelinden yeni adım kaydeder. Kullanım: playTopic jobActivity.
async function playJobActivity() {
  await openMertProcess();
  await press(document.getElementById("processActBtn"));
  await playDropList(document.getElementById("processUpdateActivity"), 1000, [
    { value: "24", label: "Teklif" },
    { value: "25", label: "Mail gönderildi", pick: true }
  ]);
  setStatus("Aktivite güncelleniyor...", "busy");
  await press(document.getElementById("processUpdateSubmit"));
  setStatus("");
}

// Son adımı onayla geri alır. Kullanım: playTopic jobUndo.
async function playJobUndo() {
  await openMertProcess();
  await press(document.getElementById("undoAppBtn"));
  const yes = [...document.querySelectorAll("button")].find((el) => el.textContent === "Geri al" && !el.classList.contains("undo-app-btn"));
  await pace(yes);
  if (yes) yes.click();
}

// Atama listesindeki İncele salt okunur formu açar ve kapatır. Kullanım: playTopic jobCandReview.
async function playJobReview() {
  applyJobKind("req");
  reportKind("req");
  await press(document.getElementById("jobAssignOpenBtn"));
  const review = [...document.querySelectorAll("#jobAssignCheckList .job-cand-review")].find((btn) => {
    const row = btn.closest(".check-row");
    const check = row && row.querySelector(".job-cand-check");
    return check && check.value === "demo-taslak";
  });
  await press(review);
  await wait(800);
  await press(document.getElementById("jobCandidateReviewClose"));
}

// Üst sayfadaki Oynat hedefini sahnede gösterir. Sıfırlama bekleyişi keser.
// Kullanım: tt-pozisyon-sayfasi-report play.
async function playTopic(topic) {
  try {
    if (topic === "jobDetail") await playJobDetail();
    else if (topic === "jobMissing") await playJobMissing();
    else if (topic === "jobReq") await playJobReq();
    else if (topic === "jobReqMatch") await playReqMatch();
    else if (topic === "jobAssign") await playJobAssign();
    else if (topic === "jobBack") await playJobBack();
    else if (topic === "jobApp") await openMertProcess();
    else if (topic === "jobActivity") await playJobActivity();
    else if (topic === "jobUndo") await playJobUndo();
    else if (topic === "jobCandReview") await playJobReview();
  } catch (err) {
    if (!err || err.name !== "PlayStopped") throw err;
  }
}

window.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.source !== "tt-pozisyon-sayfasi-report") return;
  if (data.type === "kind") applyJobKind(data.kind);
  if (data.type === "play") void playTopic(data.topic);
  if (data.type === "reset") {
    playGen += 1;
    applyJobKind("req");
    reportKind("req");
    setStatus("");
  }
});

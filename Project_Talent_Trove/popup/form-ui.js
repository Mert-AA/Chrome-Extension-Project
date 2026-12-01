// =============================================================================
// form-ui.js — İnceleme formu DOM render ve payload okuma
// =============================================================================
// #reviewView içindeki aday inceleme formunu modelle doldurur, kart ekler /
// kaldırır ve kaydetme anında formu API / storage şekline okur.
//
// İçerik / görev:
// - h / fieldGroup: güvenli DOM üretimi (scraped metin innerHTML’e yazılmaz).
// - addSkillBadge / addEducationCard / addExperienceCard / addLanguageCard:
//   form bölümlerine düzenlenebilir kart ekler.
// - renderReview(model): formu verilen modelle yeniden çizer; reviewModel
//   globalini günceller.
// - setReviewFormReadonly(on): şirket satırı / salt okunur mod.
// - snapshotFormToModel(): storage taslağı için form anlık görüntüsü.
// - collectPayloadFromForm(): backend saveCandidate payload’ı.
//
// Onay overlay’leri dialogs.js’tedir. main.js, scrape-review-panel ve jobs
// aday incelemesi bu render fonksiyonlarını paylaşır.
// =============================================================================

// createElement + attribute + children ile güvenli DOM üretir.
// Scraped metin innerHTML’e yazılmaz; XSS riski azalır.
// Kullanım: form-ui.js (fieldGroup ve tüm kart/render yardımcıları).
function h(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else if (k === 'checked') e.checked = v;
    else e.setAttribute(k, v);
  }
  for (const c of children) e.append(c);
  return e;
}

// Form satırı için label + input’u saran küçük bir grup elemanı oluşturur.
// Kullanım: form-ui.js (eğitim/deneyim/dil kartları), jobs-ui.js (gereklilik formu).
function fieldGroup(labelText, input) {
  return h('div', {}, h('label', {}, labelText), input);
}

// İnceleme formuna yetenek rozeti ekler; çarpı ile kaldırılabilir.
// dataset.name kaydetme anında payload’a okunur.
// Kullanım: main.js, scrape-review-panel.js (yetenek ekleme); renderReview içinden.
function addSkillBadge(name) {
  const clean = (name || "").trim();
  if (!clean) return;
  const x = h('button', { type: 'button', class: 'rv-badge-x', title: 'Kaldır' }, '×');
  const badge = h('span', { class: 'rv-badge' }, clean + ' ', x);
  badge.dataset.name = clean;
  x.addEventListener('click', () => badge.remove());
  document.getElementById('rvSkills').append(badge);
}

// Eğitim kartı ekler: okul, bölüm, eğitim düzeyi, başlangıç/bitiş tarihleri.
// Sil butonu kartı DOM’dan kaldırır.
// Kullanım: main.js, scrape-review-panel.js (eğitim ekleme); renderReview içinden.
function addEducationCard(edu = {}) {
  const inst = h('input', { type: 'text', class: 'rv-edu-inst', value: edu.institution || '', placeholder: 'Okul' });
  const area = h('input', { type: 'text', class: 'rv-edu-area', value: edu.area || '', placeholder: 'Bölüm' });
  const type = h('input', { type: 'text', class: 'rv-edu-type', value: edu.studyType || '', placeholder: 'Eğitim düzeyi' });
  const start = h('input', { type: 'date', class: 'rv-edu-start', value: edu.startDate || '' });
  const end = h('input', { type: 'date', class: 'rv-edu-end', value: edu.endDate || '' });
  const del = h('button', { type: 'button', class: 'rv-del', title: 'Sil' }, '×');
  const card = h('div', { class: 'rv-card' },
    del,
    fieldGroup('Okul', inst),
    fieldGroup('Bölüm', area),
    fieldGroup('Eğitim düzeyi', type),
    h('div', { class: 'rv-2col' }, fieldGroup('Başlangıç', start), fieldGroup('Bitiş', end))
  );
  del.addEventListener('click', () => card.remove());
  document.getElementById('rvEducation').append(card);
}

// Deneyim kartı ekler: ünvan, şirket, tarihler, “halen çalışıyor” switch’i, açıklama.
// Halen işaretliyse bitiş tarihi kilitlenir ve boşaltılır.
// Kullanım: main.js, scrape-review-panel.js (deneyim ekleme); renderReview içinden.
function addExperienceCard(exp = {}) {
  const title = h('input', { type: 'text', class: 'rv-exp-title', value: exp.position || '', placeholder: 'Ünvan' });
  const company = h('input', { type: 'text', class: 'rv-exp-company', value: exp.company || '', placeholder: 'Şirket' });
  const start = h('input', { type: 'date', class: 'rv-exp-start', value: exp.startDate || '' });
  const end = h('input', { type: 'date', class: 'rv-exp-end', value: exp.endDate || '' });
  const current = h('input', { type: 'checkbox', class: 'rv-exp-current' });
  const desc = h('textarea', { class: 'rv-exp-desc', placeholder: 'Açıklama' }, exp.summary || '');
  const del = h('button', { type: 'button', class: 'rv-del', title: 'Sil' }, '×');

  if (exp.startDate && !exp.endDate) current.checked = true;
  // Halen çalışıyor işaretliyken bitiş tarihini kilitler ve boşaltır.
  const syncCurrent = () => { end.disabled = current.checked; if (current.checked) end.value = ''; };
  current.addEventListener('change', syncCurrent);
  syncCurrent();

  const card = h('div', { class: 'rv-card' },
    del,
    fieldGroup('Ünvan', title),
    fieldGroup('Şirket', company),
    h('div', { class: 'rv-2col' }, fieldGroup('Başlangıç', start), fieldGroup('Bitiş', end)),
    h('div', { class: 'rv-switch-row' },
      h('span', {}, 'Halen çalışıyor'),
      h('label', { class: 'switch' }, current, h('span', { class: 'slider' }))
    ),
    fieldGroup('Açıklama', desc)
  );
  del.addEventListener('click', () => card.remove());
  document.getElementById('rvExperience').append(card);
}

// Dil kartı ekler: dil adı ve seviye (fluency) alanları; silinebilir.
// Kullanım: main.js, scrape-review-panel.js (dil ekleme); renderReview içinden.
function addLanguageCard(lang = {}) {
  const name = h('input', { type: 'text', class: 'rv-lang-name', value: lang.language || '', placeholder: 'Dil' });
  const level = h('input', { type: 'text', class: 'rv-lang-level', value: lang.fluency || '', placeholder: 'Seviye' });
  const del = h('button', { type: 'button', class: 'rv-del', title: 'Sil' }, '×');
  const card = h('div', { class: 'rv-card' },
    del,
    h('div', { class: 'rv-2col' }, fieldGroup('Dil', name), fieldGroup('Seviye', level))
  );
  del.addEventListener('click', () => card.remove());
  document.getElementById('rvLanguages').append(card);
}

// İnceleme formunu verilen modelle doldurur; önceki kartları temizleyip yeniden çizer.
// reviewModel globalini günceller ki kaydetmede formda olmayan alanlar korunabilsin.
// Kullanım: main.js (showReview), scrape-review-panel.js (aktif aday); form-ui banner notu.
function renderReview(model) {
  const next = model && typeof model === "object" ? model : {};
  if (!next.basics || typeof next.basics !== "object") next.basics = {};
  next.skills = Array.isArray(next.skills) ? next.skills : [];
  next.education = Array.isArray(next.education) ? next.education : [];
  next.work = Array.isArray(next.work) ? next.work : [];
  next.languages = Array.isArray(next.languages) ? next.languages : [];
  reviewModel = next;

  document.getElementById('rvName').value = next.basics.name || '';
  document.getElementById('rvEmail').value = next.basics.email || '';
  document.getElementById('rvLocation').value = next.basics.location || '';

  const img = document.getElementById('rvImage');
  if (next.basics.image) { img.src = next.basics.image; img.classList.remove('hidden'); }
  else { img.classList.add('hidden'); }

  document.getElementById('rvSkills').innerHTML = '';
  document.getElementById('rvEducation').innerHTML = '';
  document.getElementById('rvExperience').innerHTML = '';
  document.getElementById('rvLanguages').innerHTML = '';

  next.skills.forEach(addSkillBadge);
  next.education.forEach(addEducationCard);
  next.work.forEach(addExperienceCard);
  next.languages.forEach(addLanguageCard);
}

// #reviewView formunu salt okunur / düzenlenebilir moda alır.
// Checkbox/radio disabled; diğer alanlar readOnly; review-readonly sınıfı eklenir.
// Kullanım: main.js, scrape-review-panel.js, jobs-ui.js (aday inceleme paneli).
function setReviewFormReadonly(on) {
  const root = document.getElementById("reviewView");
  if (!root) return;
  root.classList.toggle("review-readonly", !!on);
  root.querySelectorAll("input, textarea, select").forEach((el) => {
    if (el.type === "checkbox" || el.type === "radio") el.disabled = !!on;
    else el.readOnly = !!on;
  });
}

// Formdaki düzenlemeleri geçmiş storage’daki form model şekline çevirir.
// summary / image / profileUrl formda yok; mevcut reviewModel’den korunur.
// Kullanım: main.js (dirty kontrol, autosave, kaydet), scrape-review-panel.js (persist).
function snapshotFormToModel() {
  const skills = [...document.querySelectorAll('#rvSkills .rv-badge')]
    .map(b => (b.dataset.name || '').trim()).filter(Boolean);

  const education = [...document.querySelectorAll('#rvEducation .rv-card')].map(c => ({
    institution: c.querySelector('.rv-edu-inst').value.trim(),
    area: c.querySelector('.rv-edu-area').value.trim(),
    studyType: c.querySelector('.rv-edu-type').value.trim(),
    startDate: c.querySelector('.rv-edu-start').value || "",
    endDate: c.querySelector('.rv-edu-end').value || ""
  }));

  const work = [...document.querySelectorAll('#rvExperience .rv-card')].map(c => {
    const current = c.querySelector('.rv-exp-current').checked;
    return {
      position: c.querySelector('.rv-exp-title').value.trim(),
      company: c.querySelector('.rv-exp-company').value.trim(),
      startDate: c.querySelector('.rv-exp-start').value || "",
      endDate: current ? "" : (c.querySelector('.rv-exp-end').value || ""),
      summary: c.querySelector('.rv-exp-desc').value.trim()
    };
  });

  const languages = [...document.querySelectorAll('#rvLanguages .rv-card')].map(c => ({
    language: c.querySelector('.rv-lang-name').value.trim(),
    fluency: c.querySelector('.rv-lang-level').value.trim()
  }));

  const base = (reviewModel && reviewModel.basics && typeof reviewModel.basics === "object")
    ? reviewModel.basics
    : {};
  return {
    profileUrl: reviewModel ? (reviewModel.profileUrl || "") : "",
    basics: {
      name: document.getElementById('rvName').value.trim().substring(0, 100),
      email: document.getElementById('rvEmail').value.trim(),
      location: document.getElementById('rvLocation').value.trim(),
      summary: base.summary || "",
      image: base.image || ""
    },
    skills,
    education,
    work,
    languages
  };
}

// Formdaki (HR’ın düzenlediği) alanları API saveCandidate payload’ına okur.
// Başlangıç tarihi olmayan işler ve kurumsuz eğitimler payload’a girmez.
// Kullanım: main.js (kaydet), scrape-review-panel.js (kaydet).
function collectPayloadFromForm() {
  const skills = [...document.querySelectorAll('#rvSkills .rv-badge')]
    .map(b => (b.dataset.name || '').trim()).filter(Boolean).map(name => ({ name }));

  const education = [...document.querySelectorAll('#rvEducation .rv-card')].map(c => ({
    institution: c.querySelector('.rv-edu-inst').value.trim(),
    area: c.querySelector('.rv-edu-area').value.trim(),
    studyType: c.querySelector('.rv-edu-type').value.trim(),
    startDate: c.querySelector('.rv-edu-start').value || null,
    endDate: c.querySelector('.rv-edu-end').value || null,
    score: ""
  })).filter(e => e.institution);

  const work = [...document.querySelectorAll('#rvExperience .rv-card')].map(c => {
    const current = c.querySelector('.rv-exp-current').checked;
    return {
      name: c.querySelector('.rv-exp-company').value.trim(),
      position: c.querySelector('.rv-exp-title').value.trim(),
      startDate: c.querySelector('.rv-exp-start').value || null,
      endDate: current ? null : (c.querySelector('.rv-exp-end').value || null),
      summary: c.querySelector('.rv-exp-desc').value.trim()
    };
    // Backend start_date zorunlu sayar; boş başlangıç kaydı çökertmemek için filtrelenir.
  }).filter(w => w.startDate && (w.name || w.position));

  const languages = [...document.querySelectorAll('#rvLanguages .rv-card')].map(c => ({
    language: c.querySelector('.rv-lang-name').value.trim(),
    fluency: c.querySelector('.rv-lang-level').value.trim()
  })).filter(l => l.language);

  const base = (reviewModel && reviewModel.basics && typeof reviewModel.basics === "object")
    ? reviewModel.basics
    : {};
  return {
    basics: {
      email: document.getElementById('rvEmail').value.trim(),
      name: document.getElementById('rvName').value.trim().substring(0, 100),
      summary: base.summary || "",
      image: base.image || "",
      profiles: [{ url: reviewModel ? (reviewModel.profileUrl || "") : "" }],
      location: { address: document.getElementById('rvLocation').value.trim(), city: "", country: "" }
    },
    skills,
    languages,
    education,
    work
  };
}

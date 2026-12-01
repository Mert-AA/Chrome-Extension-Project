// Teslim kabuğu: sol menü, Giriş / Tarama / İnceleme / Adaylar / Aday Formları /
// Pozisyonlar / Pozisyon Sayfası / Süreçler / Aday İş Akış sahneleri, senaryo iletişimi.
// Giriş dışındaki yenileme kutuları paneli openRefreshPanel ile açar.
// Kullanım: giris.html.

const loginFrame = document.getElementById("stage");
const taramaFrame = document.getElementById("taramaStage");
const incelemeFrame = document.getElementById("incelemeStage");
const adaylarFrame = document.getElementById("adaylarStage");
const formlarFrame = document.getElementById("formlarStage");
const pozisyonlarFrame = document.getElementById("pozisyonlarStage");
const pozisyonSayfasiFrame = document.getElementById("pozisyonSayfasiStage");
const sureclerFrame = document.getElementById("sureclerStage");
const adayIsAkisFrame = document.getElementById("adayIsAkisStage");
let jobPageKind = "req";
const rail = document.getElementById("handoverRail");
const railToggle = document.getElementById("railToggle");
const RAIL_KEY = "tt-handover-rail";

const LOGIN_LINK = {
  busy: ["jwt"],
  fail: ["jwt"],
  offline: ["jwt"],
  company: ["me"],
  meFail: ["me"],
  meAuth: ["me"],
  meDown: ["me"],
  reopenExpired: ["me"],
  reopenOffline: ["me"],
  success: ["jwt", "me"]
};

const INCELEME_LINK = {
  save: ["saveApi"],
  saveFail: ["saveApi"],
  saveAuth: ["saveApi"],
  saveExistsHold: ["saveApi"],
  saveExistsCancel: ["saveApi"],
  saveExistsGo: ["saveApi"]
};

const ADAYLAR_LINK = {
  loadOk: ["depotIndex"],
  refresh: ["depotIndex"],
  delDepotReturn: ["depotIndex"],
  depotDown: ["depotIndex"],
  loadFail: ["depotIndex"],
  listEmpty: ["depotIndex"],
  openCard: ["savedCandidate", "candidatePipeline"],
  openSent: ["savedCandidate", "candidatePipeline"],
  openDraftDepot: ["depotLookup"],
  openDraftAbsent: ["depotLookup"],
  rescan: ["depotLookup"],
  bulkScrape: ["depotLookup"],
  scrapeWarnBatch: ["depotLookup"],
  scrapeWarnBatchGo: ["depotLookup"],
  scrapeLookupDownHold: ["depotLookup"],
  scrapeLookupDown: ["depotLookup"],
  scrapeLookupDownGo: ["depotLookup"],
  scrapeBatchDrafts: ["depotLookup"],
  scrapeCheckDraft: ["depotLookup"],
  scrapeCheckDepotHold: ["depotLookup"],
  scrapeCheckDepotGo: ["depotLookup"],
  scrapeCheckLookupHold: ["depotLookup"],
  scrapeCheckLookupGo: ["depotLookup"],
  openCompany404: ["savedCandidate"],
  openAuth: ["savedCandidate"],
  openFormFail: ["savedCandidate"],
  openDraftAuth: ["depotLookup"],
  scrapeAuth: ["depotLookup"],
  authExpired: ["depotIndex"]
};

const TARAMA_LINK = {
  depotCancel: ["depot"],
  depotGo: ["depot"],
  depotHold: ["depot"],
  depotAuth: ["depot"],
  registered: ["depot"],
  registeredGo: ["depot"],
  saveOk: ["depot"],
  batchScrape: ["depot"],
  batchDepotHold: ["depot"],
  batchDepotCancel: ["depot"],
  batchDepotGo: ["depot"],
  batchDepotAuth: ["depot"],
  batchRegHold: ["depot"],
  batchRegCancel: ["depot"],
  batchRegGo: ["depot"]
};

const SAMPLE_URL = "https://www.linkedin.com/in/ornek";
const CSV_URLS = [
  "https://www.linkedin.com/in/ornek",
  "https://www.linkedin.com/in/demo-profil-1",
  "https://www.linkedin.com/in/demo-profil-2"
];
const REGISTERED_URLS = [
  "https://www.linkedin.com/in/sirkette-kayitli-1",
  "https://www.linkedin.com/in/sirkette-kayitli-2",
  "https://www.linkedin.com/in/sirkette-kayitli-3"
];

let currentView = "giris";
const pageMode = { giris: "senaryolar", tarama: "senaryolar", inceleme: "senaryolar", adaylar: "senaryolar", formlar: "senaryolar", pozisyonlar: "senaryolar", pozisyonSayfasi: "senaryolar", surecler: "senaryolar", adayIsAkis: "senaryolar" };

// JWT create adımını kart iletişimi için paketler.
// Kullanım: wireDocs (busy / fail / offline / company / meFail / meAuth / meDown / success).
function wireJwt(email, password, responseText) {
  return {
    method: "POST",
    path: "/api/jwt/create/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ email: email, password: password }, null, 2),
    response: responseText
  };
}

// /api/me/ adımını kart iletişimi için paketler.
// Kullanım: wireDocs (company / meFail / meAuth / meDown / success).
function wireMe(responseText) {
  return {
    method: "GET",
    path: "/api/me/",
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Access doğrulama. Kullanım: wireDocs (reopenExpired / reopenOffline).
function wireVerify(responseText) {
  return {
    method: "POST",
    path: "/api/jwt/verify/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ token: "<access>" }, null, 2),
    response: responseText
  };
}

// Refresh ile yeni access. Kullanım: wireDocs (meAuth / reopenExpired / depotAuth / batchDepotAuth / saveAuth / authExpired / openAuth / openDraftAuth / scrapeAuth; formlar saveAuth / pipeAuth / startAuth / activityAuth / undoAuth / draftSaveAuth / draftAbsentSaveAuth / fetchAuth).
function wireRefresh(responseText) {
  return {
    method: "POST",
    path: "/api/jwt/refresh/",
    request: "Content-Type: application/json\n\n" + JSON.stringify({ refresh: "<refresh>" }, null, 2),
    response: responseText
  };
}

// Depo lookup adımını kart iletişimi için paketler.
// Kullanım: wireDocs.
function wireLookup(urls, responseText) {
  return {
    method: "POST",
    path: "/api/saved_profile_urls/lookup/",
    request: "Authorization: Bearer <access>\nAccept: application/json\nContent-Type: application/json\n\n" +
      JSON.stringify({ urls: urls }, null, 2),
    response: responseText
  };
}

function lookupOk(urls, inDepot) {
  const results = (urls || []).map((url) => ({ url: url, in_depot: !!inDepot }));
  return "HTTP 200\n" + JSON.stringify({ results: results }, null, 2);
}

const LOOKUP_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Given token not valid for any token type",
  code: "token_not_valid",
  messages: [{
    token_class: "AccessToken",
    token_type: "access",
    message: "Token is invalid or expired"
  }]
}, null, 2) + "\nmessage yok. Refresh token varsa POST /api/jwt/refresh/.";
// Pozisyon ve süreç 401 refresh’i. Tarama cümlesi bu tellere yazılmaz.
// Kullanım: wireDocsIs (jobsAuth / jobsAddAuth / jobsDeleteAuth / procAuth / flowAuth / activityAuth / undoAuth).
const IS_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. Gövde okunur. AUTH_EXPIRED. Giriş açılır.";
const REFRESH_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Tarama başlamaz.";
const SAVE_REFRESH_FAIL = "HTTP !ok\nGövde okunmaz.\nAUTH_EXPIRED. Giriş açılır. Tam form gitmez.";
const DOWN_LOOKUP = "Yanıt yok. Ağ / sunucu hatası — popup null sayar.";
const JWT_OK = "HTTP 200\n" + JSON.stringify({ access: "access-token", refresh: "refresh-token" }, null, 2);
const LIST_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Liste çizilmez.";
const OPEN_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Form açılmaz.";
const DRAFT_LOOKUP_REFRESH_FAIL = "HTTP 401\n" + JSON.stringify({
  detail: "Token is invalid or expired",
  code: "token_not_valid"
}, null, 2) + "\nmessage yok. AUTH_EXPIRED. Giriş açılır. Kayıtlı olanı Getir açılmaz.";
// Form uçları IsAuthenticated. 401 SimpleJWT; AUTH_REQUIRED değil. message yok.
// Kullanım: wireDocsFormlar (saveAuth / pipeAuth / startAuth / activityAuth / undoAuth / draftSaveAuth / draftAbsentSaveAuth / fetchAuth).
const AUTH_401 = "HTTP 401\n" + JSON.stringify({
  detail: "Given token not valid for any token type",
  code: "token_not_valid",
  messages: [{
    token_class: "AccessToken",
    token_type: "access",
    message: "Token is invalid or expired"
  }]
}, null, 2);
const ME_OK = "HTTP 200\n" + JSON.stringify({
  user_id: 1,
  company_id: 1,
  company_name: "Company X"
}, null, 2);
const INDEX_OK = "HTTP 200\n" + JSON.stringify({
  urls: ["https://www.linkedin.com/in/demo-aday"],
  count: 1,
  application_urls: [],
  candidates: [{
    name: "Demo-Aday",
    linkedin_handle: "demo-aday",
    profile_url: "https://www.linkedin.com/in/demo-aday",
    has_applications: false,
    updated_at: "2026-09-24T00:00:00"
  }]
}, null, 2);
const SAVED_CANDIDATE_OK = "HTTP 200\n" + JSON.stringify({
  id: 1,
  review_model: {
    profileUrl: "https://www.linkedin.com/in/demo-aday",
    basics: { name: "Demo-Aday", email: "mert@test.com", location: "İstanbul", summary: "", image: "" },
    skills: ["JavaScript", "Python"],
    education: [{
      institution: "Örnek Üniversite",
      area: "Bilgisayar Mühendisliği",
      studyType: "Lisans",
      startDate: "2016-09-01",
      endDate: "2020-06-01"
    }],
    work: [{
      position: "Yazılım Geliştirici",
      company: "Örnek A.Ş.",
      startDate: "2021-01-01",
      endDate: "",
      summary: ""
    }],
    languages: [
      { language: "Türkçe", fluency: "Ana dil" },
      { language: "İngilizce", fluency: "İleri" }
    ]
  }
}, null, 2);
const DRAFT_DEPOT_URL = "https://www.linkedin.com/in/demo-kayit";
const DRAFT_ABSENT_URL = "https://www.linkedin.com/in/demo-taslak";
const PIPELINE_OK = "HTTP 200\n" + JSON.stringify({
  in_depot: true,
  candidate_id: 1,
  linkedin_handle: "demo-aday",
  profile_url: "https://www.linkedin.com/in/demo-aday",
  applications: [],
  available_jobs: [],
  activities: []
}, null, 2);

// Depo index GET adımını kart iletişimi için paketler.
// Kullanım: wireDocs (Adaylar load* / refresh).
function wireDepotIndex(responseText) {
  return {
    method: "GET",
    path: "/api/saved_profile_urls/",
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Şirket formu GET adımını kart iletişimi için paketler.
// Kullanım: wireDocs (openSent / openCompany404).
function wireSavedCandidate(url, responseText) {
  return {
    method: "GET",
    path: "/api/saved_candidate/?url=" + encodeURIComponent(url),
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Gönderilmiş kartın süreç GET adımını kart iletişimi için paketler.
// Asıl sıra: önce saved_candidate, sonra bu istek. Aktivite ve geri alma POST’undan sonra tablo da bu GET ile yenilenir.
// Kullanım: wireDocs (openSent); wirePipelineAfterSave; activityOk / undoOk / undoLast.
function wirePipeline(url, responseText) {
  return {
    method: "GET",
    path: "/api/candidate_pipeline/?url=" + encodeURIComponent(url),
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}
const SAVE_EXISTS_NAME = "Demo-Aday";
const SAVE_EXISTS_URL = "https://www.linkedin.com/in/demo-aday";
const SAVE_EXISTS = "HTTP 400\n" + JSON.stringify({
  error_code: "EMPLOYEE_EXISTS",
  message: "Bu profil bu şirkette zaten kayıtlı.",
  name: SAVE_EXISTS_NAME,
  full_name: SAVE_EXISTS_NAME,
  profile_url: SAVE_EXISTS_URL,
  profileUrl: SAVE_EXISTS_URL
}, null, 2);

const INCELEME_SAVE_CREATED = "HTTP 201\n" + JSON.stringify({
  status: "success",
  message: "Veri başarıyla kaydedildi!",
  replaced: 0,
  id: 3,
  linkedin_handle: "demo-taslak"
}, null, 2);

const INCELEME_SAVE_REPLACED = "HTTP 201\n" + JSON.stringify({
  status: "success",
  message: "Mevcut aday kaydı güncellendi.",
  replaced: 1,
  id: 1,
  linkedin_handle: "demo-aday"
}, null, 2);

// Gönderilmiş form kaydı: collectPayloadFromForm + override:true.
// Kullanım: wireDocsFormlar (saveOk / saveFail / saveAuth).
function wireFormSave(responseText, location) {
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({
        basics: {
          email: "mert@test.com",
          name: SAVE_EXISTS_NAME,
          summary: "",
          image: "",
          profiles: [{ url: SAVE_EXISTS_URL }],
          location: {
            address: location || "İstanbul / Kadıköy",
            city: "",
            country: ""
          }
        },
        skills: [{ name: "JavaScript" }, { name: "Python" }],
        languages: [
          { language: "Türkçe", fluency: "Ana dil" },
          { language: "İngilizce", fluency: "İleri" }
        ],
        education: [{
          institution: "Örnek Üniversite",
          area: "Bilgisayar Mühendisliği",
          studyType: "Lisans",
          startDate: "2016-09-01",
          endDate: "2020-06-01",
          score: ""
        }],
        work: [{
          name: "Örnek A.Ş.",
          position: "Yazılım Geliştirici",
          startDate: "2021-01-01",
          endDate: null,
          summary: ""
        }],
        override: true
      }, null, 2),
    response: responseText
  };
}

const FORM_SAVE_OK = "HTTP 201\n" + JSON.stringify({
  status: "success",
  message: "Mevcut aday kaydı güncellendi.",
  replaced: 1,
  id: 1,
  linkedin_handle: "demo-aday"
}, null, 2);

const DRAFT_EXISTS = "HTTP 400\n" + JSON.stringify({
  error_code: "EMPLOYEE_EXISTS",
  message: "Bu profil bu şirkette zaten kayıtlı.",
  name: "Demo-Kayit",
  full_name: "Demo-Kayit",
  profile_url: DRAFT_DEPOT_URL,
  profileUrl: DRAFT_DEPOT_URL
}, null, 2);

const DRAFT_SAVE_OK = "HTTP 201\n" + JSON.stringify({
  status: "success",
  message: "Mevcut aday kaydı güncellendi.",
  replaced: 1,
  id: 2,
  linkedin_handle: "demo-kayit"
}, null, 2);

const DRAFT_ABSENT_CHECK_OK = "HTTP 200\n" + JSON.stringify({ exists: false }, null, 2);

const DRAFT_ABSENT_SAVE_OK = "HTTP 201\n" + JSON.stringify({
  status: "success",
  message: "Veri başarıyla kaydedildi!",
  replaced: 0,
  id: 3,
  linkedin_handle: "demo-taslak"
}, null, 2);

const DRAFT_DEPOT_SAVED_OK = "HTTP 200\n" + JSON.stringify({
  id: 2,
  review_model: {
    profileUrl: DRAFT_DEPOT_URL,
    basics: { name: "Demo-Kayit", email: "demo-kayit@test.com", location: "İzmir", summary: "", image: "" },
    skills: ["Python", "SQL"],
    education: [{
      institution: "Ege Üniversitesi",
      area: "Yazılım Mühendisliği",
      studyType: "Lisans",
      startDate: "2017-09-01",
      endDate: "2021-06-01"
    }],
    work: [{
      position: "Veri Analisti",
      company: "Örnek Ltd.",
      startDate: "2022-02-01",
      endDate: "",
      summary: ""
    }],
    languages: [
      { language: "Türkçe", fluency: "Ana dil" },
      { language: "İngilizce", fluency: "Orta" }
    ]
  }
}, null, 2);

// Taslak kaydı öncesi yalnızca URL + check_only.
// Kullanım: wireDocsFormlar (draftSave*).
function wireFormDraftCheck(responseText) {
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ url: DRAFT_DEPOT_URL, check_only: true }, null, 2),
    response: responseText
  };
}

// Taslak / şirkette yok kaydı öncesi yalnızca URL + check_only.
// Kullanım: wireDocsFormlar (draftAbsentSave*).
function wireFormDraftAbsentCheck(responseText) {
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ url: DRAFT_ABSENT_URL, check_only: true }, null, 2),
    response: responseText
  };
}

// Taslak / şirkette yok ilk kayıt: collectPayloadFromForm + override:false.
// Kullanım: wireDocsFormlar (draftAbsentSave / draftAbsentSaveFail).
function wireFormDraftAbsentSave(responseText) {
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({
        basics: {
          email: "demo-taslak@test.com",
          name: "Demo-Taslak",
          summary: "",
          image: "",
          profiles: [{ url: DRAFT_ABSENT_URL }],
          location: { address: "Ankara", city: "", country: "" }
        },
        skills: [{ name: "İletişim" }, { name: "Excel" }],
        languages: [
          { language: "Türkçe", fluency: "Ana dil" },
          { language: "İngilizce", fluency: "Orta" }
        ],
        education: [{
          institution: "Ankara Üniversitesi",
          area: "İşletme",
          studyType: "Lisans",
          startDate: "2015-09-01",
          endDate: "2019-06-01",
          score: ""
        }],
        work: [{
          name: "Örnek Ltd.",
          position: "İK Uzmanı",
          startDate: "2020-03-01",
          endDate: null,
          summary: ""
        }],
        override: false
      }, null, 2),
    response: responseText
  };
}

// Taslak kaydı: collectPayloadFromForm + override (üzerine yaz true).
// Kullanım: wireDocsFormlar (draftSaveGo / draftSaveFail).
function wireFormDraftSave(override, responseText) {
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({
        basics: {
          email: "demo-kayit@test.com",
          name: "Demo-Kayit",
          summary: "",
          image: "",
          profiles: [{ url: DRAFT_DEPOT_URL }],
          location: { address: "İzmir", city: "", country: "" }
        },
        skills: [{ name: "Python" }, { name: "SQL" }],
        languages: [
          { language: "Türkçe", fluency: "Ana dil" },
          { language: "İngilizce", fluency: "Orta" }
        ],
        education: [{
          institution: "Ege Üniversitesi",
          area: "Yazılım Mühendisliği",
          studyType: "Lisans",
          startDate: "2017-09-01",
          endDate: "2021-06-01",
          score: ""
        }],
        work: [{
          name: "Örnek Ltd.",
          position: "Veri Analisti",
          startDate: "2022-02-01",
          endDate: null,
          summary: ""
        }],
        override: !!override
      }, null, 2),
    response: responseText
  };
}

// Taslak depoya yazılınca form açık kalır; süreç listesi bu GET ile gelir.
// Kullanım: wireDocsFormlar (draftSaveGo / draftAbsentSave / fetchOk).
function wirePipelineAfterSave(url, handle) {
  return wirePipeline(url, "HTTP 200\n" + JSON.stringify({
    in_depot: true,
    candidate_id: 2,
    linkedin_handle: handle,
    profile_url: url,
    applications: [],
    available_jobs: FORM_JOBS,
    activities: FORM_ACTIVITIES
  }, null, 2));
}
const FORM_JOBS = [
  { id: 11, title: "Yazılım Geliştirici" },
  { id: 12, title: "Ürün Yöneticisi" }
];
const FORM_ACTIVITIES = [
  { id: 21, name: "Ön eleme" },
  { id: 22, name: "Mülakat" },
  { id: 23, name: "Teklif" }
];
const FORM_APP_ROW = {
  id: 101,
  job_id: 11,
  job_title: "Yazılım Geliştirici",
  activity_id: 21,
  activity_name: "Ön eleme",
  used_activity_ids: [21],
  log_count: 1
};

// Backend _pipeline_state gövdesi. available_jobs alanı name değil title.
// Kullanım: wireDocsFormlar (pipeEmpty / startOk / startAssigned / activityOk / activityFail / undo*).
function formPipelineState(apps, jobs) {
  return {
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: "demo-aday",
    profile_url: SAVE_EXISTS_URL,
    applications: apps || [],
    available_jobs: jobs || [],
    activities: FORM_ACTIVITIES
  };
}

// Süreç başlat POST adımını kart iletişimi için paketler.
// Kullanım: wireDocs (startOk / startFail / startAssigned / startAuth).
function wireFormStart(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/start/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({
        url: SAVE_EXISTS_URL,
        job_id: 11,
        activity_id: 21
      }, null, 2),
    response: responseText
  };
}

// Aktivite güncelle POST adımını kart iletişimi için paketler.
// Kullanım: wireDocs (activityOk / activityFail / activityAuth).
function wireFormUpdate(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/applications/101/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ activity_id: 23 }, null, 2),
    response: responseText
  };
}

// Son adım geri al POST adımını kart iletişimi için paketler.
// Kullanım: wireDocs (undoOk / undoLast / undoFail / undoAuth).
function wireFormUndo(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/applications/101/undo/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json",
    response: responseText
  };
}

// İnceleme Kaydet öncesi yalnızca URL + check_only.
// Kullanım: wireDocs (save / saveFail / saveAuth / saveExists*).
function wireSaveEmployeeCheck(responseText, url) {
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ url: url || SAVE_EXISTS_URL, check_only: true }, null, 2),
    response: responseText
  };
}

// İnceleme Kaydet tam formu: collectPayloadFromForm + override.
// kind "absent" depoda olmayan sekmeyi (Demo-Taslak) kullanır.
// Kullanım: wireDocs (save / saveFail / saveExistsGo).
function wireSaveEmployee(override, responseText, kind) {
  const absent = kind === "absent";
  return {
    method: "POST",
    path: "/api/save_employee_data/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({
        basics: {
          email: absent ? "demo-taslak@test.com" : "mert@test.com",
          name: absent ? "Demo-Taslak" : SAVE_EXISTS_NAME,
          summary: "",
          image: "",
          profiles: [{ url: absent ? DRAFT_ABSENT_URL : SAVE_EXISTS_URL }],
          location: {
            address: absent ? "Ankara" : "İstanbul",
            city: "",
            country: ""
          }
        },
        skills: absent
          ? [{ name: "İletişim" }, { name: "Excel" }]
          : [{ name: "JavaScript" }, { name: "Python" }],
        languages: [
          { language: "Türkçe", fluency: "Ana dil" },
          { language: "İngilizce", fluency: absent ? "Orta" : "İleri" }
        ],
        education: [{
          institution: absent ? "Ankara Üniversitesi" : "Örnek Üniversite",
          area: absent ? "İşletme" : "Bilgisayar Mühendisliği",
          studyType: "Lisans",
          startDate: absent ? "2015-09-01" : "2016-09-01",
          endDate: absent ? "2019-06-01" : "2020-06-01",
          score: ""
        }],
        work: [{
          name: absent ? "Örnek Ltd." : "Örnek A.Ş.",
          position: absent ? "İK Uzmanı" : "Yazılım Geliştirici",
          startDate: absent ? "2020-03-01" : "2021-01-01",
          endDate: null,
          summary: ""
        }],
        override: !!override
      }, null, 2),
    response: responseText
  };
}

// Aday Formları kart telleri. Tarama’daki aynı adlı saveOk lookup’ı buraya girmez.
// Kullanım: wireDocs (view === formlar).
function wireDocsFormlar(topic) {
  const none = [];
  if (topic === "saveOk") return [wireFormSave(FORM_SAVE_OK)];
  if (topic === "saveFail") {
    return [wireFormSave("HTTP !ok\nmessage yok")];
  }
  if (topic === "saveAuth") {
    return [wireFormSave(AUTH_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "pipeEmpty") {
    return [wirePipeline(SAVE_EXISTS_URL, "HTTP 200\n" + JSON.stringify(formPipelineState([], FORM_JOBS), null, 2))];
  }
  if (topic === "pipeFail") {
    return [wirePipeline(SAVE_EXISTS_URL, "HTTP !ok\nmessage yok")];
  }
  if (topic === "pipeAuth") {
    return [wirePipeline(SAVE_EXISTS_URL, AUTH_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "startOk") {
    return [wireFormStart("HTTP 201\n" + JSON.stringify(formPipelineState(
      [FORM_APP_ROW],
      [{ id: 12, title: "Ürün Yöneticisi" }]
    ), null, 2))];
  }
  if (topic === "startFail") {
    return [wireFormStart("HTTP 400\n" + JSON.stringify({
      error_code: "INVALID_SELECTION",
      message: "İş ve aktivite seçilmeli."
    }, null, 2))];
  }
  if (topic === "startAssigned") {
    return [wireFormStart("HTTP 409\n" + JSON.stringify({
      error_code: "ALREADY_ASSIGNED",
      message: "Bu aday bu işe zaten atanmış."
    }, null, 2))];
  }
  if (topic === "startAuth") {
    return [wireFormStart(AUTH_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "activityOk") {
    const body = "HTTP 200\n" + JSON.stringify(formPipelineState(
      [{
        id: 101,
        job_id: 11,
        job_title: "Yazılım Geliştirici",
        activity_id: 23,
        activity_name: "Teklif",
        used_activity_ids: [21, 22, 23],
        log_count: 3
      }],
      [{ id: 12, title: "Ürün Yöneticisi" }]
    ), null, 2);
    return [wireFormUpdate(body), wirePipeline(SAVE_EXISTS_URL, body)];
  }
  if (topic === "activityFail") {
    return [wireFormUpdate("HTTP 404\n" + JSON.stringify({
      error_code: "NOT_FOUND",
      message: "İş akışı bulunamadı."
    }, null, 2))];
  }
  if (topic === "activityAuth") {
    return [wireFormUpdate(AUTH_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "undoOk" || topic === "undoLast") {
    const body = "HTTP 200\n" + JSON.stringify(formPipelineState(
      topic === "undoLast" ? [] : [FORM_APP_ROW],
      topic === "undoLast" ? FORM_JOBS : [{ id: 12, title: "Ürün Yöneticisi" }]
    ), null, 2);
    return [wireFormUndo(body), wirePipeline(SAVE_EXISTS_URL, body)];
  }
  if (topic === "undoFail") {
    return [wireFormUndo("HTTP 404\n" + JSON.stringify({
      error_code: "NOT_FOUND",
      message: "İş akışı bulunamadı."
    }, null, 2))];
  }
  if (topic === "undoAuth") {
    return [wireFormUndo(AUTH_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "draftSaveHold" || topic === "draftSaveCancel") {
    return [wireFormDraftCheck(DRAFT_EXISTS)];
  }
  if (topic === "draftSaveGo") {
    return [
      wireFormDraftCheck(DRAFT_EXISTS),
      wireFormDraftSave(true, DRAFT_SAVE_OK),
      wirePipelineAfterSave(DRAFT_DEPOT_URL, "demo-kayit")
    ];
  }
  if (topic === "draftSaveFail") {
    return [
      wireFormDraftCheck(DRAFT_EXISTS),
      wireFormDraftSave(true, "HTTP !ok\nmessage yok")
    ];
  }
  if (topic === "draftSaveAuth") {
    return [wireFormDraftCheck(AUTH_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "draftAbsentSave") {
    return [
      wireFormDraftAbsentCheck(DRAFT_ABSENT_CHECK_OK),
      wireFormDraftAbsentSave(DRAFT_ABSENT_SAVE_OK),
      wirePipelineAfterSave(DRAFT_ABSENT_URL, "demo-taslak")
    ];
  }
  if (topic === "draftAbsentSaveFail") {
    return [
      wireFormDraftAbsentCheck(DRAFT_ABSENT_CHECK_OK),
      wireFormDraftAbsentSave("HTTP !ok\nmessage yok")
    ];
  }
  if (topic === "draftAbsentSaveAuth") {
    return [wireFormDraftAbsentCheck(AUTH_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "fetchOk") {
    return [
      wireSavedCandidate(DRAFT_DEPOT_URL, DRAFT_DEPOT_SAVED_OK),
      wirePipelineAfterSave(DRAFT_DEPOT_URL, "demo-kayit")
    ];
  }
  if (topic === "fetchFail") {
    return [wireSavedCandidate(DRAFT_DEPOT_URL, "HTTP 404\n" + JSON.stringify({
      error_code: "NOT_FOUND",
      message: "Aday şirket deposunda bulunamadı."
    }, null, 2))];
  }
  if (topic === "fetchAuth") {
    return [wireSavedCandidate(DRAFT_DEPOT_URL, AUTH_401), wireRefresh(REFRESH_401)];
  }
  return none;
}

// Senaryo kartı için varsayılan giden / gelen (oynatılmadan genişletince).
// view: kartın bulunduğu teslim sayfası; formlar saveOk tarama lookup’ına düşmez.
// Pozisyonlar, Pozisyon Sayfası, Süreçler ve Aday İş Akış wireDocsIs’e gider.
// Kullanım: fillCardWire; bindScenarioWires; updateCardWire.
function wireDocs(topic, view) {
  const page = view || currentView;
  if (page === "formlar") return wireDocsFormlar(topic);
  if (page === "pozisyonlar" || page === "pozisyonSayfasi" || page === "surecler" || page === "adayIsAkis") {
    return wireDocsIs(topic);
  }
  const ok = { email: "ok@test.com", password: "1234" };
  const bad = { email: "wrong@example.com", password: "bad-pass" };
  const none = [];
  if (topic === "empty") return none;
  if (topic === "busy") {
    return [wireJwt(ok.email, ok.password, "Henüz yanıt yok — istek sürüyor.")];
  }
  if (topic === "fail") {
    return [wireJwt(bad.email, bad.password, "HTTP 400\n" + JSON.stringify({
      detail: "Giriş bilgileri hatalı."
    }, null, 2) + "\nPopup gövdeyi okumaz.")];
  }
  if (topic === "company") {
    return [
      wireJwt("nocompany@test.com", "1234", JWT_OK),
      wireMe("HTTP 403\n" + JSON.stringify({
        error_code: "COMPANY_REQUIRED",
        message: "Hesabınız bir şirkete bağlı değil."
      }, null, 2))
    ];
  }
  if (topic === "offline") {
    return [wireJwt("offline@test.com", "1234", "Yanıt yok. Ağ / sunucu hatası (fetch).")];
  }
  if (topic === "meFail") {
    return [
      wireJwt("mefail@test.com", "1234", JWT_OK),
      wireMe("HTTP !ok\nmessage yoksa popup “Oturum bilgisi alınamadı.” yazar.")
    ];
  }
  if (topic === "meAuth") {
    return [
      wireJwt(ok.email, ok.password, JWT_OK),
      wireMe("HTTP 401\n" + JSON.stringify({
        detail: "Given token not valid for any token type",
        code: "token_not_valid",
        messages: [{
          token_class: "AccessToken",
          token_type: "access",
          message: "Token is invalid or expired"
        }]
      }, null, 2) + "\nmessage yok."),
      wireRefresh("HTTP 401\n" + JSON.stringify({
        detail: "Token is invalid or expired",
        code: "token_not_valid"
      }, null, 2) + "\nmessage yok. Gövde okunur.")
    ];
  }
  if (topic === "meDown") {
    return [
      wireJwt(ok.email, ok.password, JWT_OK),
      wireMe("Yanıt yok. Ağ hatası (fetch). Token silinir.")
    ];
  }
  if (topic === "reopenExpired") {
    return [
      wireVerify("HTTP !ok\nGövde okunmaz."),
      wireRefresh("HTTP !ok\nGövde okunmaz.\n/api/me/ gitmez. Token silinir.")
    ];
  }
  if (topic === "reopenOffline") {
    return [wireVerify("Yanıt yok. Ağ veya 2,5 sn zaman aşımı. Token silinmez.")];
  }
  if (topic === "success") {
    return [
      wireJwt(ok.email, ok.password, JWT_OK),
      wireMe(ME_OK)
    ];
  }
  if (topic === "depotHold" || topic === "depotCancel") {
    return [wireLookup([SAMPLE_URL], DOWN_LOOKUP)];
  }
  if (topic === "depotAuth") {
    return [
      wireLookup([SAMPLE_URL], LOOKUP_401),
      wireRefresh(REFRESH_401)
    ];
  }
  if (topic === "depotGo") {
    return [wireLookup([SAMPLE_URL], DOWN_LOOKUP + "\nKullanıcı: Yine de tara.")];
  }
  if (topic === "registered" || topic === "registeredGo") {
    return [wireLookup([SAMPLE_URL], lookupOk([SAMPLE_URL], true))];
  }
  if (topic === "saveOk" || topic === "batchScrape") {
    const urls = topic === "batchScrape" ? CSV_URLS : [SAMPLE_URL];
    return [wireLookup(urls, lookupOk(urls, false))];
  }
  if (topic === "batchDepotHold" || topic === "batchDepotCancel") {
    return [wireLookup(CSV_URLS, DOWN_LOOKUP)];
  }
  if (topic === "batchDepotGo") {
    return [wireLookup(CSV_URLS, DOWN_LOOKUP + "\nKullanıcı: Yine de tara.")];
  }
  if (topic === "batchDepotAuth") {
    return [
      wireLookup(CSV_URLS, LOOKUP_401),
      wireRefresh(REFRESH_401)
    ];
  }
  if (topic === "batchRegHold" || topic === "batchRegCancel" || topic === "batchRegGo") {
    return [wireLookup(REGISTERED_URLS, lookupOk(REGISTERED_URLS, true))];
  }
  if (topic === "save") {
    return [
      wireSaveEmployeeCheck("HTTP 200\n" + JSON.stringify({ exists: false }, null, 2), DRAFT_ABSENT_URL),
      wireSaveEmployee(false, INCELEME_SAVE_CREATED, "absent")
    ];
  }
  if (topic === "saveFail") {
    return [
      wireSaveEmployeeCheck("HTTP 200\n" + JSON.stringify({ exists: false }, null, 2), DRAFT_ABSENT_URL),
      wireSaveEmployee(false, "HTTP !ok\nmessage yok", "absent")
    ];
  }
  if (topic === "saveAuth") {
    return [
      wireSaveEmployeeCheck(LOOKUP_401, DRAFT_ABSENT_URL),
      wireRefresh(SAVE_REFRESH_FAIL)
    ];
  }
  if (topic === "saveExistsHold" || topic === "saveExistsCancel") {
    return [wireSaveEmployeeCheck(SAVE_EXISTS)];
  }
  if (topic === "saveExistsGo") {
    return [
      wireSaveEmployeeCheck(SAVE_EXISTS),
      wireSaveEmployee(true, INCELEME_SAVE_REPLACED)
    ];
  }
  if (topic === "loadOk" || topic === "refresh" || topic === "listEmpty" || topic === "delDepotReturn") {
    return [wireDepotIndex(INDEX_OK)];
  }
  if (topic === "authExpired") {
    return [wireDepotIndex(LOOKUP_401), wireRefresh(LIST_REFRESH_FAIL)];
  }
  if (topic === "depotDown") {
    return [wireDepotIndex(DOWN_LOOKUP)];
  }
  if (topic === "loadFail") {
    return [wireDepotIndex("exception\nListe: “Adaylar yüklenemedi. Yenile’yi deneyin.”\nKapsül: “Adaylar yüklenemedi.”")];
  }
  if (topic === "openCard" || topic === "openSent") {
    return [
      wireSavedCandidate(SAVE_EXISTS_URL, SAVED_CANDIDATE_OK),
      wirePipeline(SAVE_EXISTS_URL, PIPELINE_OK)
    ];
  }
  if (topic === "openDraftDepot") {
    return [wireLookup([DRAFT_DEPOT_URL], lookupOk([DRAFT_DEPOT_URL], true))];
  }
  if (topic === "openDraftAbsent") {
    return [wireLookup([DRAFT_ABSENT_URL], lookupOk([DRAFT_ABSENT_URL], false))];
  }
  if (topic === "openDraftAuth") {
    return [wireLookup([DRAFT_ABSENT_URL], LOOKUP_401), wireRefresh(DRAFT_LOOKUP_REFRESH_FAIL)];
  }
  if (topic === "openCompany404") {
    return [wireSavedCandidate(SAVE_EXISTS_URL, "HTTP 404\n" + JSON.stringify({
      error_code: "NOT_FOUND",
      message: "Aday şirket deposunda bulunamadı."
    }, null, 2))];
  }
  if (topic === "openAuth") {
    return [wireSavedCandidate(SAVE_EXISTS_URL, LOOKUP_401), wireRefresh(OPEN_REFRESH_FAIL)];
  }
  if (topic === "openFormFail") {
    return [wireSavedCandidate(SAVE_EXISTS_URL, "HTTP 500\n" + JSON.stringify({
      message: "Aday formu alınamadı."
    }, null, 2))];
  }
  if (topic === "scrapeAuth") {
    return [wireLookup([SAVE_EXISTS_URL], LOOKUP_401), wireRefresh(REFRESH_401)];
  }
  if (topic === "rescan") {
    return [wireLookup([SAVE_EXISTS_URL], lookupOk([SAVE_EXISTS_URL], true))];
  }
  if (topic === "bulkScrape") {
    const urls = [SAVE_EXISTS_URL, "https://www.linkedin.com/in/demo-taslak"];
    return [wireLookup(urls, "HTTP 200\n" + JSON.stringify({
      results: [
        { url: urls[0], in_depot: true },
        { url: urls[1], in_depot: false }
      ]
    }, null, 2))];
  }
  return none;
}

// Sol menüyü açar / kapatır; tercihi saklar.
// Kullanım: railToggle; ilk yükleme.
function setRailOpen(open) {
  if (!rail || !railToggle) return;
  rail.classList.toggle("is-closed", !open);
  railToggle.setAttribute("aria-expanded", open ? "true" : "false");
  railToggle.title = open ? "Paneli kapat" : "Paneli aç";
  try {
    localStorage.setItem(RAIL_KEY, open ? "1" : "0");
  } catch (_) { /* file:// */ }
}

// Sol menüden teslim sayfasını açar; diğer görünümleri gizler.
// Kullanım: nav tık; hash; ilk yükleme.
function showView(id) {
  currentView = id;
  document.querySelectorAll(".handover-view").forEach((el) => {
    el.hidden = el.getAttribute("data-view") !== id;
  });
  document.querySelectorAll(".rail-nav button").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-view") === id);
  });
  if (id === "giris" && loginFrame && loginFrame.contentWindow) {
    loginFrame.contentWindow.postMessage({ source: "tt-login-report", type: "reset" }, "*");
  }
  if (id === "tarama" && taramaFrame && taramaFrame.contentWindow) {
    taramaFrame.contentWindow.postMessage({ source: "tt-tarama-report", type: "reset" }, "*");
  }
  if (id === "inceleme" && incelemeFrame && incelemeFrame.contentWindow) {
    incelemeFrame.contentWindow.postMessage({ source: "tt-inceleme-report", type: "reset" }, "*");
  }
  if (id === "adaylar" && adaylarFrame && adaylarFrame.contentWindow) {
    adaylarFrame.contentWindow.postMessage({ source: "tt-adaylar-report", type: "reset" }, "*");
  }
  if (id === "formlar" && formlarFrame && formlarFrame.contentWindow) {
    formlarFrame.contentWindow.postMessage({ source: "tt-form-report", type: "reset" }, "*");
  }
  applyPageMode(pageMode[id] || "senaryolar");
  try {
    history.replaceState(null, "", "#" + id);
  } catch (_) { /* file:// */ }
}

// Sekmede Senaryolar / İstekler / İletişim Haritası bölümünü açar.
// Kullanım: page-modes tık; showView.
function applyPageMode(mode) {
  pageMode[currentView] = mode;
  const view = document.querySelector('.handover-view[data-view="' + currentView + '"]');
  if (!view) return;
  view.querySelectorAll(".page-modes button").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-mode") === mode);
  });
  view.querySelectorAll(".report-senaryolar").forEach((el) => {
    el.hidden = mode !== "senaryolar";
  });
  view.querySelectorAll(".report-istekler").forEach((el) => {
    el.hidden = mode !== "istekler";
  });
  view.querySelectorAll(".report-harita").forEach((el) => {
    el.hidden = mode !== "harita";
  });
  const page = view.querySelector(".page");
  if (page) page.classList.toggle("is-map", mode === "harita");
  if (mode === "harita") {
    if (currentView === "giris" && loginFrame && loginFrame.contentWindow) {
      loginFrame.contentWindow.postMessage({ source: "tt-login-report", type: "ring", id: "loginBtn" }, "*");
    }
    if (currentView === "tarama" && taramaFrame && taramaFrame.contentWindow) {
      taramaFrame.contentWindow.postMessage({ source: "tt-tarama-report", type: "ring", id: "saveDbBtn" }, "*");
    }
    if (currentView === "inceleme" && incelemeFrame && incelemeFrame.contentWindow) {
      incelemeFrame.contentWindow.postMessage({ source: "tt-inceleme-report", type: "ring", id: "srSaveBtn" }, "*");
    }
    if (currentView === "adaylar" && adaylarFrame && adaylarFrame.contentWindow) {
      adaylarFrame.contentWindow.postMessage({ source: "tt-adaylar-report", type: "ring", id: "historyRefreshBtn" }, "*");
    }
    if (currentView === "formlar" && formlarFrame && formlarFrame.contentWindow) {
      formlarFrame.contentWindow.postMessage({ source: "tt-form-report", type: "ring", id: "rvSaveBtn" }, "*");
    }
  }
}

// Aktif sayfanın rapor kartını yakar; bağlı İstekler kartını da işaretler.
// Sahne tıklaması burayı çağırmaz. Kullanım: play; kart tıklanınca.
function highlight(topic) {
  const view = document.querySelector('.handover-view[data-view="' + currentView + '"]');
  if (!view) return;
  const map = currentView === "tarama" ? TARAMA_LINK
    : (currentView === "inceleme" ? INCELEME_LINK
      : (currentView === "adaylar" ? ADAYLAR_LINK
        : (currentView === "formlar" ? {} : LOGIN_LINK)));
  const extras = map[topic] || [];
  const ids = [topic].concat(extras);
  if (currentView === "formlar") {
    const kind = formKindOf(topic);
    if (ids.indexOf(kind) === -1) ids.push(kind);
  }
  view.querySelectorAll(".topic").forEach((el) => {
    el.classList.toggle("is-lit", ids.indexOf(el.dataset.topic) !== -1);
  });
  const card = view.querySelector('.topic[data-topic="' + topic + '"]');
  if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// Senaryo kartındaki iletişim kutusunu adımlarla doldurur.
// Kullanım: bindScenarioWires; iframe wire.
function fillCardWire(card, steps) {
  const box = card && card.querySelector(".topic-wire");
  if (!box) return;
  box.innerHTML = "";
  if (!steps || !steps.length) {
    const p = document.createElement("p");
    p.className = "wire-empty";
    p.textContent = "Sunucuya istek gitmez.";
    box.appendChild(p);
    return;
  }
  steps.forEach((step) => {
    const art = document.createElement("article");
    art.className = "wire-step";
    const title = document.createElement("h3");
    title.textContent = (step.method || "") + " " + (step.path || "");
    const reqL = document.createElement("p");
    reqL.className = "wire-label";
    reqL.textContent = "Popup gönderir";
    const req = document.createElement("pre");
    req.textContent = step.request || "";
    const resL = document.createElement("p");
    resL.className = "wire-label";
    resL.textContent = "Yanıt";
    const res = document.createElement("pre");
    res.textContent = step.response || "";
    art.appendChild(title);
    art.appendChild(reqL);
    art.appendChild(req);
    art.appendChild(resL);
    art.appendChild(res);
    box.appendChild(art);
  });
}

// Yalnızca backend isteği olan senaryo kartlarına alt ok ekler.
// Kullanım: ilk yükleme.
function bindScenarioWires() {
  document.querySelectorAll(".topic[data-topic]").forEach((card) => {
    if (!card.querySelector("[data-play]")) return;
    if (card.querySelector(".topic-expand")) return;
    const topic = card.dataset.topic;
    const viewEl = card.closest("[data-view]");
    const docs = wireDocs(topic, viewEl ? viewEl.getAttribute("data-view") : "");
    if (!docs.length) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "topic-expand";
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = "<span>Backend iletişimi</span><span class=\"topic-chev\" aria-hidden=\"true\">▾</span>";
    const box = document.createElement("div");
    box.className = "topic-wire";
    card.appendChild(btn);
    card.appendChild(box);
    fillCardWire(card, docs);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = !card.classList.contains("is-open");
      card.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });
}

// Kartın iletişim içeriğini günceller; kutuyu açmaz.
// wireDocs varsa oynat onu değiştirmez.
// Kullanım: iframe wire.
function updateCardWire(topic, steps) {
  const view = document.querySelector('.handover-view[data-view="' + currentView + '"]');
  const card = view && view.querySelector('.topic[data-topic="' + topic + '"]');
  if (!card || !card.querySelector(".topic-expand")) return;
  const docs = wireDocs(topic, currentView);
  fillCardWire(card, docs.length ? docs : steps);
}

// Aday Formları türünü çözer. Gönderildi alt senaryoları sent’te kalır.
// Kullanım: setFormKindUi; highlight.
function formKindOf(topic) {
  if (topic === "draftAbsent" || (topic && topic.indexOf("draftAbsentSave") === 0)) return "draftAbsent";
  if (topic === "draftDepot" || (topic && topic.indexOf("draftSave") === 0) || (topic && topic.indexOf("fetch") === 0)) {
    return "draftDepot";
  }
  return "sent";
}

// Pozisyon sayfası gereklilik düğmesini yakar ve sahneye türü yollar.
// Kullanım: data-job-kind tık.
function setJobPageKind(kind) {
  jobPageKind = kind === "none" ? "none" : "req";
  document.querySelectorAll("[data-job-kind]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-job-kind") === jobPageKind);
  });
  if (pozisyonSayfasiFrame && pozisyonSayfasiFrame.contentWindow) {
    pozisyonSayfasiFrame.contentWindow.postMessage({
      source: "tt-pozisyon-sayfasi-report",
      type: "kind",
      kind: jobPageKind
    }, "*");
  }
}

// Aday Formları tür düğmelerini yakar.
// Kullanım: play; form-kind tık; sahne topic.
function setFormKindUi(kind) {
  const next = formKindOf(kind);
  document.querySelectorAll("[data-form-kind]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.getAttribute("data-form-kind") === next);
  });
}

// Pozisyonlar, Pozisyon Sayfası, Süreçler ve Aday İş Akış kart telleri.
// Sahne oynatmaz; Backend iletişimi bu metinlerden dolar.
// Kullanım: wireDocs (pozisyonlar / pozisyonSayfasi / surecler / adayIsAkis).
function wireDocsIs(topic) {
  const jobsOk = "HTTP 200\n" + JSON.stringify({
    jobs: [{
      id: 12,
      title: "Ürün Yöneticisi",
      application_count: 0,
      has_requirements: false,
      can_delete: true,
      delete_reason_code: null,
      delete_reason: ""
    }],
    count: 1
  }, null, 2);
  const detailOk = "HTTP 200\n" + JSON.stringify({
    id: 11,
    title: "Yazılım Geliştirici",
    application_count: 1,
    has_requirements: true,
    requirements: {
      skills_mode: "and",
      skills: ["JavaScript"],
      education: [],
      work: [],
      location: "",
      languages: []
    },
    applications: [{
      id: 101,
      candidate_id: 1,
      candidate_name: "Demo-Aday",
      linkedin_handle: "demo-aday",
      profile_url: SAVE_EXISTS_URL,
      activity_id: 22,
      activity_name: "Mülakat"
    }],
    available_candidates: [{
      id: 2,
      name: "Demo-Taslak",
      linkedin_handle: "demo-taslak",
      profile_url: DRAFT_ABSENT_URL,
      updated_at: "2026-09-24T00:00:00",
      matches_requirements: false
    }],
    activities: FORM_ACTIVITIES
  }, null, 2);
  const procOk = "HTTP 200\n" + JSON.stringify({
    candidates: [{
      id: 1,
      name: "Demo-Aday",
      linkedin_handle: "demo-aday",
      profile_url: SAVE_EXISTS_URL,
      application_count: 1,
      last_job_title: "Yazılım Geliştirici",
      last_activity_name: "Mülakat",
      last_changed_at: "2026-09-18T14:30:00"
    }],
    count: 1
  }, null, 2);
  const ledgerOk = "HTTP 200\n" + JSON.stringify({
    candidate_id: 1,
    name: "Demo-Aday",
    linkedin_handle: "demo-aday",
    profile_url: SAVE_EXISTS_URL,
    activities: FORM_ACTIVITIES,
    applications: [{
      id: 101,
      job_id: 11,
      job_title: "Yazılım Geliştirici",
      activity_id: 22,
      activity_name: "Mülakat",
      used_activity_ids: [21, 22],
      logs: [{
        id: 2,
        activity_id: 22,
        activity_name: "Mülakat",
        changed_at: "2026-09-18T14:30:00"
      }]
    }]
  }, null, 2);
  const flowUpdated = "HTTP 200\n" + JSON.stringify({
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: "demo-aday",
    profile_url: SAVE_EXISTS_URL,
    applications: [{
      id: 101,
      job_id: 11,
      job_title: "Yazılım Geliştirici",
      activity_id: 23,
      activity_name: "Teklif",
      used_activity_ids: [21, 22, 23],
      log_count: 3
    }],
    available_jobs: [{ id: 12, title: "Ürün Yöneticisi" }],
    activities: FORM_ACTIVITIES
  }, null, 2);
  const flowAfterUndo = "HTTP 200\n" + JSON.stringify({
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: "demo-aday",
    profile_url: SAVE_EXISTS_URL,
    applications: [FORM_APP_ROW],
    available_jobs: [{ id: 12, title: "Ürün Yöneticisi" }],
    activities: FORM_ACTIVITIES
  }, null, 2);
  const flowSoleUndo = "HTTP 200\n" + JSON.stringify({
    in_depot: true,
    candidate_id: 1,
    linkedin_handle: "demo-aday",
    profile_url: SAVE_EXISTS_URL,
    applications: [],
    available_jobs: FORM_JOBS,
    activities: FORM_ACTIVITIES
  }, null, 2);
  if (topic === "jobsLoad") {
    return [wireJobsList(jobsOk + "\ntitle kart adı. id “ID n”. application_count rozet. has_requirements “Gereklilik”. can_delete çöp. delete_reason hover. delete_reason_code okunmaz.")];
  }
  if (topic === "jobsEmpty") return [wireJobsList("HTTP 200\n" + JSON.stringify({ jobs: [], count: 0 }, null, 2))];
  if (topic === "jobsFail") return [wireJobsList("HTTP !ok\nnull\nListe ve kapsül: “Pozisyonlar yüklenemedi. Yenile’yi deneyin.”")];
  if (topic === "jobsAuth") return [wireJobsList(AUTH_401), wireRefresh(IS_REFRESH_FAIL + " Liste çizilmez.")];
  if (topic === "jobsAdd") {
    return [
      wireJobsCreate("HTTP 201\n" + JSON.stringify({
        id: 13,
        title: "Yeni Pozisyon",
        application_count: 0,
        has_requirements: false,
        can_delete: true,
        delete_reason_code: null,
        delete_reason: ""
      }, null, 2) + "\nPopup yalnız id ile sayfayı açar. Diğer alanlar boyanmaz."),
      wireJobDetail("HTTP 200\nPozisyon sayfası açılır. Gövde Pozisyon sayfası haritasındadır.")
    ];
  }
  if (topic === "jobsAddAuth") return [wireJobsCreate(AUTH_401), wireRefresh(IS_REFRESH_FAIL + " Pozisyon eklenmez.")];
  if (topic === "jobsDelete") {
    return [wireJobsDelete("HTTP 200\n" + JSON.stringify({ ok: true }, null, 2) + "\nBildirim “Pozisyon silindi.” Ardından liste GET.\n409 HAS_APPLICATIONS ve 403 NOT_OWNER normal tıklamada gitmez. Hover, GET delete_reason.")];
  }
  if (topic === "jobsDeleteAuth") return [wireJobsDelete(AUTH_401), wireRefresh(IS_REFRESH_FAIL + " Pozisyon silinmez.")];
  if (topic === "jobDetail") return [wireJobDetail(detailOk)];
  if (topic === "jobMissing") {
    return [wireJobDetail("HTTP 404\n" + JSON.stringify({ error_code: "NOT_FOUND", message: "Pozisyon bulunamadı." }, null, 2))];
  }
  if (topic === "jobReq") return [wireJobPatch(detailOk + "\nİkinci GET yok. Bildirim: “Gereklilikler kaydedildi.”")];
  if (topic === "jobReqMatch") return [wireJobPatch(detailOk + "\nmatches_requirements listeyi süzer.")];
  if (topic === "jobAssign") {
    return [wireJobAssign("HTTP 201\n" + detailOk.replace(/^HTTP 200\n/, "") + "\nYeni satır applications’a girer, available_candidates’tan çıkar. İkinci GET yok.")];
  }
  if (topic === "jobApp") {
    return [wireLedger(ledgerOk + "\nPanel başlığı karttaki candidate_name. Defterdeki name başlığa yazılmaz.")];
  }
  const ledgerAfterUpdate = "HTTP 200\n" + JSON.stringify({
    candidate_id: 1,
    name: "Demo-Aday",
    linkedin_handle: "demo-aday",
    profile_url: SAVE_EXISTS_URL,
    activities: FORM_ACTIVITIES,
    applications: [{
      id: 101,
      job_id: 11,
      job_title: "Yazılım Geliştirici",
      activity_id: 23,
      activity_name: "Teklif",
      used_activity_ids: [21, 22, 23],
      logs: [{
        id: 3,
        activity_id: 23,
        activity_name: "Teklif",
        changed_at: "2026-09-27T12:00:00"
      }]
    }]
  }, null, 2);
  const detailAfterUpdate = "HTTP 200\n" + JSON.stringify({
    id: 11,
    title: "Yazılım Geliştirici",
    application_count: 1,
    has_requirements: true,
    applications: [{
      id: 101,
      candidate_id: 1,
      candidate_name: "Demo-Aday",
      linkedin_handle: "demo-aday",
      profile_url: SAVE_EXISTS_URL,
      activity_id: 23,
      activity_name: "Teklif"
    }]
  }, null, 2) + "\nSessiz yenileme. Rozet activity_name. Kapsül yazılmaz. 404 “Pozisyon bulunamadı.” ve yenilenemeyen 401 rozeti değiştirmez.";
  const ledgerAfterUndo = "HTTP 200\n" + JSON.stringify({
    candidate_id: 1,
    name: "Demo-Aday",
    linkedin_handle: "demo-aday",
    profile_url: SAVE_EXISTS_URL,
    activities: FORM_ACTIVITIES,
    applications: [{
      id: 101,
      job_id: 11,
      job_title: "Yazılım Geliştirici",
      activity_id: 21,
      activity_name: "Ön eleme",
      used_activity_ids: [21],
      logs: [{
        id: 1,
        activity_id: 21,
        activity_name: "Ön eleme",
        changed_at: "2026-09-12T09:00:00"
      }]
    }]
  }, null, 2);
  const detailAfterUndo = "HTTP 200\n" + JSON.stringify({
    id: 11,
    title: "Yazılım Geliştirici",
    application_count: 1,
    has_requirements: true,
    applications: [{
      id: 101,
      candidate_name: "Demo-Aday",
      linkedin_handle: "demo-aday",
      activity_id: 21,
      activity_name: "Ön eleme"
    }]
  }, null, 2) + "\nSessiz yenileme. Kart applications listesinden çizilir. 404 ve yenilenemeyen 401 kartı değiştirmez.";
  if (topic === "jobActivity") {
    return [
      wireActivity(flowUpdated + "\nPopup bu gövdeyi boyamaz. Bildirim: “İş akışı güncellendi.”"),
      wireLedger(ledgerAfterUpdate + "\n400 MISSING_HANDLE, 404 NOT_FOUND veya NO_APPLICATIONS: panel kapanır, bildirim basılmaz. 401’de refresh."),
      wireJobDetail(detailAfterUpdate)
    ];
  }
  if (topic === "jobUndo") {
    return [
      wireUndo(flowAfterUndo + "\nPopup bu gövdeyi boyamaz. Bildirim: “Son adım geri alındı.” Onay metni defter logs uzunluğundandır."),
      wireLedger(ledgerAfterUndo + "\nBaşvuru id defterde yoksa panel kapanır. 400/404 bildirim basılmaz. 401’de refresh."),
      wireJobDetail(detailAfterUndo)
    ];
  }
  if (topic === "jobCandReview") {
    return [
      {
        method: "GET",
        path: "/api/saved_candidate/?url=" + encodeURIComponent(DRAFT_ABSENT_URL),
        request: "Authorization: Bearer <access>\nAccept: application/json",
        response: "HTTP 200\n" + JSON.stringify({
          review_model: {
            profileUrl: DRAFT_ABSENT_URL,
            basics: { name: "Demo-Taslak", email: "demo-taslak@test.com", location: "Ankara", summary: "", image: "" },
            skills: ["İletişim", "Excel"],
            education: [{
              institution: "Ankara Üniversitesi",
              area: "İşletme",
              studyType: "Lisans",
              startDate: "2015-09-01",
              endDate: "2019-06-01"
            }],
            work: [{
              position: "İK Uzmanı",
              company: "Örnek Ltd.",
              startDate: "2020-03-01",
              endDate: "",
              summary: ""
            }],
            languages: [
              { language: "Türkçe", fluency: "Ana dil" },
              { language: "İngilizce", fluency: "Orta" }
            ]
          }
        }, null, 2) + "\nAd basics.name. Panel başlığı da odur. summary formda ayrı kutu değildir."
      },
      {
        method: "GET",
        path: "/api/candidate_pipeline/?url=" + encodeURIComponent(DRAFT_ABSENT_URL),
        request: "Authorization: Bearer <access>\nAccept: application/json",
        response: "HTTP 200\n" + JSON.stringify({
          in_depot: true,
          applications: [{ id: 101, job_title: "Yazılım Geliştirici", activity_name: "Mülakat" }]
        }, null, 2) + "\nTabloda job_title ve activity_name. Başlat ve Güncelle gizlidir. Pozisyon rozeti değişmez."
      }
    ];
  }
  if (topic === "procLoad") {
    return [wireProcList(procOk + "\nname kart adı. linkedin_handle alt satır ve defter anahtarı. application_count “N iş”. id, profile_url, last_job_title, last_activity_name, last_changed_at listede okunmaz.")];
  }
  if (topic === "procFail") {
    return [wireProcList("HTTP !ok\nnull\n403 de bu kol.\nListe: “Süreçler yüklenemedi. Yenile’yi deneyin.”\nKapsül: “Süreçler yüklenemedi.”")];
  }
  if (topic === "procAuth") return [wireProcList(AUTH_401), wireRefresh(IS_REFRESH_FAIL + " Liste çizilmez.")];
  if (topic === "flowAuth") return [wireLedger(AUTH_401), wireRefresh(IS_REFRESH_FAIL + " Defter açılmaz.")];
  if (topic === "ledgerOk") {
    return [wireLedger(ledgerOk + "\nname sayfa başlığı; yoksa linkedin_handle. job_title iş. logs changed_at ve activity_name. Son logs id Geri al. activities liste. used_activity_ids geçilmiş. candidate_id ve profile_url boyanmaz.")];
  }
  if (topic === "ledgerNone") {
    return [wireLedger("HTTP 404\n" + JSON.stringify({ error_code: "NO_APPLICATIONS", message: "Bu adayın iş akışı yok." }, null, 2) + "\nListe: “Süreç yüklenemedi.” Kapsül message.")];
  }
  if (topic === "activityOk") {
    return [
      wireActivity(flowUpdated + "\nİş akışı güncellendi."),
      wireLedger("HTTP 200\nDefter yeniden çizilir.")
    ];
  }
  if (topic === "activityFail") {
    return [wireActivity("HTTP 404\n" + JSON.stringify({
      error_code: "NOT_FOUND",
      message: "İş akışı bulunamadı."
    }, null, 2) + "\nBildirim message. Aktivite yazılmaz. Defter yenilenmez.")];
  }
  if (topic === "activityAuth") return [wireActivity(AUTH_401), wireRefresh(IS_REFRESH_FAIL + " Aktivite yazılmaz.")];
  if (topic === "undoOk") {
    return [
      wireUndo(flowAfterUndo + "\nSon adım geri alındı."),
      wireLedger("HTTP 200\nDefter yeniden çizilir.")
    ];
  }
  if (topic === "undoSole") {
    return [
      wireUndo(flowSoleUndo + "\nSon adım geri alındı. Tek log vardı; başvuru applications listesinden kalktı."),
      wireLedger("HTTP 200\nDefterde bu iş kalmaz.")
    ];
  }
  if (topic === "undoFail") return [wireUndo("HTTP !ok\nBildirim message veya “Son adım geri alınamadı.” Adım durur.")];
  if (topic === "undoAuth") return [wireUndo(AUTH_401), wireRefresh(IS_REFRESH_FAIL + " Adım geri alınmaz.")];
  return [];
}

// Pozisyon listesi GET adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (jobsLoad / jobsEmpty / jobsFail / jobsAuth).
function wireJobsList(responseText) {
  return {
    method: "GET",
    path: "/api/jobs/",
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Pozisyon ekleme POST adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (jobsAdd / jobsAddAuth).
function wireJobsCreate(responseText) {
  return {
    method: "POST",
    path: "/api/jobs/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({
        title: "Yeni Pozisyon",
        requirements: {
          skills_mode: "and",
          skills: [],
          education: [],
          work: [],
          location: "",
          languages: []
        }
      }, null, 2),
    response: responseText
  };
}

// Pozisyon silme DELETE adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (jobsDelete / jobsDeleteAuth).
function wireJobsDelete(responseText) {
  return {
    method: "DELETE",
    path: "/api/jobs/12/",
    request: "Authorization: Bearer <access>",
    response: responseText
  };
}

// Pozisyon detayı GET adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (jobDetail / jobMissing).
function wireJobDetail(responseText) {
  return {
    method: "GET",
    path: "/api/jobs/11/",
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Gereklilik PATCH adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (jobReq / jobReqMatch).
function wireJobPatch(responseText) {
  return {
    method: "PATCH",
    path: "/api/jobs/11/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({
        requirements: {
          skills_mode: "and",
          skills: ["JavaScript"],
          education: [],
          work: [],
          location: "",
          languages: []
        }
      }, null, 2),
    response: responseText
  };
}

// Aday atama POST adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (jobAssign).
function wireJobAssign(responseText) {
  return {
    method: "POST",
    path: "/api/jobs/11/assign/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ assignments: [{ handle: "demo-taslak", activity_id: 21 }] }, null, 2),
    response: responseText
  };
}

// Süreç listesi GET adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (procLoad / procFail / procAuth).
function wireProcList(responseText) {
  return {
    method: "GET",
    path: "/api/pipeline/candidates/",
    request: "Authorization: Bearer <access>\nAccept: application/json",
    response: responseText
  };
}

// Aday defteri POST adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (ledgerOk / ledgerNone / flowAuth / jobApp / jobActivity / jobUndo).
function wireLedger(responseText) {
  return {
    method: "POST",
    path: "/api/pipeline/ledger/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ handle: "demo-aday" }, null, 2),
    response: responseText
  };
}

// Aktivite güncelleme POST adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (activityOk / activityFail / activityAuth / jobActivity).
function wireActivity(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/applications/101/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json\n\n" +
      JSON.stringify({ activity_id: 23 }, null, 2),
    response: responseText
  };
}

// Son adım geri alma POST adımını kart iletişimi için paketler.
// Kullanım: wireDocsIs (undoOk / undoSole / undoFail / undoAuth / jobUndo).
function wireUndo(responseText) {
  return {
    method: "POST",
    path: "/api/candidate_pipeline/applications/101/undo/",
    request: "Authorization: Bearer <access>\nContent-Type: application/json",
    response: responseText
  };
}

// Aktif sahneye oynat mesajı gönderir. Sahne önce kendini sıfırlar, sonra senaryoyu kurar.
// Kullanım: .play düğmeleri.
function play(topic) {
  highlight(topic);
  if (currentView === "pozisyonlar" && pozisyonlarFrame && pozisyonlarFrame.contentWindow) {
    pozisyonlarFrame.contentWindow.postMessage({ source: "tt-pozisyonlar-report", type: "play", topic: topic }, "*");
    return;
  }
  if (currentView === "pozisyonSayfasi" && pozisyonSayfasiFrame && pozisyonSayfasiFrame.contentWindow) {
    pozisyonSayfasiFrame.contentWindow.postMessage({ source: "tt-pozisyon-sayfasi-report", type: "play", topic: topic }, "*");
    return;
  }
  if (currentView === "surecler" && sureclerFrame && sureclerFrame.contentWindow) {
    sureclerFrame.contentWindow.postMessage({ source: "tt-surecler-report", type: "play", topic: topic }, "*");
    return;
  }
  if (currentView === "adayIsAkis" && adayIsAkisFrame && adayIsAkisFrame.contentWindow) {
    adayIsAkisFrame.contentWindow.postMessage({ source: "tt-aday-is-akis-report", type: "play", topic: topic }, "*");
    return;
  }
  if (currentView === "formlar") setFormKindUi(topic);
  if (currentView === "tarama" && taramaFrame && taramaFrame.contentWindow) {
    taramaFrame.contentWindow.postMessage({ source: "tt-tarama-report", type: "play", topic: topic }, "*");
    return;
  }
  if (currentView === "inceleme" && incelemeFrame && incelemeFrame.contentWindow) {
    incelemeFrame.contentWindow.postMessage({ source: "tt-inceleme-report", type: "play", topic: topic }, "*");
    return;
  }
  if (currentView === "adaylar" && adaylarFrame && adaylarFrame.contentWindow) {
    adaylarFrame.contentWindow.postMessage({ source: "tt-adaylar-report", type: "play", topic: topic }, "*");
    return;
  }
  if (currentView === "formlar" && formlarFrame && formlarFrame.contentWindow) {
    formlarFrame.contentWindow.postMessage({ source: "tt-form-report", type: "play", topic: topic }, "*");
    return;
  }
  if (loginFrame && loginFrame.contentWindow) {
    loginFrame.contentWindow.postMessage({ source: "tt-login-report", type: "play", topic: topic }, "*");
  }
}

// Giriş iframe yüksekliğini uygular (301 / 600).
// Kullanım: login-stage resize.
function applyStageHeight(height) {
  const px = Math.max(1, Math.round(Number(height) || 0));
  if (!px || !loginFrame) return;
  loginFrame.style.height = px + "px";
  if (loginFrame.parentElement) loginFrame.parentElement.style.height = px + "px";
}

window.addEventListener("message", (ev) => {
  const data = ev.data;
  if (!data) return;
  if (data.source === "tt-login-stage") {
    if (data.type === "resize") applyStageHeight(data.height);
    if (data.topic && data.wire) updateCardWire(data.topic, data.wire);
    return;
  }
  if (data.source === "tt-tarama-stage") {
    if (data.topic && data.wire) updateCardWire(data.topic, data.wire);
    return;
  }
  if (data.source === "tt-inceleme-stage") {
    if (data.topic && data.wire) updateCardWire(data.topic, data.wire);
    return;
  }
  if (data.source === "tt-adaylar-stage") {
    if (data.topic && data.wire) updateCardWire(data.topic, data.wire);
    return;
  }
  if (data.source === "tt-form-stage") {
    if (data.topic && data.wire) updateCardWire(data.topic, data.wire);
    if (data.topic && currentView === "formlar") setFormKindUi(data.topic);
    return;
  }
  if (data.source === "tt-pozisyon-sayfasi-stage" && data.type === "kindUi") {
    jobPageKind = data.kind === "none" ? "none" : "req";
    document.querySelectorAll("[data-job-kind]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-job-kind") === jobPageKind);
    });
    return;
  }
});

if (loginFrame) {
  loginFrame.addEventListener("load", () => {
    if (loginFrame.contentWindow) {
      loginFrame.contentWindow.postMessage({ source: "tt-login-report", type: "reset" }, "*");
    }
  });
}
if (taramaFrame) {
  taramaFrame.addEventListener("load", () => {
    if (taramaFrame.contentWindow) {
      taramaFrame.contentWindow.postMessage({ source: "tt-tarama-report", type: "reset" }, "*");
    }
  });
}
if (incelemeFrame) {
  incelemeFrame.addEventListener("load", () => {
    if (incelemeFrame.contentWindow) {
      incelemeFrame.contentWindow.postMessage({ source: "tt-inceleme-report", type: "reset" }, "*");
    }
  });
}
if (adaylarFrame) {
  adaylarFrame.addEventListener("load", () => {
    if (adaylarFrame.contentWindow) {
      adaylarFrame.contentWindow.postMessage({ source: "tt-adaylar-report", type: "reset" }, "*");
    }
  });
}
if (formlarFrame) {
  formlarFrame.addEventListener("load", () => {
    if (formlarFrame.contentWindow) {
      formlarFrame.contentWindow.postMessage({ source: "tt-form-report", type: "reset" }, "*");
    }
  });
}

if (railToggle) {
  railToggle.addEventListener("click", () => {
    setRailOpen(rail.classList.contains("is-closed"));
  });
}

document.querySelectorAll(".rail-nav button").forEach((btn) => {
  btn.addEventListener("click", () => showView(btn.getAttribute("data-view")));
});

document.querySelectorAll(".page-modes button").forEach((btn) => {
  btn.addEventListener("click", () => applyPageMode(btn.getAttribute("data-mode")));
});

document.querySelectorAll("[data-play]").forEach((btn) => {
  btn.addEventListener("click", () => play(btn.getAttribute("data-play")));
});

document.querySelectorAll("[data-job-kind]").forEach((btn) => {
  btn.addEventListener("click", () => setJobPageKind(btn.getAttribute("data-job-kind")));
});

document.querySelectorAll("[data-form-kind]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = btn.getAttribute("data-form-kind");
    setFormKindUi(kind);
    highlight(kind);
    if (formlarFrame && formlarFrame.contentWindow) {
      formlarFrame.contentWindow.postMessage({ source: "tt-form-report", type: "kind", kind: kind }, "*");
    }
  });
});

document.querySelectorAll(".topic[data-topic]").forEach((card) => {
  card.addEventListener("click", (e) => {
    if (e.target.closest("[data-play]") || e.target.closest(".topic-expand") || e.target.closest(".topic-wire") || e.target.closest(".topic-steps")) return;
    const topic = card.dataset.topic;
    highlight(topic);
    const ringId = card.dataset.ring;
    if (!ringId) return;
    if (currentView === "tarama" && taramaFrame && taramaFrame.contentWindow) {
      taramaFrame.contentWindow.postMessage({ source: "tt-tarama-report", type: "ring", id: ringId }, "*");
    } else if (currentView === "inceleme" && incelemeFrame && incelemeFrame.contentWindow) {
      incelemeFrame.contentWindow.postMessage({ source: "tt-inceleme-report", type: "ring", id: ringId }, "*");
    } else if (currentView === "adaylar" && adaylarFrame && adaylarFrame.contentWindow) {
      adaylarFrame.contentWindow.postMessage({ source: "tt-adaylar-report", type: "ring", id: ringId }, "*");
    } else if (currentView === "formlar" && formlarFrame && formlarFrame.contentWindow) {
      formlarFrame.contentWindow.postMessage({ source: "tt-form-report", type: "ring", id: ringId }, "*");
    } else if (currentView === "pozisyonlar" && pozisyonlarFrame && pozisyonlarFrame.contentWindow) {
      pozisyonlarFrame.contentWindow.postMessage({ source: "tt-pozisyonlar-report", type: "ring", id: ringId }, "*");
    } else if (loginFrame && loginFrame.contentWindow) {
      loginFrame.contentWindow.postMessage({ source: "tt-login-report", type: "ring", id: ringId }, "*");
    }
  });
});

bindScenarioWires();

// Küçük POST /api/jwt/refresh/ kutusunun tam içeriğini dialogda gösterir.
// Kullanım: giris.html .comm-refresh-open.
function openRefreshPanel(btn) {
  const source = btn.closest(".comm-refresh") && btn.closest(".comm-refresh").querySelector(".comm-refresh-source");
  const dialog = document.getElementById("commRefreshDialog");
  const slot = document.getElementById("commRefreshSlot");
  if (!source || !dialog || !slot) return;
  slot.replaceChildren(source.cloneNode(true));
  if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
}

document.querySelectorAll(".comm-refresh-open").forEach((btn) => {
  btn.addEventListener("click", () => openRefreshPanel(btn));
});

const commRefreshDialog = document.getElementById("commRefreshDialog");
if (commRefreshDialog) {
  commRefreshDialog.addEventListener("click", (e) => {
    if (e.target === commRefreshDialog) commRefreshDialog.close();
  });
}

// Sahne çerçevesini ilk HTML dosyasına döndürür. Sorgu, tarayıcı önbelleğini deler.
// Kullanım: resetStageFromShell.
function reloadStageFrame(frame) {
  const file = ((frame.getAttribute("src") || "").split("?")[0].split("/").pop());
  if (!file) return;
  frame.setAttribute("src", file + "?reset=" + Date.now());
}

// Sahnenin altındaki düğme ilgili sahneyi başlangıcına döndürür. Sayfa yenilenmez.
// Kullanım: [data-stage-reset] tık.
function resetStageFromShell(id) {
  const frames = {
    giris: [loginFrame, "tt-login-report"],
    tarama: [taramaFrame, "tt-tarama-report"],
    inceleme: [incelemeFrame, "tt-inceleme-report"],
    adaylar: [adaylarFrame, "tt-adaylar-report"],
    formlar: [formlarFrame, "tt-form-report"],
    pozisyonlar: [pozisyonlarFrame, "tt-pozisyonlar-report"],
    pozisyonSayfasi: [pozisyonSayfasiFrame, "tt-pozisyon-sayfasi-report"],
    surecler: [sureclerFrame, "tt-surecler-report"],
    adayIsAkis: [adayIsAkisFrame, "tt-aday-is-akis-report"]
  };
  const pair = frames[id];
  if (!pair || !pair[0]) return;
  const frame = pair[0];
  const source = pair[1];
  if (id === "pozisyonSayfasi") {
    jobPageKind = "req";
    document.querySelectorAll("[data-job-kind]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-job-kind") === "req");
    });
  }
  if (source && frame.contentWindow) {
    frame.contentWindow.postMessage({ source: source, type: "reset" }, "*");
    return;
  }
  reloadStageFrame(frame);
}

document.querySelectorAll("[data-stage-reset]").forEach((btn) => {
  btn.addEventListener("click", () => resetStageFromShell(btn.getAttribute("data-stage-reset")));
});

try {
  setRailOpen(localStorage.getItem(RAIL_KEY) !== "0");
} catch (_) {
  setRailOpen(true);
}

const start = (location.hash || "").replace("#", "");
const known = { giris: 1, tarama: 1, inceleme: 1, adaylar: 1, formlar: 1, pozisyonlar: 1, pozisyonSayfasi: 1, surecler: 1, adayIsAkis: 1 };
showView(known[start] ? start : "giris");

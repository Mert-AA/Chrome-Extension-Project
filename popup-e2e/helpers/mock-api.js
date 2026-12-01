const { creds, apiBaseUrl } = require("./users");
const seed = require("./seed");

function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}

function pathOf(url) {
  try {
    return new URL(url).pathname;
  } catch (_) {
    return url;
  }
}

class MockApi {
  constructor() {
    this.reset();
  }

  reset() {
    this.loginMode = "ok";
    this.verifyMode = "ok";
    this.meMode = "ok";
    this.depotIndexMode = "ok";
    this.jobsGetMode = "ok";
    this.jobDetailMode = "ok";
    this.saveMode = "ok";
    this.assignMode = "ok";
    this.pipelineGetMode = "ok";
    this.pipelineStartMode = "ok";
    this.pipelineCandidatesMode = "ok";
    this.ledgerMode = "ok";
    this.updateMode = "ok";
    this.undoMode = "ok";
    this.savedCandidateMode = "ok";
    this.createJobMode = "ok";
    this.deleteJobMode = "ok";
    this.inDepot = true;
    this.availableJobsEmpty = false;
    this.availableCandidatesEmpty = false;
    this.activitiesEmpty = false;
    this.emptyJobs = false;
    this.emptyPipelineCandidates = false;
    this.emptyLedgerApps = false;
    this.emptyJobLogs = false;
    this.sessionEmail = "";
    this.emptyProfileUrl = false;
    this.loginDelayMs = 0;
    this.depotDelayMs = 0;
    this.jobWriteDelayMs = 0;
    this.jobDetailDelayMs = 0;
    this.savedCandidateDelayMs = 0;
    this.jobs = seed.defaultJobs();
    this.candidates = seed.defaultCandidates();
    this.nextJobId = 20;
  }

  userIdForEmail(email) {
    try {
      if (email === creds("user2").email) return 2;
    } catch (_) { /* yok */ }
    return 1;
  }

  async handle(route) {
    const req = route.request();
    const method = req.method();
    const pathname = pathOf(req.url());
    let body = {};
    try {
      body = req.postDataJSON() || {};
    } catch (_) { /* boş */ }

    if (pathname.endsWith("/api/jwt/create/") || pathname.endsWith("/api/jwt/create")) {
      if (this.loginDelayMs) await new Promise((r) => setTimeout(r, this.loginDelayMs));
      if (this.loginMode === "drop") return route.abort("failed");
      if (this.loginMode === "fail") {
        return json(route, 400, { detail: "Giriş bilgileri hatalı." });
      }
      const email = String(body.email || body.username || "");
      this.sessionEmail = email;
      let invalidEmail = "";
      try { invalidEmail = creds("invalid").email; } catch (_) { invalidEmail = "wrong@example.com"; }
      if (email === invalidEmail) {
        return json(route, 400, { detail: "Giriş bilgileri hatalı." });
      }
      return json(route, 200, { access: "access-token", refresh: "refresh-token" });
    }

    if (pathname.includes("/api/jwt/verify")) {
      if (this.verifyMode === "offline") return route.abort("failed");
      if (this.verifyMode === "expired") return json(route, 401, { detail: "expired" });
      return json(route, 200, {});
    }

    if (pathname.includes("/api/jwt/refresh")) {
      if (this.verifyMode === "expired") {
        return json(route, 401, {
          error_code: "AUTH_REQUIRED",
          message: "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın."
        });
      }
      return json(route, 200, { access: "access-token-2" });
    }

    if (
      this.verifyMode === "expired" &&
      !pathname.includes("/api/jwt/")
    ) {
      return json(route, 401, {
        error_code: "AUTH_REQUIRED",
        message: "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın."
      });
    }

    if (pathname.includes("/api/me")) {
      if (this.meMode === "fail") {
        return json(route, 500, { message: "Oturum bilgisi alınamadı." });
      }
      let noCo = "";
      try { noCo = creds("noCompany").email; } catch (_) { /* */ }
      if (this.loginMode === "company" || this.sessionEmail === noCo) {
        return json(route, 403, {
          error_code: "COMPANY_REQUIRED",
          message: "Hesabınız bir şirkete bağlı değil."
        });
      }
      return json(route, 200, {
        user_id: this.userIdForEmail(this.sessionEmail),
        company_id: 1,
        company_name: "Test Co"
      });
    }

    if (pathname.includes("/api/saved_profile_urls/lookup")) {
      if (this.depotDelayMs) await new Promise((r) => setTimeout(r, this.depotDelayMs));
      if (this.depotIndexMode === "fail") return json(route, 500, { message: "fail" });
      if (this.depotIndexMode === "drop") return route.abort("failed");
      const asked = Array.isArray(body.urls) ? body.urls : [];
      const known = new Set(
        (this.candidates || []).map((c) => {
          const u = (c && (c.profile_url || c.linkedin_handle)) || "";
          const m = String(u).match(/linkedin\.com\/in\/([^/?#]+)/i);
          return (m ? m[1] : String(c.linkedin_handle || "")).toLowerCase();
        }).filter(Boolean)
      );
      const results = asked.map((url) => {
        const m = String(url || "").match(/linkedin\.com\/in\/([^/?#]+)/i);
        const handle = (m ? m[1] : "").toLowerCase();
        return { url, in_depot: !!(handle && known.has(handle)) };
      });
      return json(route, 200, { results });
    }

    if (pathname.includes("/api/saved_profile_urls")) {
      if (this.depotDelayMs) await new Promise((r) => setTimeout(r, this.depotDelayMs));
      if (this.depotIndexMode === "fail") return json(route, 500, { message: "fail" });
      if (this.depotIndexMode === "drop") return route.abort("failed");
      const urls = this.candidates.map((c) => c.profile_url);
      return json(route, 200, {
        urls,
        application_urls: ["https://www.linkedin.com/in/selcukakarin"],
        candidates: this.candidates
      });
    }

    if (pathname.includes("/api/saved_candidate")) {
      if (this.savedCandidateDelayMs) await new Promise((r) => setTimeout(r, this.savedCandidateDelayMs));
      if (this.savedCandidateMode === "404") {
        return json(route, 404, {
          error_code: "NOT_FOUND",
          message: "Aday şirket deposunda bulunamadı."
        });
      }
      if (this.savedCandidateMode === "fail") {
        return json(route, 500, { message: "Aday şirketi deposundan alınamadı." });
      }
      const u = new URL(req.url());
      const url = (u.searchParams.get("url") || "").toLowerCase();
      const model = url.includes("selcuk") ? seed.selcukReview() : seed.osmanReview();
      if (this.emptyProfileUrl) model.profileUrl = "";
      if (url.includes("noimage") || url.includes("selcuk")) {
        model.basics.image = "";
      }
      return json(route, 200, { review_model: model });
    }

    if (pathname.includes("/api/save_employee_data")) {
      if (body.check_only) {
        if (this.saveMode === "exists") {
          return json(route, 400, {
            error_code: "EMPLOYEE_EXISTS",
            message: "Bu profil bu şirkette zaten kayıtlı.",
            name: "Osman SÖYLEMEZ",
            profile_url: "https://www.linkedin.com/in/osman-soylemez"
          });
        }
        if (this.saveMode === "missingUrl") {
          return json(route, 400, {
            error_code: "MISSING_PROFILE_URL",
            message: "Profil URL’si zorunludur."
          });
        }
        if (this.saveMode === "fail") {
          return json(route, 500, { message: "Aday kaydedilemedi." });
        }
        return json(route, 200, { exists: false });
      }
      if (this.saveMode === "exists" && !body.override) {
        return json(route, 400, {
          error_code: "EMPLOYEE_EXISTS",
          message: "Bu profil bu şirkette zaten kayıtlı.",
          name: "Osman SÖYLEMEZ",
          profile_url: "https://www.linkedin.com/in/osman-soylemez"
        });
      }
      if (this.saveMode === "missingUrl") {
        return json(route, 400, {
          error_code: "MISSING_PROFILE_URL",
          message: "Profil URL’si zorunludur."
        });
      }
      if (this.saveMode === "fail") {
        return json(route, 500, { message: "Aday kaydedilemedi." });
      }
      return json(route, 201, { message: "Veri başarıyla kaydedildi!" });
    }

    if (pathname.includes("/api/candidate_pipeline/start")) {
      if (this.pipelineStartMode === "notInDepot") {
        return json(route, 404, {
          error_code: "NOT_IN_DEPOT",
          message: "Aday şirket deposunda yok. Önce kaydedin."
        });
      }
      if (this.pipelineStartMode === "already") {
        return json(route, 409, {
          error_code: "ALREADY_ASSIGNED",
          message: "Bu aday bu işe zaten atanmış."
        });
      }
      if (this.pipelineStartMode === "fail") {
        return json(route, 500, { message: "Süreç başlatılamadı." });
      }
      const pipe = seed.osmanPipeline();
      pipe.applications.push({
        id: 99,
        job_id: body.job_id,
        job_title: "Data Engineer",
        activity_name: "CV incelendi",
        activity_id: body.activity_id
      });
      return json(route, 200, pipe);
    }

    if (/\/api\/candidate_pipeline\/applications\/\d+\/undo/.test(pathname)) {
      if (this.undoMode === "fail") {
        return json(route, 500, { message: "Son adım geri alınamadı." });
      }
      return json(route, 200, seed.selcukLedger());
    }

    if (/\/api\/candidate_pipeline\/applications\/\d+\/?$/.test(pathname) && method === "POST") {
      if (this.updateMode === "used") {
        return json(route, 400, {
          error_code: "ACTIVITY_ALREADY_USED",
          message: "Bu aktivite bu başvuruda zaten geçildi. Yeni bir adım seçin."
        });
      }
      if (this.updateMode === "fail") {
        return json(route, 500, { message: "İş akışı güncellenemedi." });
      }
      return json(route, 200, seed.selcukLedger());
    }

    if (pathname.includes("/api/candidate_pipeline") && method === "GET") {
      if (this.pipelineGetMode === "fail") {
        return json(route, 500, { message: "İş akışları alınamadı." });
      }
      if (!this.inDepot) {
        return json(route, 200, {
          in_depot: false,
          applications: [],
          available_jobs: [],
          activities: []
        });
      }
      const pipe = seed.osmanPipeline();
      if (this.availableJobsEmpty) pipe.available_jobs = [];
      if (pipe.applications && this.emptyLedgerApps) pipe.applications = [];
      return json(route, 200, pipe);
    }

    if (pathname.includes("/api/pipeline/candidates")) {
      if (this.pipelineCandidatesMode === "fail") {
        return json(route, 500, { message: "fail" });
      }
      const list = this.emptyPipelineCandidates ? [] : seed.pipelineCandidates();
      return json(route, 200, { candidates: list });
    }

    if (pathname.includes("/api/pipeline/ledger")) {
      if (this.ledgerMode === "fail") {
        return json(route, 500, { message: "Süreç defteri alınamadı." });
      }
      if (this.ledgerMode === "404") {
        return json(route, 404, {
          error_code: "NOT_FOUND",
          message: "Bu işin süreç kaydı bulunamadı."
        });
      }
      if (this.emptyLedgerApps) {
        return json(route, 200, {
          name: "Selcuk Akarin",
          linkedin_handle: "selcukakarin",
          applications: [],
          activities: seed.activities()
        });
      }
      const ledger = seed.selcukLedger();
      if (this.emptyJobLogs) {
        ledger.applications = ledger.applications.map((a) => ({ ...a, logs: [] }));
      }
      const handle = String(body.handle || "").toLowerCase();
      if (handle.includes("osman")) {
        return json(route, 200, {
          name: "Osman SÖYLEMEZ",
          linkedin_handle: "osman-soylemez",
          activities: seed.activities(),
          applications: [
            {
              id: 20,
              job_title: "Deneme2",
              activity_name: "CV incelendi",
              activity_id: 1,
              used_activity_ids: [1],
              logs: [
                { id: 1, activity_name: "CV incelendi", activity_id: 1, changed_at: "2026-02-03T10:00:00Z" }
              ]
            }
          ]
        });
      }
      return json(route, 200, ledger);
    }

    const assignMatch = pathname.match(/\/api\/jobs\/(\d+)\/assign/);
    if (assignMatch) {
      if (this.assignMode === "fail") {
        return json(route, 500, { message: "Aday atanamadı." });
      }
      if (this.assignMode === "already") {
        return json(route, 409, {
          error_code: "ALREADY_ASSIGNED",
          message: "Bazı adaylar bu pozisyona zaten atanmış."
        });
      }
      if (this.assignMode === "nothing") {
        return json(route, 400, {
          error_code: "NOTHING_TO_ASSIGN",
          message: "Atanacak yeni aday yok."
        });
      }
      const detail = seed.defaultJobDetail(assignMatch[1], this.jobs);
      const n = (body.assignments || []).length;
      for (let i = 0; i < n; i++) {
        const a = body.assignments[i];
        detail.applications.push({
          id: 50 + i,
          candidate_name: a.handle,
          linkedin_handle: a.handle,
          activity_name: "CV incelendi"
        });
      }
      return json(route, 200, detail);
    }

    const jobIdMatch = pathname.match(/\/api\/jobs\/(\d+)\/?$/);
    if (jobIdMatch && method === "GET") {
      if (this.jobDetailDelayMs) await new Promise((r) => setTimeout(r, this.jobDetailDelayMs));
      if (this.jobDetailMode === "404") {
        return json(route, 404, {
          error_code: "NOT_FOUND",
          message: "Pozisyon bulunamadı."
        });
      }
      const detail = seed.defaultJobDetail(jobIdMatch[1], this.jobs);
      if (this.availableCandidatesEmpty) detail.available_candidates = [];
      if (this.activitiesEmpty) detail.activities = [];
      return json(route, 200, detail);
    }

    if (jobIdMatch && method === "PATCH") {
      const job = this.jobs.find((j) => j.id === Number(jobIdMatch[1]));
      if (job) job.requirements = body.requirements || {};
      return json(route, 200, seed.defaultJobDetail(jobIdMatch[1], this.jobs));
    }

    if (jobIdMatch && method === "DELETE") {
      if (this.deleteJobMode === "fail") {
        return json(route, 500, { message: "Pozisyon silinemedi." });
      }
      this.jobs = this.jobs.filter((j) => j.id !== Number(jobIdMatch[1]));
      return json(route, 200, { ok: true });
    }

    if (pathname.includes("/api/jobs") && method === "GET") {
      if (this.jobsGetMode === "fail") return json(route, 500, { message: "fail" });
      return json(route, 200, { jobs: this.emptyJobs ? [] : this.jobs });
    }

    if (pathname.includes("/api/jobs") && method === "POST") {
      if (this.jobWriteDelayMs) await new Promise((r) => setTimeout(r, this.jobWriteDelayMs));
      if (this.createJobMode === "fail") {
        return json(route, 500, { message: "Pozisyon eklenemedi." });
      }
      const title = String(body.title || "").trim();
      if (this.jobs.some((j) => j.title === title)) {
        return json(route, 400, {
          error_code: "JOB_EXISTS",
          message: "Bu pozisyon zaten var: " + title
        });
      }
      const created = {
        id: this.nextJobId++,
        title,
        application_count: 0,
        can_delete: true,
        requirements: body.requirements || {}
      };
      this.jobs.push(created);
      return json(route, 201, created);
    }

    return json(route, 404, { message: "mock 404 " + pathname });
  }

  attach(context) {
    const base = apiBaseUrl();
    return context.route(base + "/**", (route) => this.handle(route));
  }
}

module.exports = { MockApi };

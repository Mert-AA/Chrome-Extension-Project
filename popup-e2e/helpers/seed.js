function activities() {
  return [
    { id: 1, title: "CV incelendi", name: "CV incelendi" },
    { id: 2, title: "Teklif sunuldu", name: "Teklif sunuldu" },
    { id: 3, title: "Görüşme", name: "Görüşme" }
  ];
}

function defaultJobs() {
  return [
    {
      id: 1,
      title: "Backend Developer",
      application_count: 1,
      can_delete: false,
      delete_reason: "Bu pozisyonda başvuru var. Silmek için önce başvuruları kaldırın."
    },
    {
      id: 2,
      title: "Frontend Developer",
      application_count: 2,
      can_delete: false,
      delete_reason: "Bu pozisyonda başvuru var. Silmek için önce başvuruları kaldırın."
    },
    {
      id: 3,
      title: "DevOps Engineer",
      application_count: 0,
      can_delete: true
    },
    {
      id: 4,
      title: "QA",
      application_count: 0,
      can_delete: true
    }
  ];
}

function defaultCandidates() {
  return [
    {
      name: "Osman SÖYLEMEZ",
      linkedin_handle: "osman-soylemez",
      profile_url: "https://www.linkedin.com/in/osman-soylemez",
      updated_at: "2026-01-10T10:00:00Z"
    },
    {
      name: "Beyza Zehra Olgunsoy",
      linkedin_handle: "beyzazehra",
      profile_url: "https://www.linkedin.com/in/beyzazehra",
      updated_at: "2026-01-11T10:00:00Z"
    },
    {
      name: "Mert Alp",
      linkedin_handle: "mert-alp",
      profile_url: "https://www.linkedin.com/in/mert-alp",
      updated_at: "2026-01-12T10:00:00Z"
    },
    {
      name: "Selcuk Akarin",
      linkedin_handle: "selcukakarin",
      profile_url: "https://www.linkedin.com/in/selcukakarin",
      updated_at: "2026-01-13T10:00:00Z"
    }
  ];
}

function osmanReview() {
  return {
    profileUrl: "https://www.linkedin.com/in/osman-soylemez",
    basics: {
      name: "Osman SÖYLEMEZ",
      email: "osman@example.com",
      location: "İstanbul",
      summary: "",
      image: "https://example.com/osman.jpg"
    },
    skills: ["Python"],
    education: [
      {
        institution: "Üni",
        area: "CS",
        studyType: "Lisans",
        startDate: "2014-01-01",
        endDate: "2018-01-01"
      }
    ],
    work: [
      {
        position: "Mühendis",
        company: "TTNET",
        startDate: "2019-01-01",
        endDate: "2021-01-01",
        summary: "Açıklama"
      }
    ],
    languages: [{ language: "Türkçe", fluency: "Ana dil" }]
  };
}

function selcukReview() {
  return {
    profileUrl: "https://www.linkedin.com/in/selcukakarin",
    basics: {
      name: "Selcuk Akarin",
      email: "selcuk@example.com",
      location: "Ankara",
      summary: "",
      image: ""
    },
    skills: ["Java"],
    education: [],
    work: [],
    languages: []
  };
}

function jobHasRequirements(req) {
  if (!req || typeof req !== "object") return false;
  if (Array.isArray(req.skills) && req.skills.some(Boolean)) return true;
  if (Array.isArray(req.education) && req.education.length) return true;
  if (Array.isArray(req.work) && req.work.length) return true;
  if (Array.isArray(req.languages) && req.languages.length) return true;
  return !!(String(req.location || "").trim());
}

function withRequirementFlags(detail, job) {
  const requirements = (job && job.requirements) || {};
  const hasReq = jobHasRequirements(requirements);
  detail.requirements = requirements;
  detail.has_requirements = hasReq;
  if (hasReq && Array.isArray(detail.available_candidates)) {
    detail.available_candidates = detail.available_candidates.map((c) => Object.assign({}, c, {
      matches_requirements: c.linkedin_handle === "osman-soylemez"
    }));
  }
  return detail;
}

function defaultJobDetail(jobId, jobs) {
  const job = jobs.find((j) => j.id === Number(jobId)) || jobs[0];
  const acts = activities();
  if (job.title === "QA" || job.title === "DevOps Engineer") {
    return withRequirementFlags({
      id: job.id,
      title: job.title,
      applications: [],
      available_candidates: defaultCandidates().map((c) => ({
        name: c.name,
        linkedin_handle: c.linkedin_handle,
        profile_url: c.profile_url,
        updated_at: c.updated_at
      })),
      activities: acts
    }, job);
  }
  return withRequirementFlags({
    id: job.id,
    title: job.title,
    applications: [
      {
        id: 10,
        candidate_name: "Selcuk Akarin",
        linkedin_handle: "selcukakarin",
        activity_name: "Teklif sunuldu",
        activity_id: 2
      }
    ],
    available_candidates: [
      { name: "Osman SÖYLEMEZ", linkedin_handle: "osman-soylemez", profile_url: "https://www.linkedin.com/in/osman-soylemez", updated_at: "2026-01-10T10:00:00Z" },
      { name: "Beyza Zehra Olgunsoy", linkedin_handle: "beyzazehra", profile_url: "https://www.linkedin.com/in/beyzazehra", updated_at: "2026-01-11T10:00:00Z" }
    ],
    activities: acts
  }, job);
}

function selcukLedger() {
  const acts = activities();
  const logsBackend = [
    { id: 101, activity_name: "CV incelendi", activity_id: 1, changed_at: "2026-01-01T10:00:00Z" },
    { id: 102, activity_name: "Görüşme", activity_id: 3, changed_at: "2026-01-02T10:00:00Z" },
    { id: 103, activity_name: "Teklif sunuldu", activity_id: 2, changed_at: "2026-01-03T10:00:00Z" },
    { id: 104, activity_name: "CV incelendi", activity_id: 1, changed_at: "2026-01-04T10:00:00Z" },
    { id: 105, activity_name: "Teklif sunuldu", activity_id: 2, changed_at: "2026-01-05T10:00:00Z" }
  ];
  return {
    name: "Selcuk Akarin",
    linkedin_handle: "selcukakarin",
    activities: acts,
    applications: [
      {
        id: 10,
        job_id: 1,
        job_title: "Backend Developer",
        activity_name: "Teklif sunuldu",
        activity_id: 2,
        used_activity_ids: [1, 3, 2],
        logs: logsBackend
      },
      {
        id: 11,
        job_id: 5,
        job_title: "Data Engineer",
        activity_name: "CV incelendi",
        activity_id: 1,
        used_activity_ids: [1],
        logs: [
          { id: 201, activity_name: "CV incelendi", activity_id: 1, changed_at: "2026-02-01T10:00:00Z" }
        ]
      },
      {
        id: 12,
        job_id: 6,
        job_title: "Deneme",
        activity_name: "CV incelendi",
        activity_id: 1,
        used_activity_ids: [1],
        logs: [
          { id: 202, activity_name: "CV incelendi", activity_id: 1, changed_at: "2026-02-02T10:00:00Z" }
        ]
      },
      {
        id: 13,
        job_id: 7,
        job_title: "Deneme2",
        activity_name: "CV incelendi",
        activity_id: 1,
        used_activity_ids: [1],
        logs: [
          { id: 203, activity_name: "CV incelendi", activity_id: 1, changed_at: "2026-02-03T10:00:00Z" }
        ]
      }
    ]
  };
}

function osmanPipeline() {
  return {
    in_depot: true,
    linkedin_handle: "osman-soylemez",
    name: "Osman SÖYLEMEZ",
    applications: [
      {
        id: 20,
        job_id: 7,
        job_title: "Deneme2",
        activity_name: "CV incelendi",
        activity_id: 1,
        used_activity_ids: [1]
      }
    ],
    available_jobs: [
      { id: 8, title: "Data Engineer" },
      { id: 1, title: "Backend Developer" }
    ],
    activities: activities()
  };
}

function pipelineCandidates() {
  return [
    { name: "Selcuk Akarin", linkedin_handle: "selcukakarin", application_count: 8 },
    { name: "Osman SÖYLEMEZ", linkedin_handle: "osman-soylemez", application_count: 1 }
  ];
}

const DRAFT_MODEL = {
  profileUrl: "https://www.linkedin.com/in/local-draft",
  basics: {
    name: "Yerel Taslak",
    email: "local-draft@linkedin.local",
    location: "",
    summary: "",
    image: ""
  },
  skills: [],
  education: [],
  work: [],
  languages: []
};

module.exports = {
  activities,
  defaultJobs,
  defaultCandidates,
  osmanReview,
  selcukReview,
  defaultJobDetail,
  jobHasRequirements,
  selcukLedger,
  osmanPipeline,
  pipelineCandidates,
  DRAFT_MODEL
};

"""DB payload ↔ popup inceleme formu model şekli."""


# Tarih alanını form input’una uygun string yapar; None veya boş değer "" olur.
def _date_str(v):
    if v is None:
        return ""
    return str(v).strip()


# API/DB payload’ını popup ve depo detayındaki inceleme form modeline çevirir.
# location dict veya string olabilir; skills hem {name} hem düz string kabul eder.
def payload_to_review_model(payload, fallback_url=""):
    payload = payload if isinstance(payload, dict) else {}
    basics = payload.get("basics") or {}
    if not isinstance(basics, dict):
        basics = {}

    loc = basics.get("location")
    if isinstance(loc, dict):
        location = (loc.get("address") or "").strip()
    else:
        location = (str(loc).strip() if loc else "")

    profile_url = fallback_url or ""
    profiles = basics.get("profiles") or []
    if isinstance(profiles, list) and profiles:
        first = profiles[0]
        if isinstance(first, dict) and first.get("url"):
            profile_url = first.get("url") or profile_url

    skills = []
    for s in payload.get("skills") or []:
        if isinstance(s, dict):
            name = (s.get("name") or "").strip()
            if name:
                skills.append(name)
        elif isinstance(s, str) and s.strip():
            skills.append(s.strip())

    education = []
    for e in payload.get("education") or []:
        if not isinstance(e, dict):
            continue
        education.append({
            "institution": (e.get("institution") or "").strip(),
            "area": (e.get("area") or "").strip(),
            "studyType": (e.get("studyType") or "").strip(),
            "startDate": _date_str(e.get("startDate")),
            "endDate": _date_str(e.get("endDate")),
        })

    work = []
    for w in payload.get("work") or []:
        if not isinstance(w, dict):
            continue
        work.append({
            "position": (w.get("position") or "").strip(),
            "company": (w.get("name") or w.get("company") or "").strip(),
            "startDate": _date_str(w.get("startDate")),
            "endDate": _date_str(w.get("endDate")),
            "summary": (w.get("summary") or "").strip(),
        })

    languages = []
    for lang in payload.get("languages") or []:
        if not isinstance(lang, dict):
            continue
        languages.append({
            "language": (lang.get("language") or "").strip(),
            "fluency": (lang.get("fluency") or "").strip(),
        })

    return {
        "profileUrl": profile_url,
        "basics": {
            "name": (basics.get("name") or "").strip(),
            "email": (basics.get("email") or "").strip(),
            "location": location,
            "summary": basics.get("summary") or "",
            "image": basics.get("image") or "",
        },
        "skills": skills,
        "education": education,
        "work": work,
        "languages": languages,
    }

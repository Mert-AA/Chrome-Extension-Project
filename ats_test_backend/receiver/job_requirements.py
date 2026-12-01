"""İş pozisyonu gereklilikleri: saklama şekli ve aday eşleştirme."""

from .form_bridge import payload_to_review_model


def _trim(value, limit=255):
    text = str(value or "").strip()
    if not text:
        return ""
    return text[:limit]


def _fold(value):
    return " ".join(_trim(value).casefold().split())


def _contains(haystack, needle):
    n = _fold(needle)
    if not n:
        return True
    return n in _fold(haystack)


def _skill_equal(left, right):
    a, b = _fold(left), _fold(right)
    return bool(a) and a == b


def normalize_job_requirements(raw):
    """İstemci JSON’unu güvenli saklama şekline çevirir. Şirket/kimlik alanı yok."""
    data = raw if isinstance(raw, dict) else {}
    skills = []
    seen = set()
    for item in data.get("skills") or []:
        name = ""
        if isinstance(item, str):
            name = _trim(item, 100)
        elif isinstance(item, dict):
            name = _trim(item.get("name"), 100)
        key = _fold(name)
        if name and key not in seen:
            seen.add(key)
            skills.append(name)

    mode = _trim(data.get("skills_mode")).lower()
    if mode not in ("and", "or"):
        mode = "and"

    education = []
    for item in data.get("education") or []:
        if not isinstance(item, dict):
            continue
        row = {
            "institution": _trim(item.get("institution")),
            "area": _trim(item.get("area")),
            "studyType": _trim(item.get("studyType")),
        }
        if any(row.values()):
            education.append(row)

    work = []
    for item in data.get("work") or []:
        if not isinstance(item, dict):
            continue
        row = {
            "company": _trim(item.get("company") or item.get("name")),
            "position": _trim(item.get("position")),
        }
        if any(row.values()):
            work.append(row)

    languages = []
    for item in data.get("languages") or []:
        if not isinstance(item, dict):
            continue
        row = {
            "language": _trim(item.get("language")),
            "fluency": _trim(item.get("fluency")),
        }
        if any(row.values()):
            languages.append(row)

    return {
        "skills_mode": mode,
        "skills": skills,
        "education": education,
        "work": work,
        "location": _trim(data.get("location")),
        "languages": languages,
    }


def requirements_are_empty(raw):
    req = normalize_job_requirements(raw)
    return (
        not req["skills"]
        and not req["education"]
        and not req["work"]
        and not req["location"]
        and not req["languages"]
    )


def _candidate_review(payload):
    model = payload_to_review_model(payload if isinstance(payload, dict) else {})
    return {
        "skills": list(model.get("skills") or []),
        "education": list(model.get("education") or []),
        "work": list(model.get("work") or []),
        "location": ((model.get("basics") or {}).get("location") or ""),
        "languages": list(model.get("languages") or []),
    }


def _skills_ok(req_skills, mode, cand_skills):
    if not req_skills:
        return True
    hits = [
        any(_skill_equal(need, have) for have in cand_skills)
        for need in req_skills
    ]
    if mode == "or":
        return any(hits)
    return all(hits)


def _pool_contains(needles, haystacks):
    if not needles:
        return True
    return any(
        any(_contains(hay, need) for hay in haystacks)
        for need in needles
    )


def _language_card_matches(card, cand_langs):
    need_lang = card.get("language") or ""
    need_level = card.get("fluency") or ""
    if not need_lang and not need_level:
        return True
    for have in cand_langs:
        lang_ok = _contains(have.get("language"), need_lang) if need_lang else True
        level_ok = _contains(have.get("fluency"), need_level) if need_level else True
        if lang_ok and level_ok:
            return True
    return False


def candidate_matches_requirements(payload, raw_requirements):
    """Gereklilik yoksa True. Dolu boyutlar AND; okul/iş yeri listesi OR + içerir."""
    req = normalize_job_requirements(raw_requirements)
    if requirements_are_empty(req):
        return True
    cand = _candidate_review(payload)
    if not _skills_ok(req["skills"], req["skills_mode"], cand["skills"]):
        return False

    inst = [row["institution"] for row in req["education"] if row.get("institution")]
    areas = [row["area"] for row in req["education"] if row.get("area")]
    types = [row["studyType"] for row in req["education"] if row.get("studyType")]
    cand_inst = [row.get("institution") or "" for row in cand["education"]]
    cand_area = [row.get("area") or "" for row in cand["education"]]
    cand_type = [row.get("studyType") or "" for row in cand["education"]]
    if not _pool_contains(inst, cand_inst):
        return False
    if not _pool_contains(areas, cand_area):
        return False
    if not _pool_contains(types, cand_type):
        return False

    companies = [row["company"] for row in req["work"] if row.get("company")]
    positions = [row["position"] for row in req["work"] if row.get("position")]
    cand_co = [row.get("company") or "" for row in cand["work"]]
    cand_pos = [row.get("position") or "" for row in cand["work"]]
    if not _pool_contains(companies, cand_co):
        return False
    if not _pool_contains(positions, cand_pos):
        return False

    if req["location"] and not _contains(cand["location"], req["location"]):
        return False
    if req["languages"] and not all(
        _language_card_matches(card, cand["languages"]) for card in req["languages"]
    ):
        return False
    return True

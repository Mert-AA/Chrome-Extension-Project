"""Profil URL / LinkedIn handle normalizasyonu (eklenti ile uyumlu)."""
import re
from urllib.parse import unquote


# Full veya kısa LinkedIn URL’sinden unique handle üretir: küçük harf, decode, sondaki / yok.
def linkedin_handle_from_url(url):
    if not url or not isinstance(url, str):
        return ""
    s = url.strip()
    m = re.search(r"linkedin\.com/in/([^/?#]+)", s, re.I)
    if m:
        raw = m.group(1).rstrip("/")
    else:
        # Zaten handle veya /handle gelmiş olabilir
        raw = s.split("?")[0].split("#")[0].strip("/")
        if "/" in raw:
            raw = raw.split("/")[-1]
    if not raw:
        return ""
    try:
        raw = unquote(raw)
    except Exception:
        pass
    return raw.lower()


# Handle’dan eklentiyle aynı canonical https://www.linkedin.com/in/{handle} URL’sini üretir.
def canonical_profile_url(handle):
    if not handle:
        return ""
    return f"https://www.linkedin.com/in/{handle}"


# Eklenti normalizeProfileUrl ile aynı: URL’den handle alıp canonical full URL döner.
def normalize_profile_url(url):
    handle = linkedin_handle_from_url(url)
    return canonical_profile_url(handle) if handle else ""


# Kayıt JSON’undan profil URL’sini okur: önce basics.profiles[0].url,
# yoksa profileUrl / profile_url / url.
def profile_url_from_record(record):
    if not isinstance(record, dict):
        return ""
    basics = record.get("basics") or {}
    if isinstance(basics, dict):
        profiles = basics.get("profiles") or []
        if isinstance(profiles, list) and profiles:
            first = profiles[0]
            if isinstance(first, dict):
                url = normalize_profile_url(first.get("url") or "")
                if url:
                    return url
    return normalize_profile_url(
        record.get("profileUrl")
        or record.get("profile_url")
        or record.get("url")
        or ""
    )


# Kayıttaki profil URL’sinden LinkedIn handle çıkarır; yoksa boş string.
def handle_from_record(record):
    return linkedin_handle_from_url(profile_url_from_record(record))


# Kayıttan görünen adı alır: basics.name, yoksa name / full_name.
def display_name_from_record(record):
    if not isinstance(record, dict):
        return ""
    basics = record.get("basics") or {}
    if isinstance(basics, dict):
        return (basics.get("name") or "").strip()
    return (record.get("name") or record.get("full_name") or "").strip()


# Kayıttan e-posta okur: basics.email, yoksa kök email alanı.
def email_from_record(record):
    if not isinstance(record, dict):
        return ""
    basics = record.get("basics") or {}
    if isinstance(basics, dict):
        return (basics.get("email") or "").strip()
    return (record.get("email") or "").strip()

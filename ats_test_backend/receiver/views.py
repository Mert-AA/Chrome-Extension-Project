import json
import sys
from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Prefetch, ProtectedError
from django.shortcuts import render, get_object_or_404, redirect
from django.urls import reverse
from django.views.decorators.http import require_POST
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import (
    Activity,
    Application,
    ApplicationLog,
    Candidate,
    Company,
    Job,
    User as CompanyUser,
    company_of_account,
)
from .form_bridge import payload_to_review_model
from .job_requirements import (
    candidate_matches_requirements,
    normalize_job_requirements,
    requirements_are_empty,
)
from .profile_utils import (
    handle_from_record,
    display_name_from_record,
    email_from_record,
    canonical_profile_url,
    linkedin_handle_from_url,
)

PIPELINE_OK = {
    "started": "İşe alım süreci başlatıldı.",
    "updated": "İş akışı güncellendi.",
    "assigned": "Adaylar işe atandı.",
}
USED_ACTIVITY_MSG = "Bu aktivite bu başvuruda zaten geçildi. Yeni bir adım seçin."

_print = print
try:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(errors="replace")
except Exception:
    pass


def _safe_print(*args, **kwargs):
    try:
        _print(*args, **kwargs)
    except OSError:
        pass


# Konum/dil her zaman yazılır; eski normalize bunları düşürse bile ham JSON’dan geri konur.
def _normalize_requirements(raw):
    req = normalize_job_requirements(raw)
    data = raw if isinstance(raw, dict) else {}
    loc = str(data.get("location") or req.get("location") or "").strip()[:255]
    req["location"] = loc
    langs = []
    source = data.get("languages")
    if not isinstance(source, list):
        source = req.get("languages") or []
    for item in source:
        if not isinstance(item, dict):
            continue
        row = {
            "language": str(item.get("language") or "").strip()[:255],
            "fluency": str(item.get("fluency") or "").strip()[:255],
        }
        if row["language"] or row["fluency"]:
            langs.append(row)
    req["languages"] = langs
    return req


# Popup JSON’unu iş kaydına yazar.
def _requirements_from_payload(payload):
    raw = payload.get("requirements") if isinstance(payload, dict) else None
    return _normalize_requirements(raw)


# Popup JSON’undan LinkedIn handle listesi üretir (handles veya urls).
def _handles_from_payload(payload):
    if not isinstance(payload, dict):
        return []
    raw = payload.get("handles")
    if not isinstance(raw, list):
        raw = payload.get("urls")
    if not isinstance(raw, list):
        return []
    out = []
    seen = set()
    for item in raw:
        handle = linkedin_handle_from_url(str(item or "").strip())
        if handle and handle not in seen:
            seen.add(handle)
            out.append(handle)
    return out


def _single_handle_from_request(request):
    payload = request.data if isinstance(getattr(request, "data", None), dict) else {}
    handle = linkedin_handle_from_url(str(payload.get("handle") or "").strip())
    if handle:
        return handle
    handles = _handles_from_payload(payload)
    if handles:
        return handles[0]
    return linkedin_handle_from_url(
        str(request.GET.get("handle") or request.GET.get("url") or "")
    )


# Log için JSON metni üretir.
# Kullanım: _log_api_io; debug_login_view.
def _body_for_log(data):
    if data is None:
        return "null"
    if hasattr(data, "items") and not isinstance(data, (dict, list)):
        try:
            data = dict(data)
        except Exception:
            return str(data)
    try:
        return json.dumps(data, ensure_ascii=False, indent=2, default=str)
    except Exception:
        return str(data)


# Test: gelen/giden JSON’u runserver terminaline basar. status_code satır başına yazılır.
# Kullanım: receiver.middleware.ApiIoLogMiddleware; debug_login_view gövde basımı _body_for_log.
def _log_api_io(method, path, incoming, outgoing, status_code=None):
    extra = ("  " + str(status_code)) if status_code is not None else ""
    _safe_print(f"\n===== {method} {path}{extra} =====")
    _safe_print("GELEN BODY:")
    _safe_print(_body_for_log(incoming))
    _safe_print("GIDEN BODY:")
    _safe_print(_body_for_log(outgoing))
    _safe_print("===== SON =====\n")


# Eklenti ve depo formunun ortak süreç JSON’unu üretir: başvurular, kalan işler, aktiviteler.
# Aday yoksa in_depot=False. İş listesi company verilirse o kiracıya sıkışır.
def _pipeline_state(candidate=None, company=None):
    activities = [{"id": a.id, "name": a.name} for a in Activity.objects.order_by("id")]
    jobs_qs = Job.objects.all()
    if company is not None:
        jobs_qs = jobs_qs.filter(company=company)
    elif candidate is not None:
        jobs_qs = jobs_qs.filter(company_id=candidate.company_id)
    if candidate is None:
        return {
            "in_depot": False,
            "candidate_id": None,
            "linkedin_handle": "",
            "profile_url": "",
            "applications": [],
            "available_jobs": [
                {"id": j.id, "title": j.title} for j in jobs_qs.order_by("title")
            ],
            "activities": activities,
        }
    apps = list(
        candidate.applications.select_related("job", "activity")
        .prefetch_related("logs")
        .order_by("-created_at")
    )
    taken = {a.job_id for a in apps}
    return {
        "in_depot": True,
        "candidate_id": candidate.id,
        "linkedin_handle": candidate.linkedin_handle,
        "profile_url": candidate.profile_url,
        "applications": [
            {
                "id": a.id,
                "job_id": a.job_id,
                "job_title": a.job.title,
                "activity_id": a.activity_id,
                "activity_name": a.activity.name,
                "used_activity_ids": a.used_activity_ids,
                "log_count": len(a.logs.all()),
            }
            for a in apps
        ],
        "available_jobs": [
            {"id": j.id, "title": j.title}
            for j in jobs_qs.exclude(id__in=taken).order_by("title")
        ],
        "activities": activities,
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated])
# GET /api/candidate_pipeline/?url= — eklenti inceleme formuna adayın iş akışlarını ve seçenekleri döner. Giriş şart.
def get_candidate_pipeline(request):
    company, err = _require_company(request)
    if err:
        return err
    handle = linkedin_handle_from_url(request.GET.get("url") or "")
    if not handle:
        return Response(
            {"error_code": "MISSING_PROFILE_URL", "message": "Profil URL’si zorunludur."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    candidate = Candidate.objects.filter(linkedin_handle=handle, company=company).first()
    outgoing = _pipeline_state(candidate, company=company)
    return Response(outgoing, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# POST ile depodaki adaya iş + aktivite atar. Giriş şart. Aday yoksa 404, aynı işe ikinci atama 409 döner.
def start_candidate_pipeline(request):
    company, err = _require_company(request)
    if err:
        return err
    payload = request.data if isinstance(request.data, dict) else {}
    handle = linkedin_handle_from_url(payload.get("url") or "")
    if not handle:
        return Response(
            {"error_code": "MISSING_PROFILE_URL", "message": "Profil URL’si zorunludur."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    candidate = Candidate.objects.filter(linkedin_handle=handle, company=company).first()
    if candidate is None:
        return Response(
            {
                "error_code": "NOT_IN_DEPOT",
                "message": "Aday şirket deposunda yok. Önce kaydedin.",
            },
            status=status.HTTP_404_NOT_FOUND,
        )
    try:
        job = Job.objects.get(pk=payload.get("job_id"), company=company)
        activity = Activity.objects.get(pk=payload.get("activity_id"))
    except (Job.DoesNotExist, Activity.DoesNotExist, ValueError, TypeError):
        return Response(
            {"error_code": "INVALID_SELECTION", "message": "İş ve aktivite seçilmeli."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    try:
        app = Application.objects.create(
            candidate=candidate, job=job, activity=activity, company=company
        )
    except IntegrityError:
        return Response(
            {
                "error_code": "ALREADY_ASSIGNED",
                "message": "Bu aday bu işe zaten atanmış.",
            },
            status=status.HTTP_409_CONFLICT,
        )
    _safe_print(f"BAŞVURU EKLENDİ: id={app.id} candidate={candidate.id} job={job.id}")
    return Response(_pipeline_state(candidate, company=company), status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# Mevcut başvurunun aktivitesini değiştirir. Giriş şart. Application.save log satırını da yazar.
def update_candidate_pipeline(request, app_id):
    company, err = _require_company(request)
    if err:
        return err
    payload = request.data if isinstance(request.data, dict) else {}
    app = (
        Application.objects.select_related("candidate", "job", "activity")
        .filter(pk=app_id, company=company)
        .first()
    )
    if app is None:
        return Response(
            {"error_code": "NOT_FOUND", "message": "İş akışı bulunamadı."},
            status=status.HTTP_404_NOT_FOUND,
        )
    try:
        activity = Activity.objects.get(pk=payload.get("activity_id"))
    except (Activity.DoesNotExist, ValueError, TypeError):
        return Response(
            {"error_code": "INVALID_SELECTION", "message": "Aktivite seçilmeli."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if activity.id in app.used_activity_ids:
        return Response(
            {"error_code": "ACTIVITY_ALREADY_USED", "message": USED_ACTIVITY_MSG},
            status=status.HTTP_400_BAD_REQUEST,
        )
    app.activity = activity
    app.save()
    _safe_print(f"BAŞVURU GÜNCELLENDİ: id={app.id} activity={activity.id}")
    return Response(_pipeline_state(app.candidate), status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# Son log adımını geri alır. Giriş şart. Tek adım kaldıysa başvuruyu siler; yanıt güncel pipeline state’tir.
def undo_candidate_pipeline(request, app_id):
    company, err = _require_company(request)
    if err:
        return err
    app = (
        Application.objects.select_related("candidate")
        .filter(pk=app_id, company=company)
        .first()
    )
    if app is None:
        return Response(
            {"error_code": "NOT_FOUND", "message": "İş akışı bulunamadı."},
            status=status.HTTP_404_NOT_FOUND,
        )
    candidate = app.candidate
    kept = app.undo_last_step()
    if kept:
        _safe_print(f"BAŞVURU GERİ ALINDI: id={app_id}")
    else:
        _safe_print(f"BAŞVURU GERİ ALINDI (ilk adım, kayıt kalktı): id={app_id}")
    return Response(_pipeline_state(candidate), status=status.HTTP_200_OK)


# Log zamanını ISO string yapar; timezone varsa korur.
def _log_changed_iso(dt):
    if not dt:
        return ""
    try:
        return dt.isoformat()
    except Exception:
        return str(dt)


# Süreç defteri: adayın işleri ve her işin log’u eskiden yeniye.
def _pipeline_ledger(candidate):
    apps = list(
        candidate.applications.select_related("job", "activity")
        .prefetch_related(
            Prefetch(
                "logs",
                queryset=ApplicationLog.objects.select_related("activity").order_by(
                    "changed_at", "id"
                ),
            )
        )
        .order_by("job__title", "id")
    )
    activities = [{"id": a.id, "name": a.name} for a in Activity.objects.order_by("id")]
    return {
        "candidate_id": candidate.id,
        "name": candidate.name or candidate.linkedin_handle,
        "linkedin_handle": candidate.linkedin_handle,
        "profile_url": candidate.profile_url,
        "activities": activities,
        "applications": [
            {
                "id": a.id,
                "job_id": a.job_id,
                "job_title": a.job.title,
                "activity_id": a.activity_id,
                "activity_name": a.activity.name,
                "used_activity_ids": a.used_activity_ids,
                "logs": [
                    {
                        "id": log.id,
                        "activity_id": log.activity_id,
                        "activity_name": log.activity.name,
                        "changed_at": _log_changed_iso(log.changed_at),
                    }
                    for log in a.logs.all()
                ],
            }
            for a in apps
        ],
    }


# Süreç listesi satırı: iş sayısı ve en son log özeti.
def _pipeline_candidate_item(candidate, application_count, last_log=None):
    return {
        "id": candidate.id,
        "name": candidate.name or candidate.linkedin_handle,
        "linkedin_handle": candidate.linkedin_handle,
        "profile_url": candidate.profile_url,
        "application_count": application_count,
        "last_job_title": last_log.job.title if last_log else "",
        "last_activity_name": last_log.activity.name if last_log else "",
        "last_changed_at": _log_changed_iso(last_log.changed_at) if last_log else "",
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
# Şirkette iş akışı olan adayları döner. Giriş şart.
def pipeline_candidates(request):
    company, err = _require_company(request)
    if err:
        return err
    qs = (
        Candidate.objects.filter(company=company)
        .annotate(
            application_count=Count("applications", distinct=True),
            last_changed=Max("applications__logs__changed_at"),
        )
        .filter(application_count__gt=0)
        .order_by("-last_changed", "name", "id")
    )
    candidates = list(qs)
    latest = {}
    if candidates:
        logs = (
            ApplicationLog.objects.filter(
                application__candidate_id__in=[c.id for c in candidates]
            )
            .select_related("job", "activity", "application")
            .order_by("-changed_at", "-id")
        )
        for log in logs:
            cid = log.application.candidate_id
            if cid not in latest:
                latest[cid] = log
    items = [
        _pipeline_candidate_item(c, c.application_count, latest.get(c.id))
        for c in candidates
    ]
    outgoing = {"candidates": items, "count": len(items)}
    return Response(outgoing, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# Tek adayın süreç defterini LinkedIn handle ile döner. Popup kişi kimliği için id kullanmaz. Giriş şart.
def pipeline_candidate_ledger_by_handle(request):
    company, err = _require_company(request)
    if err:
        return err
    handle = _single_handle_from_request(request)
    if not handle:
        outgoing = {"error_code": "MISSING_HANDLE", "message": "LinkedIn handle zorunludur."}
        return Response(outgoing, status=status.HTTP_400_BAD_REQUEST)
    candidate = Candidate.objects.filter(linkedin_handle=handle, company=company).first()
    if candidate is None:
        outgoing = {"error_code": "NOT_FOUND", "message": "Aday bulunamadı."}
        return Response(outgoing, status=status.HTTP_404_NOT_FOUND)
    if not candidate.applications.exists():
        outgoing = {"error_code": "NO_APPLICATIONS", "message": "Bu adayın iş akışı yok."}
        return Response(outgoing, status=status.HTTP_404_NOT_FOUND)
    outgoing = _pipeline_ledger(candidate)
    return Response(outgoing, status=status.HTTP_200_OK)


# reverse + dolu query parametreleriyle redirect üretir; boş değerler URL’ye yazılmaz.
def _redirect_query(name, args=None, **params):
    url = reverse(name, args=args or [])
    cleaned = {k: v for k, v in params.items() if v}
    if cleaned:
        url += "?" + urlencode(cleaned)
    return redirect(url)


# Şirketin aday indeksi: URL’ler, başvurusu olanlar, liste satırları (tam form yok).
def _saved_index_payload(company):
    qs = Candidate.objects.filter(company=company).annotate(
        application_count=Count("applications")
    )
    rows = []
    people = []
    for candidate in qs.order_by("-updated_at", "name", "id"):
        if not candidate.linkedin_handle:
            continue
        url = canonical_profile_url(candidate.linkedin_handle)
        rows.append((url, candidate.application_count))
        people.append(
            {
                "name": candidate.name or candidate.linkedin_handle,
                "linkedin_handle": candidate.linkedin_handle,
                "profile_url": url,
                "has_applications": bool(candidate.application_count),
                "updated_at": candidate.updated_at.isoformat() if candidate.updated_at else "",
            }
        )
    urls = [url for url, _ in rows]
    return {
        "urls": urls,
        "count": len(urls),
        "application_urls": [url for url, n in rows if n],
        "candidates": people,
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
# Şirketteki aday URL’leri ve liste özeti. Adaylar / pozisyonlar. Giriş şart.
# Tarama öncesi varlık kontrolü lookup_saved_profile_urls.
def list_saved_profile_urls(request):
    company, err = _require_company(request)
    if err:
        return err
    outgoing = _saved_index_payload(company)
    return Response(outgoing, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# POST /api/saved_profile_urls/lookup/ — verilen URL’ler bu şirketin deposunda mı.
# Token’daki şirket; gövde { "urls": [...] }. Yanıt { "results": [{ "url", "in_depot" }] }.
# Kullanım: popup tarama (tekil / toplu).
def lookup_saved_profile_urls(request):
    company, err = _require_company(request)
    if err:
        return err
    payload = request.data if isinstance(request.data, dict) else {}
    raw = payload.get("urls")
    if not isinstance(raw, list):
        raw = []
    items = []
    handles = []
    for item in raw:
        url = str(item or "").strip()
        handle = linkedin_handle_from_url(url)
        items.append((url, handle))
        if handle:
            handles.append(handle)
    existing = set()
    if handles:
        existing = set(
            Candidate.objects.filter(company=company, linkedin_handle__in=handles).values_list(
                "linkedin_handle", flat=True
            )
        )
    results = [
        {"url": url, "in_depot": bool(handle) and handle in existing}
        for url, handle in items
    ]
    outgoing = {"results": results}
    return Response(outgoing, status=status.HTTP_200_OK)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
# GET /api/saved_candidate/?url= — depo payload’ını popup inceleme modeline çevirir. Giriş şart.
def get_saved_candidate(request):
    company, err = _require_company(request)
    if err:
        return err
    handle = linkedin_handle_from_url(request.GET.get("url") or "")
    if not handle:
        return Response(
            {"error_code": "MISSING_PROFILE_URL", "message": "Profil URL’si zorunludur."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    candidate = Candidate.objects.filter(linkedin_handle=handle, company=company).first()
    if candidate is None:
        return Response(
            {"error_code": "NOT_FOUND", "message": "Aday şirket deposunda bulunamadı."},
            status=status.HTTP_404_NOT_FOUND,
        )
    return Response(
        {
            "id": candidate.id,
            "review_model": payload_to_review_model(
                candidate.payload,
                fallback_url=candidate.profile_url,
            ),
        },
        status=status.HTTP_200_OK,
    )


# Yazma ve liste uçları girişsiz 401.
def _auth_required():
    return Response(
        {
            "error_code": "AUTH_REQUIRED",
            "message": "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.",
        },
        status=status.HTTP_401_UNAUTHORIZED,
    )


# Depo HTML’den eklenen işlerin sahibi. Admin yoksa oluşturur (test; gerçek backend değil).
def _depot_admin_user():
    User = get_user_model()
    user, created = User.objects.get_or_create(
        username="Admin",
        defaults={"email": "admin@localhost", "is_staff": True, "is_superuser": True},
    )
    if created:
        user.set_unusable_password()
        user.save(update_fields=["password"])
    return user


# Popup isteğindeki kullanıcının şirketi. Yoksa 403.
def _require_company(request):
    company = company_of_account(getattr(request, "user", None))
    if company is None:
        return None, Response(
            {
                "error_code": "COMPANY_REQUIRED",
                "message": "Hesabınız bir şirkete bağlı değil.",
            },
            status=status.HTTP_403_FORBIDDEN,
        )
    return company, None


@api_view(["GET"])
@permission_classes([IsAuthenticated])
# Popup oturumu: user_id + şirket. Şirket yoksa 403 COMPANY_REQUIRED.
def session_me(request):
    company, err = _require_company(request)
    if err:
        return err
    return Response(
        {
            "user_id": request.user.id,
            "company_id": company.id,
            "company_name": company.name,
        },
        status=status.HTTP_200_OK,
    )


# Depo HTML şirket seçimi: Company X → hrxADMIN, Company Y → hryADMIN.
DEPOT_HTML_ACTORS = (
    ("Company X", "hrxADMIN"),
    ("Company Y", "hryADMIN"),
)
DEPOT_COMPANY_SESSION_KEY = "depot_company_id"
DEPOT_ALL_COMPANY_ID = 0


def _ensure_depot_html_actors():
    AuthUser = get_user_model()
    actors = []
    for company_name, username in DEPOT_HTML_ACTORS:
        company, _ = Company.objects.get_or_create(name=company_name)
        user, created = AuthUser.objects.get_or_create(
            username=username,
            defaults={"email": username, "is_staff": True},
        )
        if created:
            user.set_unusable_password()
            user.save(update_fields=["password"])
        elif not user.email:
            user.email = username
            user.save(update_fields=["email"])
        row, _ = CompanyUser.objects.get_or_create(account=user)
        if row.company_id != company.id:
            row.company = company
            row.save(update_fields=["company"])
        actors.append((company, user))
    return actors


# Seçilen şirket ve HTML aktörü. 0 = Hepsi (Company X + Y).
def _depot_html_scope(request):
    actors = _ensure_depot_html_actors()
    all_ids = [company.id for company, _user in actors]
    raw = request.session.get(DEPOT_COMPANY_SESSION_KEY)
    try:
        cid = int(raw)
    except (TypeError, ValueError):
        cid = None
    if cid == DEPOT_ALL_COMPANY_ID:
        return None, None, all_ids
    by_company_id = {company.id: (company, user) for company, user in actors}
    pair = by_company_id.get(cid)
    if pair is None:
        pair = actors[0]
        request.session[DEPOT_COMPANY_SESSION_KEY] = pair[0].id
        return pair[0], pair[1], [pair[0].id]
    return pair[0], pair[1], [pair[0].id]


def _depot_html_context(request):
    company, actor, _ids = _depot_html_scope(request)
    choices = [{"id": DEPOT_ALL_COMPANY_ID, "name": "Hepsi"}]
    choices.extend({"id": c.id, "name": c.name} for c, _ in _ensure_depot_html_actors())
    return {
        "depot_all": company is None,
        "depot_company": company,
        "depot_selected_id": DEPOT_ALL_COMPANY_ID if company is None else company.id,
        "depot_actor_name": "Hepsi" if company is None else actor.username,
        "depot_company_choices": choices,
    }


def _depot_render(request, template, extra=None):
    ctx = _depot_html_context(request)
    if extra:
        ctx.update(extra)
    return render(request, template, ctx)


@require_POST
def depot_select_company(request):
    actors = _ensure_depot_html_actors()
    try:
        cid = int(request.POST.get("company_id") or 0)
    except (TypeError, ValueError):
        cid = 0
    allowed = {DEPOT_ALL_COMPANY_ID} | {company.id for company, _ in actors}
    if cid in allowed:
        request.session[DEPOT_COMPANY_SESSION_KEY] = cid
    next_path = request.POST.get("next") or "/"
    if next_path.startswith("/jobs"):
        return redirect("depot_jobs")
    if next_path.startswith("/activities"):
        return redirect("depot_activities")
    if next_path.startswith("/applications"):
        return redirect("depot_applications")
    if next_path.startswith("/logs"):
        return redirect("depot_logs")
    return redirect("depot")


# Popup silme: sahip + başvurusuz. Değilse neden kodu ve hover metni (buton gizlenmez, pasif kalır).
def _job_delete_meta(job, request, application_count):
    user = getattr(request, "user", None) if request is not None else None
    if not user or not user.is_authenticated:
        return False, "NOT_LOGGED_IN", "Silmek için giriş yapın."
    if job.created_by_id != user.id:
        return (
            False,
            "NOT_OWNER",
            "Bu pozisyonu siz eklemediniz. Yalnızca kendi eklediğiniz pozisyonlar silinir.",
        )
    if application_count:
        return (
            False,
            "HAS_APPLICATIONS",
            "Bu pozisyonda başvuru var. Silmek için önce başvuruları kaldırın.",
        )
    return True, None, None


# Silinebilir mi diye meta’nın ilk alanını döner; DELETE kontrolü için.
def _job_can_delete(job, request, application_count):
    can_delete, _, _ = _job_delete_meta(job, request, application_count)
    return can_delete


# Tek iş satırını eklenti listesi için id, başlık, başvuru, silinebilirlik ve gerekçe olarak döner.
def _job_list_item(job, application_count, request=None):
    can_delete, reason_code, reason_text = _job_delete_meta(
        job, request, application_count
    )
    req = _normalize_requirements(job.requirements)
    return {
        "id": job.id,
        "title": job.title,
        "application_count": application_count,
        "has_requirements": not requirements_are_empty(req),
        "can_delete": can_delete,
        "delete_reason_code": reason_code,
        "delete_reason": reason_text or "",
    }


# İş detayını atanmış / atanabilir adaylarla üretir. Yalnızca bu işin şirketi.
def _job_detail_payload(job):
    apps = list(
        job.applications.select_related("candidate", "activity").order_by("-created_at")
    )
    taken_ids = [a.candidate_id for a in apps]
    available = Candidate.objects.filter(company_id=job.company_id).exclude(
        id__in=taken_ids
    ).order_by("name", "linkedin_handle")
    req = _normalize_requirements(job.requirements)
    has_req = not requirements_are_empty(req)
    return {
        "id": job.id,
        "title": job.title,
        "application_count": len(apps),
        "requirements": req,
        "has_requirements": has_req,
        "applications": [
            {
                "id": a.id,
                "candidate_id": a.candidate_id,
                "candidate_name": a.candidate.name or a.candidate.linkedin_handle,
                "linkedin_handle": a.candidate.linkedin_handle,
                "profile_url": a.candidate.profile_url,
                "activity_id": a.activity_id,
                "activity_name": a.activity.name,
            }
            for a in apps
        ],
        "available_candidates": [
            {
                "id": c.id,
                "name": c.name or c.linkedin_handle,
                "linkedin_handle": c.linkedin_handle,
                "profile_url": c.profile_url,
                "updated_at": c.updated_at.isoformat() if c.updated_at else "",
                "matches_requirements": (
                    True
                    if not has_req
                    else candidate_matches_requirements(c.payload, req)
                ),
            }
            for c in available
        ],
        "activities": [
            {"id": a.id, "name": a.name} for a in Activity.objects.order_by("id")
        ],
    }


@api_view(["GET", "POST"])
@permission_classes([IsAuthenticated])
# GET/POST pozisyon listesi. Giriş şart; POST’ta boş veya aynı başlıkta 400 verir.
def jobs_collection(request):
    company, err = _require_company(request)
    if err:
        return err
    if request.method == "POST":
        if not request.user.is_authenticated:
            return _auth_required()
        payload = request.data if isinstance(request.data, dict) else {}
        title = (payload.get("title") or "").strip()
        if not title:
            return Response(
                {"error_code": "EMPTY_TITLE", "message": "Pozisyon adı boş olamaz."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if Job.objects.filter(company=company, title__iexact=title).exists():
            return Response(
                {
                    "error_code": "JOB_EXISTS",
                    "message": f"Bu pozisyon zaten var: {title}",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        owner = request.user
        req = _requirements_from_payload(payload)
        try:
            job = Job.objects.create(
                title=title,
                created_by=owner,
                company=company,
                requirements=req,
            )
        except IntegrityError:
            return Response(
                {
                    "error_code": "JOB_EXISTS",
                    "message": f"Bu pozisyon zaten var: {title}",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        _safe_print(
            f"İŞ EKLENDİ: {job.title} (id={job.id}) created_by={getattr(owner, 'id', None)} requirements={job.requirements}"
        )
        return Response(_job_list_item(job, 0, request), status=status.HTTP_201_CREATED)

    jobs = Job.objects.filter(company=company).annotate(application_count=Count("applications")).order_by("id")
    items = [_job_list_item(job, job.application_count, request) for job in jobs]
    return Response({"jobs": items, "count": len(items)}, status=status.HTTP_200_OK)


@api_view(["GET", "POST", "PATCH", "DELETE"])
@permission_classes([IsAuthenticated])
# GET/POST tek pozisyonun şirket adaylarını döner.
# PATCH gereklilikleri günceller; mevcut atamalara dokunmaz.
# DELETE yalnızca oluşturanın başvurusuz işini siler (409/403). Giriş şart.
def job_resource(request, pk):
    company, err = _require_company(request)
    if err:
        return err
    job = Job.objects.filter(pk=pk, company=company).first()
    if job is None:
        return Response(
            {"error_code": "NOT_FOUND", "message": "Pozisyon bulunamadı."},
            status=status.HTTP_404_NOT_FOUND,
        )
    if request.method == "PATCH":
        payload = request.data if isinstance(request.data, dict) else {}
        job.requirements = _requirements_from_payload(payload)
        job.save(update_fields=["requirements"])
        _safe_print(
            f"İŞ GÜNCELLENDİ: {job.title} (id={job.id}) requirements={job.requirements}"
        )
        outgoing = _job_detail_payload(job)
        return Response(outgoing, status=status.HTTP_200_OK)
    if request.method == "DELETE":
        if not request.user.is_authenticated:
            return _auth_required()
        app_count = job.applications.count()
        if app_count:
            return Response(
                {
                    "error_code": "HAS_APPLICATIONS",
                    "message": "Bu pozisyonda başvuru var. Silinemez.",
                },
                status=status.HTTP_409_CONFLICT,
            )
        if not _job_can_delete(job, request, app_count):
            return Response(
                {
                    "error_code": "NOT_OWNER",
                    "message": "Yalnızca kendi eklediğiniz pozisyonları silebilirsiniz.",
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        title = job.title
        job.delete()
        _safe_print(f"İŞ SİLİNDİ: {title} (id={pk})")
        return Response({"ok": True}, status=status.HTTP_200_OK)
    outgoing = _job_detail_payload(job)
    return Response(outgoing, status=status.HTTP_200_OK)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# Pozisyona bir veya birden fazla aday atar. Giriş şart. assignments veya tek çift kabul eder.
def job_assign_candidate(request, pk):
    if not request.user.is_authenticated:
        return _auth_required()
    company, err = _require_company(request)
    if err:
        return err
    job = get_object_or_404(Job, pk=pk, company=company)
    payload = request.data if isinstance(request.data, dict) else {}
    raw = payload.get("assignments")
    if isinstance(raw, list):
        pairs = raw
    else:
        pairs = [
            {
                "handle": payload.get("handle") or payload.get("linkedin_handle") or "",
                "activity_id": payload.get("activity_id"),
            }
        ]
    if not pairs:
        return Response(
            {"error_code": "INVALID_SELECTION", "message": "En az bir aday seçilmeli."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    taken = set(job.applications.values_list("candidate_id", flat=True))
    created = 0
    try:
        with transaction.atomic():
            for item in pairs:
                if not isinstance(item, dict):
                    raise ValueError("invalid")
                try:
                    handle = linkedin_handle_from_url(
                        str(item.get("handle") or item.get("linkedin_handle") or "")
                    )
                    if not handle:
                        raise ValueError("invalid")
                    candidate = Candidate.objects.get(
                        linkedin_handle=handle, company=company
                    )
                    activity = Activity.objects.get(pk=item.get("activity_id"))
                except (Candidate.DoesNotExist, Activity.DoesNotExist, ValueError, TypeError):
                    raise ValueError("invalid")
                if candidate.id in taken:
                    continue
                Application.objects.create(
                    candidate=candidate, job=job, activity=activity, company=company
                )
                taken.add(candidate.id)
                created += 1
                _safe_print(f"BAŞVURU EKLENDİ: candidate={candidate.id} job={job.id} activity={activity.id}")
    except ValueError:
        return Response(
            {"error_code": "INVALID_SELECTION", "message": "Aday ve aktivite seçilmeli."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except IntegrityError:
        return Response(
            {
                "error_code": "ALREADY_ASSIGNED",
                "message": "Bazı adaylar bu pozisyona zaten atanmış.",
            },
            status=status.HTTP_409_CONFLICT,
        )

    if created == 0:
        return Response(
            {"error_code": "NOTHING_TO_ASSIGN", "message": "Atanacak yeni aday yok."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    outgoing = _job_detail_payload(job)
    return Response(outgoing, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
# Eklentiden gelen aday JSON’unu kaydeder. Giriş şart.
# check_only=true ise yalnızca URL bakılır; kayıt yazılmaz. Aynı handle varsa EMPLOYEE_EXISTS.
# check_only yoksa aynı handle override olmadan EMPLOYEE_EXISTS döner.
def receive_scraped_data(request):
    company, err = _require_company(request)
    if err:
        return err
    payload = json.loads(json.dumps(request.data))
    override = False
    check_only = False
    if isinstance(payload, dict):
        override = bool(payload.pop("override", False))
        check_only = bool(payload.pop("check_only", False))

    handle = handle_from_record(payload)
    incoming_url = canonical_profile_url(handle)
    existing = (
        Candidate.objects.filter(linkedin_handle=handle, company=company).first()
        if handle
        else None
    )

    if check_only:
        if not handle:
            return Response(
                {
                    "error_code": "MISSING_PROFILE_URL",
                    "message": "Profil URL’si zorunludur.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        if existing is not None:
            name = existing.name or display_name_from_record(payload)
            return Response(
                {
                    "error_code": "EMPLOYEE_EXISTS",
                    "message": "Bu profil bu şirkette zaten kayıtlı.",
                    "name": name,
                    "full_name": name,
                    "profile_url": incoming_url or existing.profile_url,
                    "profileUrl": incoming_url or existing.profile_url,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        return Response({"exists": False}, status=status.HTTP_200_OK)

    if existing is not None and not override:
        name = existing.name or display_name_from_record(payload)
        return Response(
            {
                "error_code": "EMPLOYEE_EXISTS",
                "message": "Bu profil bu şirkette zaten kayıtlı.",
                "name": name,
                "full_name": name,
                "profile_url": incoming_url or existing.profile_url,
                "profileUrl": incoming_url or existing.profile_url,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    if not handle:
        return Response(
            {
                "error_code": "MISSING_PROFILE_URL",
                "message": "Profil URL’si zorunludur.",
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    name = display_name_from_record(payload)
    email = email_from_record(payload)
    replaced = 0

    if existing is not None:
        existing.name = name
        existing.email = email
        existing.payload = payload
        existing.save(update_fields=["name", "email", "payload", "updated_at"])
        replaced = 1
        _safe_print(f"AYNI PROFİL GÜNCELLENDİ: {handle} (id={existing.id})")
        message = "Mevcut aday kaydı güncellendi."
        candidate = existing
    else:
        candidate = Candidate.objects.create(
            linkedin_handle=handle,
            name=name,
            email=email,
            payload=payload,
            company=company,
        )
        _safe_print(f"YENİ ADAY YAZILDI: {handle} (id={candidate.id})")
        message = "Veri başarıyla kaydedildi!"

    return Response(
        {
        "status": "success", 
            "message": message,
            "replaced": replaced,
            "id": candidate.id,
            "linkedin_handle": candidate.linkedin_handle,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([AllowAny])
# Test JWT girişi: email alanını username’e kopyalar, TokenObtainPair üretir.
def debug_login_view(request):
    payload = request.data if isinstance(getattr(request, "data", None), dict) else {}
    _safe_print("\n--- GİRİŞ İSTEĞİNDEN GELEN JSON ---")
    _safe_print(_body_for_log(payload))
    _safe_print("-----------------------------------")

    data = dict(payload)
    if "email" in data and "username" not in data:
        data["username"] = data["email"]
        
    serializer = TokenObtainPairSerializer(data=data)
    try:
        serializer.is_valid(raise_exception=True)
        _safe_print("GİRİŞ BAŞARILI: Token üretildi.\n")
        return Response(serializer.validated_data, status=status.HTTP_200_OK)
    except Exception:
        _safe_print("GİRİŞ BAŞARISIZ! Bilgiler hatalı.\n")
        return Response({"detail": "Giriş bilgileri hatalı."}, status=status.HTTP_400_BAD_REQUEST)


# Depo aday listesini çizer; q ile isim/handle/e-posta arar. Silme hatası err query’den gelir.
def depot_page(request):
    from django.db.models import Q

    company, _actor, company_ids = _depot_html_scope(request)
    q = (request.GET.get("q") or "").strip()
    qs = Candidate.objects.filter(company_id__in=company_ids).select_related("company").annotate(application_count=Count("applications"))
    if q:
        qs = qs.filter(
            Q(name__icontains=q) | Q(linkedin_handle__icontains=q) | Q(email__icontains=q)
        )
    return _depot_render(
        request,
        "receiver/depot.html",
        {
            "candidates": qs,
            "count": qs.count(),
            "q": q,
            "total": Candidate.objects.filter(company_id__in=company_ids).count(),
            "error": request.GET.get("err") or "",
        },
    )


# İş ilanlarını listeler; POST ile yeni başlık ekler, aynı isimde tekrar oluşturmaz.
def depot_jobs_page(request):
    company, actor, company_ids = _depot_html_scope(request)
    error = ""
    if request.method == "POST":
        title = (request.POST.get("title") or "").strip()
        if company is None:
            error = "İş eklemek için Company X veya Company Y seçin."
        elif not title:
            error = "İş tanımı boş olamaz."
        elif Job.objects.filter(company=company, title__iexact=title).exists():
            error = f"Bu iş zaten var: {title}"
        else:
            job = Job.objects.create(
                title=title, created_by=actor, company=company
            )
            _safe_print(f"İŞ EKLENDİ: {job.title} (id={job.id}) created_by={actor.username}")
            return redirect("depot_jobs")

    jobs = Job.objects.filter(company_id__in=company_ids).select_related("company").order_by("id")
    return _depot_render(
        request,
        "receiver/depot_jobs.html",
        {
            "jobs": jobs,
            "total": jobs.count(),
            "error": error,
        },
    )


@require_POST
# İşi ve ona bağlı başvuruları siler (CASCADE); ardından iş listesine döner.
def depot_job_delete(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    job = get_object_or_404(Job, pk=pk, company_id__in=company_ids)
    title = job.title
    app_count = job.applications.count()
    job.delete()
    _safe_print(f"İŞ SİLİNDİ: {title} (id={pk}, applications={app_count})")
    return redirect("depot_jobs")


# İş detayı: atanmış adaylar, henüz atanmamışlar ve atama paneli için aktiviteler.
def depot_job_detail(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    job = get_object_or_404(
        Job.objects.select_related("company"), pk=pk, company_id__in=company_ids
    )
    apps = job.applications.select_related("candidate", "activity").order_by("-created_at")
    taken_ids = apps.values_list("candidate_id", flat=True)
    available = Candidate.objects.filter(company=job.company).exclude(
        id__in=taken_ids
    ).order_by("name", "linkedin_handle")
    ok = request.GET.get("ok")
    success = PIPELINE_OK.get(ok, "")
    return _depot_render(
        request,
        "receiver/depot_job_detail.html",
        {
            "job": job,
            "applications": apps,
            "available_candidates": available,
            "activities": Activity.objects.order_by("id"),
            "success": success,
            "error": request.GET.get("err") or "",
        },
    )


@require_POST
# Seçilen adayları bu işe aktiviteyle atar. Eksik seçim veya çakışmada detaya hata query’si ile döner.
def depot_job_assign(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    job = get_object_or_404(Job, pk=pk, company_id__in=company_ids)
    candidate_ids = request.POST.getlist("candidate_id")
    if not candidate_ids:
        return _redirect_query("depot_job_detail", [pk], err="En az bir aday seçilmeli.")

    taken = set(job.applications.values_list("candidate_id", flat=True))
    created = 0
    try:
        with transaction.atomic():
            for raw_id in candidate_ids:
                try:
                    candidate = Candidate.objects.get(pk=raw_id, company=job.company)
                    activity = Activity.objects.get(pk=request.POST.get(f"activity_{raw_id}"))
                except (Candidate.DoesNotExist, Activity.DoesNotExist, ValueError, TypeError):
                    raise ValueError("Her aday için aktivite seçilmeli.")
                if candidate.id in taken:
                    continue
                Application.objects.create(
                    candidate=candidate, job=job, activity=activity, company=job.company
                )
                taken.add(candidate.id)
                created += 1
                _safe_print(f"BAŞVURU EKLENDİ: candidate={candidate.id} job={job.id} activity={activity.id}")
    except ValueError as e:
        return _redirect_query("depot_job_detail", [pk], err=str(e))
    except IntegrityError:
        return _redirect_query(
            "depot_job_detail",
            [pk],
            err="Bazı adaylar bu işe zaten atanmış.",
        )

    if created == 0:
        return _redirect_query("depot_job_detail", [pk], err="Atanacak yeni aday yok.")
    return _redirect_query("depot_job_detail", [pk], ok="assigned")


# Aktivite listesini gösterir; POST ile yeni ad ekler, aynı isimde tekrar oluşturmaz.
def depot_activities_page(request):
    _depot_html_scope(request)
    error = request.GET.get("error") or ""
    if request.method == "POST":
        name = (request.POST.get("name") or "").strip()
        if not name:
            error = "Aktivite adı boş olamaz."
        elif Activity.objects.filter(name__iexact=name).exists():
            error = f"Bu aktivite zaten var: {name}"
        else:
            activity = Activity.objects.create(name=name)
            _safe_print(f"AKTİVİTE EKLENDİ: {activity.name} (id={activity.id})")
            return redirect("depot_activities")

    activities = Activity.objects.all().order_by("id")
    return _depot_render(
        request,
        "receiver/depot_activities.html",
        {
            "activities": activities,
            "total": activities.count(),
            "error": error,
        },
    )


@require_POST
# Aktiviteyi siler. Bir başvuruda kullanılıyorsa PROTECT nedeniyle silinmez, uyarı döner.
def depot_activity_delete(request, pk):
    activity = get_object_or_404(Activity, pk=pk)
    name = activity.name
    try:
        activity.delete()
    except ProtectedError:
        _safe_print(f"AKTİVİTE SİLİNEMEDİ (kullanımda): {name} (id={pk})")
        return redirect(
            reverse("depot_activities")
            + "?"
            + urlencode({"error": "Bu aktivite bir başvuruda kullanılıyor. Silinemez."})
        )
    _safe_print(f"AKTİVİTE SİLİNDİ: {name} (id={pk})")
    return redirect("depot_activities")


# Tüm aday×iş başvurularını listeler; satırdan aktivite değişimi, geri al ve silme buradan yapılır.
def depot_applications_page(request):
    _company, _actor, company_ids = _depot_html_scope(request)
    apps = (
        Application.objects.filter(company_id__in=company_ids)
        .select_related("candidate", "job", "activity", "company")
        .prefetch_related("logs")
        .annotate(log_count=Count("logs"))
        .order_by("-created_at")
    )
    return _depot_render(
        request,
        "receiver/depot_applications.html",
        {
            "applications": apps,
            "total": apps.count(),
            "activities": Activity.objects.order_by("id"),
            "error": request.GET.get("err") or "",
        },
    )


@require_POST
# Başvuru listesinden gelen aktivite değişikliğini kaydeder; Application.save log üretir.
def depot_application_update(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    app = get_object_or_404(Application, pk=pk, company_id__in=company_ids)
    try:
        activity = Activity.objects.get(pk=request.POST.get("activity_id"))
    except (Activity.DoesNotExist, ValueError, TypeError):
        return _redirect_query("depot_applications", err="Aktivite seçilmeli.")
    if activity.id in app.used_activity_ids:
        return _redirect_query("depot_applications", err=USED_ACTIVITY_MSG)
    app.activity = activity
    app.save()
    _safe_print(f"BAŞVURU GÜNCELLENDİ: id={app.id} activity={activity.id}")
    return redirect("depot_applications")


@require_POST
# Son log adımını geri alır; önceki aktivite yüklenir. Tek log varsa başvuru silinir.
def depot_application_undo(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    app = get_object_or_404(Application, pk=pk, company_id__in=company_ids)
    app_id = app.id
    kept = app.undo_last_step()
    if kept:
        app.refresh_from_db()
        _safe_print(f"BAŞVURU GERİ ALINDI: id={app_id} activity={app.activity_id}")
    else:
        _safe_print(f"BAŞVURU GERİ ALINDI (ilk adım, kayıt kalktı): id={app_id}")
    return redirect("depot_applications")


@require_POST
# Başvuruyu ve bağlı log satırlarını siler; aday ve iş kayıtları durur.
def depot_application_delete(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    app = get_object_or_404(Application, pk=pk, company_id__in=company_ids)
    app_id = app.id
    app.delete()
    _safe_print(f"BAŞVURU SİLİNDİ: id={app_id}")
    return redirect("depot_applications")


# Statü geçmişini listeler. Aday / iş / aktivite GET filtresi; buradan adım eklenmez.
def depot_logs_page(request):
    from django.db.models import Q

    _company, _actor, company_ids = _depot_html_scope(request)
    q = (request.GET.get("q") or "").strip()
    job_id = (request.GET.get("job") or "").strip()
    activity_id = (request.GET.get("activity") or "").strip()

    logs = ApplicationLog.objects.filter(company_id__in=company_ids).select_related(
        "application", "application__candidate", "job", "activity", "company"
    ).order_by("-changed_at")
    total = logs.count()
    if q:
        logs = logs.filter(
            Q(application__candidate__name__icontains=q)
            | Q(application__candidate__linkedin_handle__icontains=q)
        )
    if job_id.isdigit():
        logs = logs.filter(job_id=int(job_id))
    else:
        job_id = ""
    if activity_id.isdigit():
        logs = logs.filter(activity_id=int(activity_id))
    else:
        activity_id = ""

    return _depot_render(
        request,
        "receiver/depot_logs.html",
        {
            "logs": logs,
            "shown": logs.count(),
            "total": total,
            "q": q,
            "job_id": job_id,
            "activity_id": activity_id,
            "jobs": Job.objects.filter(company_id__in=company_ids)
            .select_related("company")
            .order_by("company__name", "title"),
            "activities": Activity.objects.order_by("id"),
            "filtered": bool(q or job_id or activity_id),
        },
    )


@require_POST
# Tek bir geçmiş satırını siler; başvurunun güncel aktivitesine dokunmaz.
def depot_log_delete(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    log = get_object_or_404(ApplicationLog, pk=pk, company_id__in=company_ids)
    log_id = log.id
    log.delete()
    _safe_print(f"LOG SİLİNDİ: id={log_id}")
    return redirect("depot_logs")


@require_POST
# Depodan adayı siler. İş başvurusu varsa engeller; önce başvuruların kaldırılması gerekir.
def depot_candidate_delete(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    candidate = get_object_or_404(Candidate, pk=pk, company_id__in=company_ids)
    app_count = candidate.applications.count()
    if app_count:
        _safe_print(f"ADAY SİLİNEMEDİ (başvuru var): {candidate.linkedin_handle} (id={pk})")
        return _redirect_query(
            "depot",
            err="Bu adayın iş başvurusu var. Silmek için önce başvurularını kaldırın.",
        )
    handle = candidate.linkedin_handle
    candidate.delete()
    _safe_print(f"ADAY SİLİNDİ: {handle} (id={pk})")
    return redirect("depot")


@require_POST
# Aday detay formundan iş + aktivite atar. Çakışma veya eksik seçimde detaya hata ile döner.
def depot_candidate_start_process(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    candidate = get_object_or_404(Candidate, pk=pk, company_id__in=company_ids)
    try:
        job = Job.objects.get(pk=request.POST.get("job_id"), company=candidate.company)
        activity = Activity.objects.get(pk=request.POST.get("activity_id"))
    except (Job.DoesNotExist, Activity.DoesNotExist, ValueError, TypeError):
        return _redirect_query("depot_detail", [pk], err="İş ve aktivite seçilmeli.")
    try:
        app = Application.objects.create(
            candidate=candidate, job=job, activity=activity, company=candidate.company
        )
    except IntegrityError:
        return _redirect_query("depot_detail", [pk], err="Bu aday bu işe zaten atanmış.")
    _safe_print(f"BAŞVURU EKLENDİ: id={app.id} candidate={candidate.id} job={job.id}")
    return _redirect_query("depot_detail", [pk], ok="started")


@require_POST
# Aday detayındaki mevcut başvurunun aktivitesini günceller; log Application.save ile yazılır.
def depot_candidate_update_application(request, pk, app_id):
    _company, _actor, company_ids = _depot_html_scope(request)
    candidate = get_object_or_404(Candidate, pk=pk, company_id__in=company_ids)
    app = get_object_or_404(Application, pk=app_id, candidate=candidate)
    try:
        activity = Activity.objects.get(pk=request.POST.get("activity_id"))
    except (Activity.DoesNotExist, ValueError, TypeError):
        return _redirect_query("depot_detail", [pk], err="Aktivite seçilmeli.")
    if activity.id in app.used_activity_ids:
        return _redirect_query("depot_detail", [pk], err=USED_ACTIVITY_MSG)
    app.activity = activity
    app.save()
    _safe_print(f"BAŞVURU GÜNCELLENDİ: id={app.id} activity={activity.id}")
    return _redirect_query("depot_detail", [pk], ok="updated")


# Popup inceleme formuna benzer aday detayını çizer. POST form JSON’unu payload’a yazar; handle çakışmasını reddeder.
def depot_candidate_detail(request, pk):
    _company, _actor, company_ids = _depot_html_scope(request)
    candidate = get_object_or_404(
        Candidate.objects.select_related("company"), pk=pk, company_id__in=company_ids
    )
    error = ""
    success = ""

    if request.method == "POST":
        raw = request.POST.get("payload_json", "")
        try:
            data = json.loads(raw)
        except json.JSONDecodeError as e:
            error = f"Geçersiz JSON: {e}"
        else:
            if not isinstance(data, dict):
                error = "JSON bir obje olmalıdır."
            else:
                new_handle = handle_from_record(data) or candidate.linkedin_handle
                if not new_handle:
                    error = "Profil URL / handle bulunamadı."
                elif (
                    new_handle != candidate.linkedin_handle
                    and Candidate.objects.filter(
                        linkedin_handle=new_handle, company=candidate.company
                    )
                    .exclude(pk=candidate.pk)
                    .exists()
                ):
                    error = f"Handle zaten kullanımda: /{new_handle}"
                else:
                    candidate.linkedin_handle = new_handle
                    candidate.name = display_name_from_record(data)
                    candidate.email = email_from_record(data)
                    candidate.payload = data
                    candidate.save()
                    success = "Kaydedildi."
                    candidate.refresh_from_db()

    review_model = payload_to_review_model(
        candidate.payload,
        fallback_url=candidate.profile_url,
    )
    if not success:
        success = PIPELINE_OK.get(request.GET.get("ok"), "")
    if not error:
        error = request.GET.get("err") or ""

    apps = candidate.applications.select_related("job", "activity").prefetch_related("logs").order_by("-created_at")
    taken_job_ids = apps.values_list("job_id", flat=True)
    return _depot_render(
        request,
        "receiver/depot_detail.html",
        {
            "candidate": candidate,
            "review_model": review_model,
            "payload_pretty": json.dumps(candidate.payload, indent=2, ensure_ascii=False),
            "error": error,
            "success": success,
            "applications": apps,
            "available_jobs": Job.objects.filter(company=candidate.company)
            .exclude(id__in=taken_job_ids)
            .order_by("title"),
            "activities": Activity.objects.order_by("id"),
        },
    )

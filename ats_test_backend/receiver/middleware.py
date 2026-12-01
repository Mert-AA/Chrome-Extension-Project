# /api/ isteklerinin gelen ve giden gövdesini runserver terminaline basar.
# View içindeki tek tek _log_api_io çağrılarına bağlı kalmaz.
# Kullanım: config.settings MIDDLEWARE (ApiIoLogMiddleware).

import json

from django.utils.deprecation import MiddlewareMixin


# Ham istek gövdesini JSON veya metin olarak okur; GET’te query ekler.
# Kullanım: ApiIoLogMiddleware.process_response.
def _incoming_from_request(request):
    query = {}
    try:
        query = request.GET.dict() if request.GET else {}
    except Exception:
        query = {}
    raw = b""
    try:
        raw = request.body or b""
    except Exception:
        raw = b""
    parsed = None
    if raw:
        text = raw.decode("utf-8", errors="replace")
        try:
            parsed = json.loads(text)
        except Exception:
            parsed = text[:4000]
    if query and parsed not in (None, "", {}):
        return {"query": query, "body": parsed}
    if query:
        return {"query": query} if parsed in (None, "", {}) else {"query": query, "body": parsed}
    if parsed in (None, ""):
        return {}
    return parsed


# Yanıt içeriğini JSON veya kısa metin olarak okur.
# Kullanım: ApiIoLogMiddleware.process_response.
def _outgoing_from_response(response):
    if getattr(response, "streaming", False):
        return "<streaming>"
    content = getattr(response, "content", b"") or b""
    if not content:
        return ""
    text = content.decode("utf-8", errors="replace")
    try:
        return json.loads(text)
    except Exception:
        return text[:4000]


class ApiIoLogMiddleware(MiddlewareMixin):
    # /api/ dışı (admin, depo HTML, static) sessiz kalır.
    # Kullanım: Django MIDDLEWARE zinciri.
    def process_response(self, request, response):
        path = getattr(request, "path", "") or ""
        if not path.startswith("/api/"):
            return response
        from .views import _log_api_io

        full = getattr(request, "get_full_path", lambda: path)()
        _log_api_io(
            getattr(request, "method", "?") or "?",
            full,
            _incoming_from_request(request),
            _outgoing_from_response(response),
            getattr(response, "status_code", None),
        )
        return response

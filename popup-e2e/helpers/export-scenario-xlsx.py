# Canvas CASES → Popup_E2E_Senaryo_Katalogu.xlsx
import re
from collections import Counter
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

ROOT = Path(__file__).resolve().parents[1]
CANVAS = Path.home() / ".cursor" / "projects" / "c-Users-Mert-Desktop-Project" / "canvases" / "popup-e2e-tam-senaryo.canvas.tsx"
OUT = ROOT / "Popup_E2E_Senaryo_Katalogu.xlsx"

PHASE_TR = {
    "login": "Giriş",
    "panel": "Panel",
    "scrape": "Tarama",
    "history": "Adaylar",
    "jobs": "Pozisyonlar",
    "jobDetail": "Pozisyon detay",
    "processes": "Süreçler",
    "review": "İnceleme",
    "session": "Oturum",
}

PAT = re.compile(
    r'\{\s*id:\s*"(S\d+)",\s*phase:\s*"([^"]+)",\s*name:\s*"((?:\\.|[^"\\])*)",'
    r'\s*given:\s*"((?:\\.|[^"\\])*)",\s*action:\s*"((?:\\.|[^"\\])*)",'
    r'\s*expect:\s*"((?:\\.|[^"\\])*)"\s*\}',
    re.S,
)


def unesc(s: str) -> str:
    return (
        s.replace("\\n", "\n")
        .replace('\\"', '"')
        .replace("\\'", "'")
        .replace("\\\\", "\\")
    )


def main() -> None:
    text = CANVAS.read_text(encoding="utf-8")
    rows = [[unesc(g) for g in m.groups()] for m in PAT.finditer(text)]
    if not rows:
        raise SystemExit("No CASES parsed from canvas")

    wb = Workbook()
    meta = wb.active
    meta.title = "Ozet"
    meta.append(["Popup E2E Senaryo Katalogu"])
    meta.append(["Kaynak", "popup-e2e-tam-senaryo.canvas.tsx + Project_Talent_Trove"])
    meta.append(["Senaryo sayisi", len(rows)])
    meta.append(["Aralik", f"{rows[0][0]}–{rows[-1][0]}"])
    meta.append([
        "Not",
        "Header Yenile; Adaylar checkbox/bulk; scrape #scrapeReviewPanel; chrome.windows yok",
    ])
    meta.append([])
    meta.append(["Faz", "Adet"])
    counts = Counter(PHASE_TR.get(r[1], r[1]) for r in rows)
    for key, val in counts.items():
        meta.append([key, val])
    meta.column_dimensions["A"].width = 28
    meta.column_dimensions["B"].width = 72

    ws = wb.create_sheet("Senaryo Katalogu")
    headers = ["ID", "Faz", "Ad", "Verilen", "Eylem", "Beklenen"]
    ws.append(headers)
    header_fill = PatternFill("solid", fgColor="1F4E79")
    header_font = Font(color="FFFFFF", bold=True)
    thin = Border(
        left=Side(style="thin", color="D0D7DE"),
        right=Side(style="thin", color="D0D7DE"),
        top=Side(style="thin", color="D0D7DE"),
        bottom=Side(style="thin", color="D0D7DE"),
    )
    for col, _ in enumerate(headers, 1):
        cell = ws.cell(1, col)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(vertical="center", wrap_text=True)

    for id_, phase, name, given, action, expect in rows:
        ws.append([id_, PHASE_TR.get(phase, phase), name, given, action, expect])

    for row in ws.iter_rows(min_row=2, max_row=ws.max_row, max_col=6):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.border = thin

    ws.column_dimensions["A"].width = 8
    ws.column_dimensions["B"].width = 16
    ws.column_dimensions["C"].width = 28
    ws.column_dimensions["D"].width = 36
    ws.column_dimensions["E"].width = 28
    ws.column_dimensions["F"].width = 70
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:F{ws.max_row}"

    wb.save(OUT)
    print(f"wrote {OUT} ({len(rows)} cases, {rows[0][0]}–{rows[-1][0]})")


if __name__ == "__main__":
    main()

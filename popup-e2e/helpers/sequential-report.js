const fs = require("fs");
const path = require("path");

const REPORT_FILE = path.join(__dirname, "..", "playwright-report", "index.html");
const TESTS_DIR = path.join(__dirname, "..", "tests");
const LAST_RUN = path.join(__dirname, "..", "test-results", ".last-run.json");
const MARK_START = "<!-- TT-SEQ-START -->";
const MARK_END = "<!-- TT-SEQ-END -->";
const MAX_S = 205;
const PHASES = [
  { from: 1, to: 11, label: "Giriş / Panel" },
  { from: 12, to: 42, label: "Tarama" },
  { from: 43, to: 77, label: "Adaylar" },
  { from: 78, to: 99, label: "Pozisyonlar" },
  { from: 100, to: 124, label: "Pozisyon detay" },
  { from: 125, to: 151, label: "Süreçler" },
  { from: 152, to: 191, label: "İnceleme" },
  { from: 192, to: 205, label: "Oturum" },
];

function specRel(file) {
  const norm = String(file || "").replace(/\\/g, "/");
  const idx = norm.lastIndexOf("/tests/");
  return idx >= 0 ? norm.slice(idx + 1) : path.basename(norm);
}

class SequentialReportTab {
  constructor() {
    this.rows = [];
  }

  onTestEnd(test, result) {
    const title = (test && test.title) || "";
    const m = title.match(/^S(\d+)/i);
    this.rows.push({
      n: m ? Number(m[1]) : null,
      title,
      spec: specRel(test.location && test.location.file),
      status: result.status,
      duration: result.duration || 0
    });
  }

  async onEnd() {
    const items = mergeRows(this.rows);
    await waitForFile(REPORT_FILE);
    inject(REPORT_FILE, items);
    writeStandalone(path.join(__dirname, "..", "rapor.html"), items);
  }
}

// Tek dosyalık raporu yazar. Tarayıcı dosyayı doğrudan açar; HTTP sunucusu gerekmez.
// Kullanım: SequentialReportTab.onEnd.
function writeStandalone(file, items) {
  const html = "<!doctype html>\n<html lang=\"tr\">\n<head>\n<meta charset=\"utf-8\" />\n<title>Popup E2E raporu</title>\n<style>#tt-tab-pw{display:none}</style>\n</head>\n<body class=\"tt-seq-mode\">\n"
    + snippet(items)
    + "\n</body>\n</html>\n";
  fs.writeFileSync(file, html);
}

function mergeRows(rows) {
  const byN = new Map();
  for (const row of rows) {
    if (!row.n) continue;
    byN.set(row.n, row);
  }
  const items = [];
  for (let n = 1; n <= MAX_S; n++) {
    items.push(
      byN.get(n) || {
        n,
        title: "S" + String(n).padStart(2, "0"),
        spec: "",
        status: "missing",
        duration: 0
      }
    );
  }
  return items;
}

function waitForFile(file) {
  return new Promise((resolve) => {
    let tries = 0;
    const tick = () => {
      if (fs.existsSync(file)) {
        const html = fs.readFileSync(file, "utf8");
        if (html.includes("</body>") && html.includes("playwrightReportBase64")) {
          return resolve();
        }
      }
      if (++tries > 50) return resolve();
      setTimeout(tick, 120);
    };
    tick();
  });
}

function inject(file, items) {
  if (!fs.existsSync(file)) return false;
  let html = fs.readFileSync(file, "utf8");
  const block = MARK_START + snippet(items) + MARK_END;
  if (html.includes(MARK_START) && html.includes(MARK_END)) {
    html = html.replace(new RegExp(MARK_START + "[\\s\\S]*?" + MARK_END), block);
  } else if (html.includes("</body>")) {
    html = html.replace("</body>", block + "\n  </body>");
  } else {
    html += block;
  }
  fs.writeFileSync(file, html);
  return true;
}

function collectFromSpecs() {
  let lastPassed = false;
  try {
    lastPassed = JSON.parse(fs.readFileSync(LAST_RUN, "utf8")).status === "passed";
  } catch (_) {
    lastPassed = false;
  }
  const rows = [];
  if (!fs.existsSync(TESTS_DIR)) return mergeRows(rows);
  for (const name of fs.readdirSync(TESTS_DIR).sort()) {
    if (!name.endsWith(".spec.js")) continue;
    const text = fs.readFileSync(path.join(TESTS_DIR, name), "utf8");
    const re = /test\(\s*["'](S(\d+)[^"']*)["']/g;
    let m;
    while ((m = re.exec(text))) {
      rows.push({
        n: Number(m[2]),
        title: m[1],
        spec: "tests/" + name,
        status: lastPassed ? "passed" : "missing",
        duration: 0
      });
    }
  }
  return mergeRows(rows);
}

function snippet(items) {
  const stats = { passed: 0, failed: 0, skipped: 0, missing: 0 };
  for (const it of items) {
    if (it.status === "passed") stats.passed += 1;
    else if (it.status === "failed" || it.status === "timedOut") stats.failed += 1;
    else if (it.status === "skipped" || it.status === "interrupted") stats.skipped += 1;
    else stats.missing += 1;
  }
  const data = JSON.stringify(items).replace(/</g, "\\u003c");
  const phases = JSON.stringify(PHASES);
  return `
<style>
  #tt-chrome { position: fixed; top: 0; left: 0; right: 0; z-index: 2147483646; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; font-size: 13px; background: var(--color-canvas-default, Canvas); color: var(--color-fg-default, CanvasText); border-bottom: 1px solid var(--color-border-default, color-mix(in srgb, CanvasText 16%, transparent)); }
  #tt-chrome .tt-bar { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 12px; }
  #tt-chrome button { appearance: none; border: 1px solid var(--color-border-default, color-mix(in srgb, CanvasText 18%, transparent)); background: transparent; color: inherit; border-radius: 6px; padding: 5px 10px; cursor: pointer; font: inherit; }
  #tt-chrome button.tt-on { background: var(--color-neutral-muted, color-mix(in srgb, CanvasText 10%, Canvas)); font-weight: 600; }
  #tt-chrome .tt-meta { margin-left: auto; opacity: .72; white-space: nowrap; }
  body:not(.tt-seq-mode) #root { height: calc(100% - 40px) !important; margin-top: 40px !important; }
  #tt-seq { display: none; }
  body.tt-seq-mode #tt-seq { display: block; position: fixed; top: 40px; left: 0; right: 0; bottom: 0; overflow: auto; padding: 12px 16px 32px; background: var(--color-canvas-default, Canvas); color: var(--color-fg-default, CanvasText); z-index: 2147483645; }
  body.tt-seq-mode #root { display: none !important; }
  #tt-seq input { width: min(420px, 100%); margin: 0 0 12px; padding: 7px 10px; border-radius: 6px; border: 1px solid var(--color-border-default, color-mix(in srgb, CanvasText 18%, transparent)); background: var(--color-canvas-default, Canvas); color: inherit; font: inherit; }
  #tt-seq table { width: 100%; border-collapse: collapse; }
  #tt-seq th, #tt-seq td { text-align: left; padding: 7px 8px; border-bottom: 1px solid var(--color-border-muted, color-mix(in srgb, CanvasText 10%, transparent)); vertical-align: top; }
  #tt-seq th { position: sticky; top: 0; background: var(--color-canvas-default, Canvas); font-weight: 600; }
  #tt-seq .n { width: 52px; font-variant-numeric: tabular-nums; opacity: .7; }
  #tt-seq .dur { width: 72px; font-variant-numeric: tabular-nums; opacity: .7; }
  #tt-seq .spec { opacity: .65; font-size: 12px; }
  #tt-seq .st { width: 96px; font-weight: 600; }
  #tt-seq .passed { color: #16a34a; }
  #tt-seq .failed, #tt-seq .timedOut { color: #dc2626; }
  #tt-seq .skipped, #tt-seq .interrupted { color: #ca8a04; }
  #tt-seq .missing { color: #737373; }
  #tt-seq .tt-phase td { font-weight: 700; padding-top: 14px; background: var(--color-neutral-muted, color-mix(in srgb, CanvasText 8%, Canvas)); }
</style>
<div id="tt-chrome">
  <div class="tt-bar">
    <button type="button" id="tt-tab-pw" class="tt-on">Playwright</button>
    <button type="button" id="tt-tab-seq">S01–S193</button>
    <span class="tt-meta" id="tt-meta"></span>
  </div>
  <div id="tt-seq">
    <input id="tt-q" type="search" placeholder="Senaryo ara…" />
    <table>
      <thead>
        <tr><th class="n">#</th><th>Faz</th><th>Senaryo</th><th>Dosya</th><th class="dur">Süre</th><th class="st">Durum</th></tr>
      </thead>
      <tbody id="tt-body"></tbody>
    </table>
  </div>
</div>
<script>
(function () {
  var items = ${data};
  var phases = ${phases};
  var stats = ${JSON.stringify(stats)};
  var meta = document.getElementById("tt-meta");
  if (meta) meta.textContent = stats.passed + " geçti · " + stats.failed + " kaldı · " + stats.skipped + " atlandı";
  function pad(n) { return n < 10 ? "S0" + n : "S" + n; }
  function label(s) {
    if (s === "passed") return "Geçti";
    if (s === "failed") return "Kaldı";
    if (s === "timedOut") return "Süre doldu";
    if (s === "skipped" || s === "interrupted") return "Atlandı";
    return "Koşulmadı";
  }
  function dur(ms) {
    if (!ms) return "—";
    if (ms < 1000) return ms + " ms";
    return (ms / 1000).toFixed(1) + " s";
  }
  function phaseOf(n) {
    for (var p = 0; p < phases.length; p++) {
      if (n >= phases[p].from && n <= phases[p].to) return phases[p];
    }
    return null;
  }
  function render(q) {
    q = (q || "").toLowerCase();
    var tb = document.getElementById("tt-body");
    var html = "";
    var lastPhase = "";
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var ph = phaseOf(it.n);
      var phaseLabel = ph ? ph.label : "";
      var title = it.title || pad(it.n);
      var blob = (pad(it.n) + " " + phaseLabel + " " + title + " " + (it.spec || "")).toLowerCase();
      if (q && blob.indexOf(q) === -1) continue;
      if (phaseLabel && phaseLabel !== lastPhase) {
        html += "<tr class='tt-phase'><td colspan='6'>" + phaseLabel.replace(/</g, "&lt;") + " · S" + String(ph.from).padStart(2, "0") + "–S" + ph.to + "</td></tr>";
        lastPhase = phaseLabel;
      }
      html += "<tr><td class='n'>" + it.n + "</td><td class='spec'>" + phaseLabel.replace(/</g, "&lt;") + "</td><td>" + title.replace(/</g, "&lt;") + "</td><td class='spec'>" + (it.spec || "—") + "</td><td class='dur'>" + dur(it.duration) + "</td><td class='st " + it.status + "'>" + label(it.status) + "</td></tr>";
    }
    tb.innerHTML = html;
  }
  render("");
  var qel = document.getElementById("tt-q");
  if (qel) qel.addEventListener("input", function () { render(qel.value); });
  document.getElementById("tt-tab-seq").addEventListener("click", function () {
    document.body.classList.add("tt-seq-mode");
    document.getElementById("tt-tab-seq").classList.add("tt-on");
    document.getElementById("tt-tab-pw").classList.remove("tt-on");
  });
  document.getElementById("tt-tab-pw").addEventListener("click", function () {
    document.body.classList.remove("tt-seq-mode");
    document.getElementById("tt-tab-pw").classList.add("tt-on");
    document.getElementById("tt-tab-seq").classList.remove("tt-on");
  });
})();
</script>
`;
}

module.exports = SequentialReportTab;
module.exports.inject = inject;
module.exports.collectFromSpecs = collectFromSpecs;
module.exports.writeStandalone = writeStandalone;

if (require.main === module) {
  const ok = inject(REPORT_FILE, collectFromSpecs());
  process.stdout.write(ok ? "Sequential tab injected.\n" : "Report file not found.\n");
  process.exit(ok ? 0 : 1);
}

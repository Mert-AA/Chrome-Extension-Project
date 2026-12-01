// =============================================================================
// scrape-review-panel.js — Tarama sonucu #scrapeReviewPanel UI
// =============================================================================
// Tarama bitince (veya kuyruk doluyken) popup içinde geniş inceleme panelini
// açar. #reviewView formunu paneli mount’una teleport eder; sekmelerle kuyruk
// öğeleri arasında gezer.
//
// İçerik / görev:
// - bindScrapeReviewPanel / maybeOpenScrapeReviewPanel / open-close.
// - Kaydet (URL check_only, gerekirse üzerine yaz, sonra depoya), Taslak, Sil, X.
// - Kuyruk bitince veya X onayında: en az bir taslak/depo kaydı varsa Adaylar, yoksa Tarama.
// - withApplying / storage listener: eşzamanlı inbox güncellemelerini uzlaştırır.
// - Soft-close: X ile kuyruk silinir; popup kapanınca kuyruk storage’da kalabilir.
//
// form-ui renderReview, dialogs askDiscardScrapeInbox, scrape-inbox API,
// forcePopupLogin (main) ile çalışır. window.maybeOpenScrapeReviewPanel vb. export.
// =============================================================================
// Tarama sonucu inceleme paneli (popup içi). X = kalan kuyruğu siler.
// Kaydet / Taslak / Tarama Verisini Sil aktif sekmeyi düşürür; popup kapanınca kuyruk storage’da kalır.
// Kuyruk biter veya X onaylanırsa: en az bir kayıt Adaylar’a gider, hiç kayıt yoksa Tarama’da kalınır.
(function () {
  let bound = false;
  let busy = false;
  let applying = false;
  let applyDepth = 0;
  let missedWhileApplying = false;
  let lastKnownStamp = "";
  let shownId = null;
  let persistTimer = null;
  let homeParent = null;
  let homeNext = null;
  let open = false;

  // els — Tarama inceleme paneli DOM referanslarını (panel, sekmeler, mount, Kaydet/Taslak/Sil, toast) toplar. Durum metni #srStatus yerine alttaki kapsüle gider.
  // Kullanım: scrape-review-panel.js (setStatus, showToast, setBusy, teleport, paint, open/close, bind).
  function els() {
    return {
      panel: document.getElementById("scrapeReviewPanel"),
      tabs: document.getElementById("srTabs"),
      title: document.getElementById("srTitle"),
      mount: document.getElementById("scrapeReviewMount"),
      saveBtn: document.getElementById("srSaveBtn"),
      draftBtn: document.getElementById("srDraftBtn"),
      deleteBtn: document.getElementById("srDeleteBtn"),
      closeBtn: document.getElementById("srCloseBtn"),
      reviewView: document.getElementById("reviewView"),
      skillInput: document.getElementById("rvSkillInput"),
      addSkill: document.getElementById("rvAddSkill"),
      addEdu: document.getElementById("rvAddEdu"),
      addExp: document.getElementById("rvAddExp"),
      addLang: document.getElementById("rvAddLang"),
      toastDock: document.getElementById("toastDock")
    };
  }

  // inboxStamp — Inbox öğe id:updatedAt listesi + activeId’den hızlı karşılaştırma damgası üretir.
  // Kullanım: scrape-review-panel.js (flushMissedInbox, persist, showActive, open, drop, storage listener).
  function inboxStamp(list) {
    return (list && list.items || []).map((it) =>
      it.id + ":" + (it.updatedAt || 0)
    ).join("|") + "#" + ((list && list.activeId) || "");
  }

  // flushMissedInbox — withApplying sırasında kaçırılan storage değişikliğini panel açıkken yeniden uygular.
  // Kullanım: scrape-review-panel.js (yalnızca withApplying finally bloğu).
  async function flushMissedInbox() {
    if (!open || applyDepth > 0 || !missedWhileApplying) return;
    missedWhileApplying = false;
    const fresh = await getScrapeInbox();
    if (!fresh.items.length) {
      await closeScrapeReviewPanel({ discard: false });
      return;
    }
    const stamp = inboxStamp(fresh);
    if (stamp === lastKnownStamp && fresh.activeId === shownId) return;
    lastKnownStamp = stamp;
    await showActive(fresh);
  }

  // withApplying — Inbox mutasyonlarını applying bayrağı altında çalıştırır; bitince flushMissedInbox çağırır.
  // Kullanım: scrape-review-panel.js (persistShownForm, showActive, open, dropCurrentAndAdvance, sekme değişimi).
  async function withApplying(fn) {
    applyDepth += 1;
    applying = true;
    try {
      return await fn();
    } finally {
      applyDepth -= 1;
      if (applyDepth === 0) {
        applying = false;
        await flushMissedInbox();
      }
    }
  }

  // setStatus — Metni alttaki popup kapsülüne yazar (window.setPopupCapsule). Boşsa kapsülü kapatır.
  // tone: error | info | busy. Kaydetme ilerlemesi busy kalır; uyarı/hata CAPSULE_MS sonra silinir.
  // Kullanım: scrape-review-panel.js (finishCurrent kaydet/taslak/hata yolları, closeScrapeReviewPanel).
  function setStatus(text, tone) {
    if (typeof window.setPopupCapsule === "function") {
      window.setPopupCapsule(text, tone || "info");
    }
  }

  // showToast — Popup alt kapsülünde kısa başarı/hata/bilgi balonu gösterir (~2 sn).
  // Kaydet ve taslak başarısı buraya gider; panel açık veya kapalı olsa da ekranın dibinde durur.
  // Kullanım: scrape-review-panel.js (finishCurrent kaydet/taslak sonuçları); main.js showToast ayrıdır.
  function showToast(message, tone) {
    const { toastDock } = els();
    if (!toastDock || !message) return;
    toastDock.innerHTML = "";
    const bubble = document.createElement("div");
    bubble.className = "toast-bubble " + (tone || "success");
    bubble.textContent = message;
    toastDock.appendChild(bubble);
    requestAnimationFrame(() => bubble.classList.add("show"));
    setTimeout(() => {
      bubble.classList.remove("show");
      bubble.remove();
    }, 2000);
  }

  // setBusy — Kaydet / Taslak / Sil / X butonlarını busy sırasında kilitler.
  // Kullanım: scrape-review-panel.js (finishCurrent try/finally yolları).
  function setBusy(on) {
    busy = !!on;
    const { saveBtn, draftBtn, deleteBtn, closeBtn } = els();
    if (saveBtn) saveBtn.disabled = busy;
    if (draftBtn) draftBtn.disabled = busy;
    if (deleteBtn) deleteBtn.disabled = busy;
    if (closeBtn) closeBtn.disabled = busy;
  }

  // teleportReviewIn — #reviewView formunu scrapeReviewMount’a taşır; açık iş-aday panelini kapatır.
  // Kullanım: scrape-review-panel.js (openScrapeReviewPanel).
  function teleportReviewIn() {
    const { reviewView, mount } = els();
    if (!reviewView || !mount || reviewView.parentElement === mount) return;
    // Pozisyon aday paneli aynı #reviewView’ı taşır; çakışmayı önle.
    if (typeof isJobCandidateReviewPanelOpen === "function" && isJobCandidateReviewPanelOpen()) {
      if (typeof closeJobCandidateReviewPanel === "function") closeJobCandidateReviewPanel();
    }
    // Gerçek ana yuva: jobs ile paylaşılan _homeParent (mount üstü değil).
    if (!reviewView._homeParent) {
      reviewView._homeParent = reviewView.parentElement;
      reviewView._homeNext = reviewView.nextSibling;
    }
    homeParent = reviewView._homeParent;
    homeNext = reviewView._homeNext;
    mount.appendChild(reviewView);
    reviewView.classList.remove("hidden");
  }

  // teleportReviewOut — #reviewView’ı orijinal ana yuvalarına geri koyar ve gizler.
  // Kullanım: scrape-review-panel.js (closeScrapeReviewPanel).
  function teleportReviewOut() {
    const { reviewView } = els();
    if (!reviewView) return;
    const home = reviewView._homeParent || homeParent;
    const next = reviewView._homeParent ? reviewView._homeNext : homeNext;
    if (!home) {
      homeParent = null;
      homeNext = null;
      return;
    }
    if (next && next.parentElement === home) {
      home.insertBefore(reviewView, next);
    } else {
      home.appendChild(reviewView);
    }
    reviewView.classList.add("hidden");
    homeParent = null;
    homeNext = null;
  }

  // persistShownForm — Görünen form modelini updateScrapeInboxItem ile aktif inbox öğesine yazar.
  // Kullanım: scrape-review-panel.js (schedulePersist, close, finishCurrent, sekme, visibility/pagehide, bind).
  async function persistShownForm() {
    if (!shownId || busy || !open) return;
    const model = snapshotFormToModel();
    await withApplying(async () => {
      await updateScrapeInboxItem(shownId, {
        model,
        name: (model.basics && model.basics.name) || ""
      });
      lastKnownStamp = inboxStamp(await getScrapeInbox());
    });
  }

  // schedulePersist — Form değişiminde 250 ms debounce ile persistShownForm zamanlar.
  // Kullanım: scrape-review-panel.js (bindScrapeReviewPanel yetenek/eğitim/deneyim/dil + input/change).
  function schedulePersist() {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistShownForm().catch((err) => console.warn("inbox persist", err));
    }, 250);
  }

  // paintTabs — Birden fazla inbox öğesi varsa sekme düğmelerini çizer; tek öğede sekmeleri gizler.
  // Kullanım: scrape-review-panel.js (showActive).
  function paintTabs(inbox) {
    const { tabs } = els();
    if (!tabs) return;
    const items = inbox.items || [];
    tabs.innerHTML = "";
    if (items.length < 2) {
      tabs.classList.add("hidden");
      return;
    }
    tabs.classList.remove("hidden");
    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rw-tab" + (item.id === inbox.activeId ? " is-active" : "");
      btn.setAttribute("role", "tab");
      btn.dataset.id = item.id;
      btn.textContent = scrapeInboxItemLabel(item);
      btn.title = item.handle || scrapeInboxItemLabel(item);
      tabs.appendChild(btn);
    });
  }

  // showActive — Aktif (veya ilk) inbox öğesini forma basar; sekmeleri ve başlığı günceller.
  // Boş kuyrukta paneli kapatır.
  // Kullanım: scrape-review-panel.js (flushMissedInbox, open, drop, finishCurrent, sekme, storage).
  async function showActive(inbox) {
    const items = inbox.items || [];
    if (!items.length) {
      await closeScrapeReviewPanel({ discard: false });
      return;
    }
    const active = items.find((it) => it.id === inbox.activeId) || items[0];
    shownId = active.id;
    if (inbox.activeId !== active.id) {
      await withApplying(async () => {
        await setScrapeInboxActive(active.id);
        lastKnownStamp = inboxStamp(await getScrapeInbox());
      });
    }
    if (typeof setReviewFormReadonly === "function") setReviewFormReadonly(false);
    renderReview(active.model);
    const { title } = els();
    if (title) title.textContent = scrapeInboxItemLabel(active);
    paintTabs({ ...inbox, activeId: active.id });
    lastKnownStamp = inboxStamp({ ...inbox, activeId: active.id });
  }

  // openScrapeReviewPanel — Kuyruk doluysa paneli açar, review formunu teleport eder, aktif öğeyi gösterir.
  // Kullanım: scrape-review-panel.js (maybeOpenScrapeReviewPanel).
  async function openScrapeReviewPanel() {
    const inbox = await getScrapeInbox();
    if (!inbox.items.length) {
      await discardScrapeInbox();
      return false;
    }
    const { panel } = els();
    if (!panel) return false;
    teleportReviewIn();
    panel.classList.remove("hidden");
    panel.setAttribute("aria-hidden", "false");
    open = true;
    document.body.classList.add("scrape-review-open");
    await withApplying(async () => {
      await markScrapeReviewPanelOpen(true);
      lastKnownStamp = inboxStamp(await getScrapeInbox());
    });
    await showActive(await getScrapeInbox());
    return true;
  }

  // closeScrapeReviewPanel — Paneli kapatır; discard=true ise kuyruğu siler, değilse formu persist edip bayrağı kapatır.
  // Ekran geçişi yapmaz. Adaylar / Tarama seçimi routeAfterScrapeReview’dadır.
  // Kullanım: history.js, jobs-ui.js, main.js, scrape-review-panel.js (boş kuyruk, X, drop, storage).
  async function closeScrapeReviewPanel(opts) {
    const discard = !!(opts && opts.discard);
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    if (!discard && open) {
      try { await persistShownForm(); } catch (_) { /* yoksay */ }
    }
    const { panel, tabs } = els();
    if (panel) {
      panel.classList.add("hidden");
      panel.setAttribute("aria-hidden", "true");
    }
    if (tabs) {
      tabs.innerHTML = "";
      tabs.classList.add("hidden");
    }
    setStatus("");
    teleportReviewOut();
    open = false;
    shownId = null;
    document.body.classList.remove("scrape-review-open");
    if (discard) await discardScrapeInbox();
    else await markScrapeReviewPanelOpen(false);
  }

  // routeAfterScrapeReview — Kuyruk bittiğinde veya X onayında hedef ekranı açar.
  // En az bir taslak veya depo kaydı varsa Adaylar; hiçbiri yoksa Tarama.
  // Tekli ve çoklu tarama aynıdır. Sekme değişimi ve çıkış bu yolu çağırmaz.
  // Kullanım: scrape-review-panel.js (dropCurrentAndAdvance, eksik öğe, X onayı).
  async function routeAfterScrapeReview() {
    const kept = typeof scrapeReviewKeptAny === "function" && await scrapeReviewKeptAny();
    if (typeof clearScrapeReviewKept === "function") await clearScrapeReviewKept();
    if (typeof window.leaveScrapeReviewTo === "function") {
      await window.leaveScrapeReviewTo(!!kept);
    }
  }

  // finishCurrent — Aktif sekme için kaydet / taslak / sil aksiyonunu yürütür; başarıda dropCurrentAndAdvance.
  // Taslak başarısında kapsül basılır ve beklenmeden sıradaki adaya geçilir.
  // Kullanım: scrape-review-panel.js (bindScrapeReviewPanel Kaydet / Taslak / Tarama Verisini Sil).
  async function finishCurrent(action) {
    if (busy || !open) return;
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    await persistShownForm();
    const inbox = await getScrapeInbox();
    const item = (inbox.items || []).find((it) => it.id === shownId);
    if (!item) {
      const next = await getScrapeInbox();
      if (!next.items.length) {
        await closeScrapeReviewPanel({ discard: false });
        await routeAfterScrapeReview();
      } else await showActive(next);
      return;
    }

    // dropCurrentAndAdvance — Aktif öğeyi kuyruktan siler; kalan yoksa paneli kapatıp hedef ekrana gider, varsa sonrakini gösterir.
    // Kullanım: scrape-review-panel.js (finishCurrent kaydet / taslak / sil başarı yolları).
    async function dropCurrentAndAdvance() {
      await withApplying(async () => {
        await removeScrapeInboxItem(item.id);
        lastKnownStamp = inboxStamp(await getScrapeInbox());
      });
      shownId = null;
      const next = await getScrapeInbox();
      if (!next.items.length) {
        await closeScrapeReviewPanel({ discard: false });
        await routeAfterScrapeReview();
      } else await showActive(next);
    }

    // Adayı Kaydet: saveCandidate önce URL check_only, gerekirse üzerine yaz, sonra form.
    // Kullanım: srSaveBtn tıklanınca.
    if (action === "save") {
      const payload = collectPayloadFromForm();
      if (!payload.basics.name || !payload.basics.email) {
        setStatus("Ad ve e-posta zorunludur.", "error");
        return;
      }
      setBusy(true);
      setStatus("Kaydediliyor...", "busy");
      try {
        const result = await saveCandidate(
          payload,
          (msg) => setStatus(msg, "busy"),
          { override: false }
        );
        if (result && result.cancelled) {
          setStatus("");
          showToast("Kaydetme iptal edildi. Aday incelemede kaldı.", "info");
          return;
        }
        const existing = typeof findHistoryByProfileUrl === "function"
          ? await findHistoryByProfileUrl(item.model && item.model.profileUrl)
          : null;
        if (existing && existing.id) await removeHistoryEntry(existing.id);
        showToast("Aday şirket deposuna kaydedildi.", "success");
        setStatus("");
        if (typeof markScrapeReviewKept === "function") await markScrapeReviewKept();
        await dropCurrentAndAdvance();
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (typeof handleAuthExpired === "function" && handleAuthExpired(err, (m) => {
          if (typeof window.forcePopupLogin === "function") {
            window.forcePopupLogin(m);
          } else {
            setStatus(m || "Oturumunuzun süresi doldu. Tekrar giriş yapın.", "error");
          }
        })) return;
        setStatus(msg, "error");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (action === "draft") {
      setBusy(true);
      try {
        if (typeof getStorageUserId === "function") {
          const uid = await getStorageUserId();
          if (!uid) {
            setStatus("Taslak kaydedilemedi: oturum kullanıcısı yok. Tekrar giriş yapın.", "error");
            showToast("Taslak kaydedilemedi.", "error");
            return;
          }
        }
        await addHistoryDraft(item.model);
        const drafted = typeof collectPayloadFromForm === "function"
          ? collectPayloadFromForm()
          : null;
        const draftedName = (drafted && drafted.basics && drafted.basics.name || "").trim()
          || scrapeInboxItemLabel(item);
        showToast(draftedName + " taslak olarak kaydedildi", "success");
        setStatus("");
        if (typeof markScrapeReviewKept === "function") await markScrapeReviewKept();
        await dropCurrentAndAdvance();
      } catch (err) {
        setStatus(err && err.message ? err.message : "Taslak kaydedilemedi.", "error");
        showToast("Taslak kaydedilemedi.", "error");
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      await dropCurrentAndAdvance();
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  // bindScrapeReviewPanel — Panel butonları, sekmeler, form autosave, visibility/pagehide ve storage dinleyicisini bir kez bağlar.
  // Kullanım: main.js (popup init).
  function bindScrapeReviewPanel() {
    if (bound) return;
    bound = true;
    const {
      panel, tabs, saveBtn, draftBtn, deleteBtn, closeBtn, reviewView,
      skillInput, addSkill, addEdu, addExp, addLang
    } = els();
    if (!panel) return;

    if (typeof ignoreOverlayBackdropClick === "function") {
      ignoreOverlayBackdropClick(panel);
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", async () => {
        if (busy) return;
        const inbox = await getScrapeInbox();
        const n = (inbox.items || []).length;
        if (n > 0 && typeof askDiscardScrapeInbox === "function") {
          const ok = await askDiscardScrapeInbox(n);
          if (!ok) return;
        }
        await closeScrapeReviewPanel({ discard: true });
        await routeAfterScrapeReview();
      });
    }
    if (saveBtn) saveBtn.addEventListener("click", () => finishCurrent("save"));
    if (draftBtn) draftBtn.addEventListener("click", () => finishCurrent("draft"));
    if (deleteBtn) deleteBtn.addEventListener("click", () => finishCurrent("delete"));

    if (tabs) {
      tabs.addEventListener("click", async (e) => {
        const btn = e.target.closest(".rw-tab");
        if (!btn || !tabs.contains(btn) || busy) return;
        const id = btn.dataset.id;
        if (!id || id === shownId) return;
        if (persistTimer) {
          clearTimeout(persistTimer);
          persistTimer = null;
        }
        await persistShownForm();
        await withApplying(async () => {
          await setScrapeInboxActive(id);
          lastKnownStamp = inboxStamp(await getScrapeInbox());
        });
        shownId = id;
        await showActive(await getScrapeInbox());
      });
    }

    if (addSkill && skillInput) {
      const addSkillFromInput = () => {
        if (!open) return;
        addSkillBadge(skillInput.value);
        skillInput.value = "";
        skillInput.focus();
        schedulePersist();
      };
      addSkill.addEventListener("click", addSkillFromInput);
      skillInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); addSkillFromInput(); }
      });
    }
    if (addEdu) {
      addEdu.addEventListener("click", () => {
        if (!open) return;
        addEducationCard();
        schedulePersist();
      });
    }
    if (addExp) {
      addExp.addEventListener("click", () => {
        if (!open) return;
        addExperienceCard();
        schedulePersist();
      });
    }
    if (addLang) {
      addLang.addEventListener("click", () => {
        if (!open) return;
        addLanguageCard();
        schedulePersist();
      });
    }
    if (reviewView) {
      reviewView.addEventListener("input", () => { if (open) schedulePersist(); });
      reviewView.addEventListener("change", () => { if (open) schedulePersist(); });
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "hidden" || !open) return;
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      void persistShownForm();
    });

    window.addEventListener("pagehide", () => {
      if (!open) return;
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      void persistShownForm();
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[SCRAPE_INBOX_KEY] || !open) return;
      if (applying) {
        missedWhileApplying = true;
        return;
      }
      const next = normalizeScrapeInbox(changes[SCRAPE_INBOX_KEY].newValue);
      if (!next.items.length) {
        void closeScrapeReviewPanel({ discard: false });
        return;
      }
      const nextStamp = inboxStamp(next);
      // Kendi yazımızın gecikmiş echo’su: formu yeniden çizme (tuş kaybı olmasın).
      if (nextStamp === lastKnownStamp) return;
      const prev = normalizeScrapeInbox(changes[SCRAPE_INBOX_KEY].oldValue);
      const ids = (list) => (list.items || []).map((it) => it.id).join(",");
      if (
        ids(prev) === ids(next) &&
        next.activeId === shownId &&
        inboxStamp(prev) === nextStamp
      ) return;
      lastKnownStamp = nextStamp;
      void showActive(next);
    });
  }

  // maybeOpenScrapeReviewPanel — Inbox doluysa openScrapeReviewPanel çağırır; boşsa false döner.
  // Kullanım: main.js (restore / scrape state sonrası panel açma; pendingReview incelemesi açıkken çağrılmaz).
  async function maybeOpenScrapeReviewPanel() {
    const inbox = await getScrapeInbox();
    if (!inbox.items.length) return false;
    return openScrapeReviewPanel();
  }

  // isScrapeReviewPanelOpen — Tarama inceleme panelinin şu an açık olup olmadığını döner.
  // Kullanım: jobs-ui.js, main.js (çakışma kontrolü, leave, autosave / yetenek ekleme dalları).
  function isScrapeReviewPanelOpen() {
    return open;
  }

  window.bindScrapeReviewPanel = bindScrapeReviewPanel;
  window.closeScrapeReviewPanel = closeScrapeReviewPanel;
  window.maybeOpenScrapeReviewPanel = maybeOpenScrapeReviewPanel;
  window.isScrapeReviewPanelOpen = isScrapeReviewPanelOpen;
})();

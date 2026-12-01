// Hakkında / About / Hakkımda section’ını bulur.
// Başlık dışı paragraflardan en uzun olanı özet metni olarak döndürür.
function nd_getAboutText() {
    const card = nd_section(/^about$|^hakkında$|^hakkımda$/i);
    if (!card) return "";
    const ps = Array.from(card.querySelectorAll('p, span'))
        .map(p => cleanText(p.textContent))
        .filter(t => t && !/^about$|^hakkında$|^hakkımda$/i.test(t));
    ps.sort((a, b) => b.length - a.length);
    return ps[0] || "";
}

// Tek bir iş/rolün satırlarından duration, location ve uzun description çıkarır.
// Skills chip satırlarını yok sayar; kısa satırları açıklama saymaz.
function nd_roleDetails(segLines) {
    const clean = segLines.filter(l => !isSkillsLine(l.text));
    const duration = (clean.find(l => isDateLine(l.text)) || { text: "" }).text;
    const location = (clean.find(l => l.text !== duration && isLocationLine(l.text)) || { text: "" }).text;
    const description = clean
        .filter(l => l.text !== duration && l.text !== location &&
            !isDateLine(l.text) && !isLocationLine(l.text) && l.text.length > 40)
        .map(l => l.text).join(' ').trim();
    return { duration, location, description };
}

// Ana profildeki Experience / Deneyim section’ını bulur.
// Satırları düzleştirip nd_parseExperience ile kayıt listesine çevirir.
function nd_getExperience() {
    const section = nd_section(/^experience$|^deneyim$/i);
    if (!section) return [];
    return nd_parseExperience(nd_flatLines(section));
}

// Satır listesinden deneyim kayıtları üretir.
// Aynı şirkette çoklu rol (depth>=1) veya tek iş kartı ayrımını yapar; junk ve Skills etiketini eler.
function nd_parseExperience(lines) {
    const experiences = [];

    let i = 0;
    while (i < lines.length) {
        const head = lines[i];
        if (!(head.depth === 0 && isEntryStart(head))) { i++; continue; }

        let j = i + 1;
        let hasRoles = false;
        while (j < lines.length && !(lines[j].depth === 0 && isEntryStart(lines[j]))) {
            if (lines[j].depth >= 1) hasRoles = true;
            j++;
        }
        const block = lines.slice(i + 1, j);

        if (hasRoles) {
            const company = head.text;
            const roleLines = block.filter(l => l.depth >= 1);
            let k = 0;
            while (k < roleLines.length) {
                if (!isEntryStart(roleLines[k])) { k++; continue; }
                const position = roleLines[k].text;
                let m = k + 1;
                while (m < roleLines.length && !isEntryStart(roleLines[m])) m++;
                const det = nd_roleDetails(roleLines.slice(k + 1, m));
                experiences.push({ position, company, duration: det.duration, description: det.description, isMultiRole: true });
                k = m;
            }
        } else {
            const position = head.text;
            const rest = block.filter(l => !isSkillsLine(l.text));
            const compLine = rest.find(l => !l.bold && !isDateLine(l.text) && !isLocationLine(l.text));
            const company = compLine ? compLine.text.split('·')[0].trim() : "";
            const det = nd_roleDetails(rest.filter(l => l !== compLine));
            experiences.push({ position, company, duration: det.duration, description: det.description, isMultiRole: false });
        }
        i = j;
    }

    return experiences.filter(e =>
        (e.company || e.duration) &&
        !/^(skills?|yetenekler)\s*[:：]?$/i.test((e.position || '').trim()) &&
        !isJunkEntity(e)
    );
}

// Ana profildeki Education / Eğitim section’ını bulur.
// Skills chip satırlarını ayıklayıp nd_parseEducation’a verir.
function nd_getEducation() {
    const section = nd_section(/^education$|^eğitim$|^egitim$/i);
    if (!section) return [];
    return nd_parseEducation(nd_flatLines(section).filter(l => !isSkillsLine(l.text)));
}

// Bold kurum satırı + altındaki derece/süre satırlarından eğitim kayıtları üretir.
// isJunkEntity ve isNonEducation ile UI sızıntılarını (dil adı, Skills etiketi) eler.
function nd_parseEducation(lines) {
    const out = [];

    let i = 0;
    while (i < lines.length) {
        if (!lines[i].bold) { i++; continue; }
        const institution = lines[i].text;
        let j = i + 1;
        const seg = [];
        while (j < lines.length && !lines[j].bold) { seg.push(lines[j]); j++; }
        const duration = (seg.find(l => isDateLine(l.text)) || { text: "" }).text;
        const degree = (seg.find(l => l.text !== duration && !isDateLine(l.text)) || { text: "" }).text;
        out.push({ institution, degree, duration });
        i = j;
    }
    return out.filter(e => !isJunkEntity(e) && !isNonEducation(e));
}

// Ana profil Skills / Yetenekler section’ından yetenek adlarını toplar.
// Bold leaf elementleri okur; Endorse / Show all / junk / başlık satırlarını eler.
function nd_getSkills() {
    const section = nd_section(/^skills\b|^yetenek/i);
    if (!section) return [];

    const noise = /^(endorse|show all|show more|see more|daha fazla|tümünü gör|hepsini gör|göster)\b|endorsement|onay/i;
    const seen = new Set();
    const skills = [];
    section.querySelectorAll('*').forEach(el => {
        if (Array.from(el.children).some(c => (c.textContent || '').trim())) return;
        if (!isBold(el)) return;
        const t = cleanText(el.textContent);
        if (!t || seen.has(t)) return;
        if (/^skills?\b/i.test(t) || /^yetenek/i.test(t)) return;
        if (noise.test(t) || isSkillsLine(t) || isJunkText(t)) return;
        if (t.length < 2 || t.length > 60) return;
        seen.add(t);
        skills.push(t);
    });
    return skills.map(name => ({ name }));
}

// Ana profildeki Languages / Diller section’ını bulur.
// Satırları nd_parseLanguages ile { name, proficiency } listesine çevirir.
function nd_getLanguages() {
    const section = nd_section(/^languages$|^diller$/i);
    if (!section) return [];
    return nd_parseLanguages(nd_flatLines(section));
}

// Bold dil adı + varsa sonraki (bold olmayan) seviye satırından dil kayıtları üretir.
// Tekrarlayan ve junk dil adlarını (empty-state metinleri vb.) eler.
function nd_parseLanguages(lines) {
    const langs = [];
    const seen = new Set();

    let i = 0;
    while (i < lines.length) {
        if (!lines[i].bold) { i++; continue; }
        const name = lines[i].text;
        const proficiency = (lines[i + 1] && !lines[i + 1].bold) ? lines[i + 1].text : "";
        if (name && !seen.has(name) && !isJunkText(name)) { seen.add(name); langs.push({ name, proficiency }); }
        i += proficiency ? 2 : 1;
    }
    return langs;
}

// Details skills sayfasındaki düz satır listesinden bold yetenek adlarını çıkarır.
// Ana profil nd_getSkills’e benzer filtreleri (noise, junk, uzunluk) uygular.
function nd_parseSkills(lines) {
    const noise = /^(endorse|show all|show more|see more|daha fazla|tümünü gör|hepsini gör|göster)\b|endorsement|onay/i;
    const seen = new Set();
    const out = [];
    for (const l of lines) {
        if (!l.bold) continue;
        const t = l.text;
        if (!t || seen.has(t)) continue;
        if (noise.test(t) || isSkillsLine(t) || isJunkText(t)) continue;
        if (t.length < 2 || t.length > 60) continue;
        seen.add(t);
        out.push({ name: t });
    }
    return out;
}

// /details/{kind}/ sayfasında tam listeyi okur; kind’a göre doğru parser’ı seçer.
// Sayfa başlığı satırlarını ayıklar; experience|education|skills|languages destekler.
function nd_getDetails(kind) {
    const titleRe = /^(experience|deneyim|education|eğitim|egitim|skills?|yetenek(ler)?|languages?|diller)(\s*\(\d+\))?$/i;
    const lines = nd_mainLines().filter(l => !titleRe.test(l.text));
    switch (kind) {
        case 'experience': return nd_parseExperience(lines);
        case 'education': return nd_parseEducation(lines.filter(l => !isSkillsLine(l.text)));
        case 'skills': return nd_parseSkills(lines);
        case 'languages': return nd_parseLanguages(lines);
        default: return [];
    }
}

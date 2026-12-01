// Ana LinkedIn profil sayfasındaki tüm scrape parçalarını birleştirir.
// Popup’a gidecek tek profil objesini üretir: basics, experience, education, skills, languages.
function extractProfile() {
    const mainRegion = document.querySelector("main") || document;
    const name = getName(mainRegion) || "Unknown Profile";
    const tc = nd_topCard(name);
    const headline = tc.headline || "";
    const location = tc.location || "";

    let profileUrlClean = window.location.href.split('?')[0];
    if (profileUrlClean.endsWith('/')) profileUrlClean = profileUrlClean.slice(0, -1);

    const image = getProfileImage(mainRegion, name);
    const about = nd_getAboutText();
    const experience = nd_getExperience();
    const education = nd_getEducation();
    const skills = nd_getSkills();
    const languages = nd_getLanguages();

    return {
        extractedAt: new Date().toISOString(),
        profileUrl: profileUrlClean,
        basics: { name, summary: about || headline, location, image },
        experience,
        education,
        skills,
        languages
    };
}

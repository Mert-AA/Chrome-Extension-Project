const fs = require("fs");
const path = require("path");

const USERS_FILE = path.join(__dirname, "..", "users.json");
const EXAMPLE_FILE = path.join(__dirname, "..", "users.example.json");

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function loadConfig() {
  if (!fs.existsSync(USERS_FILE)) {
    throw new Error(
      "popup-e2e/users.json yok. users.example.json dosyasını users.json olarak kopyalayıp şifreleri doldurun."
    );
  }
  const data = readJson(USERS_FILE);
  if (!data || typeof data !== "object" || !data.users || typeof data.users !== "object") {
    throw new Error("users.json geçersiz: kökte users nesnesi olmalı.");
  }
  return data;
}

function creds(key) {
  const entry = loadConfig().users[key];
  if (!entry) {
    throw new Error("users.json içinde '" + key + "' yok.");
  }
  const email = String(entry.email || "").trim();
  const password = String(entry.password || "");
  if (!email) {
    throw new Error("users.json → " + key + ": email boş.");
  }
  return { key, email, password, label: entry.label || key };
}

function user(key) {
  const entry = creds(key);
  if (!entry.password || entry.password === "CHANGE_ME") {
    throw new Error(
      "users.json → " + key + ": email ve gerçek şifre gerekli (CHANGE_ME bırakmayın)."
    );
  }
  return entry;
}

function apiBaseUrl() {
  const fromEnv = String(process.env.POPUP_E2E_API_URL || "").trim();
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  const fromFile = String(loadConfig().apiBaseUrl || "").trim();
  return (fromFile || "http://127.0.0.1:8000").replace(/\/+$/, "");
}

module.exports = {
  USERS_FILE,
  EXAMPLE_FILE,
  loadConfig,
  creds,
  user,
  apiBaseUrl
};

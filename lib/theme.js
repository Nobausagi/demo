const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

const FALLBACK_THEME = {
  name: "Default",
  author: "TierMind",
  colors: {
    primary: "1E3A5F",
    primaryDark: "14293F",
    secondary: "D9E2EC",
    accent: "E67E22",
    text: "1F2933",
    textMuted: "6B7280",
    textLight: "FFFFFF",
    bg: "FFFFFF",
    bgLight: "F7FAFC",
  },
  fonts: {
    header: "Calibri",
    body: "Calibri",
    code: "Consolas",
  },
  logo: null,
};

function listLayouts() {
  const layoutsDir = path.join(ROOT, "references");
  if (!fs.existsSync(layoutsDir)) return [];

  return fs.readdirSync(layoutsDir)
    .filter(name => {
      const dir = path.join(layoutsDir, name);
      return fs.statSync(dir).isDirectory();
    })
    .filter(name => {
      const dir = path.join(layoutsDir, name);
      return fs.existsSync(path.join(dir, "config.json")) || fs.existsSync(path.join(dir, "theme.js"));
    })
    .sort();
}

function loadTheme(company = "default") {
  const layoutsDir = path.join(ROOT, "references");
  const requestedDir = path.join(layoutsDir, company);
  const defaultDir = path.join(layoutsDir, "default");

  const theme = loadThemeFromDir(requestedDir)
    || loadThemeFromDir(defaultDir)
    || { ...FALLBACK_THEME };

  return normalizeTheme(theme);
}

function loadThemeFromDir(dir) {
  const themeJs = path.join(dir, "theme.js");
  const configJson = path.join(dir, "config.json");

  if (fs.existsSync(themeJs)) {
    delete require.cache[require.resolve(themeJs)];
    return require(themeJs);
  }

  if (fs.existsSync(configJson)) {
    return JSON.parse(fs.readFileSync(configJson, "utf8"));
  }

  return null;
}

function normalizeTheme(theme) {
  return {
    ...FALLBACK_THEME,
    ...theme,
    colors: {
      ...FALLBACK_THEME.colors,
      ...(theme.colors || {}),
    },
    fonts: {
      ...FALLBACK_THEME.fonts,
      ...(theme.fonts || {}),
    },
  };
}

module.exports = {
  FALLBACK_THEME,
  listLayouts,
  loadTheme,
};

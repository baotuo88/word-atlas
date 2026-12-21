const STORAGE_KEY = "baotuo:settings";

const DEFAULTS = { accent: "uk", autoplay: true, sfx: true, splash: true, spell: true, theme: "dark", dataset: "open", ambience: "off", ambienceVolume: 0.45, dailyNew: 10, onboarded: false };
const AMBIENCE_IDS = ["off", "stars", "rain", "sea", "forest", "fire", "voyage", "cafe"];

function loadSettings() {
  let saved = {};
  try {
    saved = wx.getStorageSync(STORAGE_KEY) || {};
  } catch (_) { /* storage may be unavailable in preview */ }
  return {
    accent: saved.accent === "us" ? "us" : DEFAULTS.accent,
    autoplay: typeof saved.autoplay === "boolean" ? saved.autoplay : DEFAULTS.autoplay,
    sfx: typeof saved.sfx === "boolean" ? saved.sfx : DEFAULTS.sfx,
    splash: typeof saved.splash === "boolean" ? saved.splash : DEFAULTS.splash,
    spell: typeof saved.spell === "boolean" ? saved.spell : DEFAULTS.spell,
    dataset: saved.dataset === "private" ? "private" : DEFAULTS.dataset,
    theme: ["system", "light", "dark"].includes(saved.theme) ? saved.theme : DEFAULTS.theme,
    ambience: AMBIENCE_IDS.includes(saved.ambience) ? saved.ambience : DEFAULTS.ambience,
    ambienceVolume: Number.isFinite(saved.ambienceVolume) ? Math.max(0, Math.min(1, saved.ambienceVolume)) : DEFAULTS.ambienceVolume,
    dailyNew: Number.isFinite(saved.dailyNew) ? Math.max(1, Math.min(100, Math.round(saved.dailyNew))) : DEFAULTS.dailyNew,
    onboarded: typeof saved.onboarded === "boolean" ? saved.onboarded : Object.keys(saved).length > 0,
  };
}

function updateSettings(patch) {
  const settings = { ...loadSettings(), ...patch };
  if (settings.accent !== "uk" && settings.accent !== "us") settings.accent = DEFAULTS.accent;
  settings.autoplay = Boolean(settings.autoplay);
  settings.sfx = Boolean(settings.sfx);
  settings.splash = Boolean(settings.splash);
  settings.spell = Boolean(settings.spell);
  settings.dataset = settings.dataset === "private" ? "private" : "open";
  settings.theme = ["system", "light", "dark"].includes(settings.theme) ? settings.theme : DEFAULTS.theme;
  if (!AMBIENCE_IDS.includes(settings.ambience)) settings.ambience = DEFAULTS.ambience;
  settings.ambienceVolume = Number.isFinite(settings.ambienceVolume) ? Math.max(0, Math.min(1, settings.ambienceVolume)) : DEFAULTS.ambienceVolume;
  settings.dailyNew = Number.isFinite(settings.dailyNew) ? Math.max(1, Math.min(100, Math.round(settings.dailyNew))) : DEFAULTS.dailyNew;
  settings.onboarded = Boolean(settings.onboarded);
  try { wx.setStorageSync(STORAGE_KEY, settings); } catch (_) { /* keep the in-memory preference */ }
  return settings;
}

module.exports = { loadSettings, updateSettings };

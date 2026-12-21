const { loadSettings } = require("./settings");

const COLORS = {
  dark: { page: "#101827", navigation: "#101827", front: "#ffffff" },
  light: { page: "#f6f1e7", navigation: "#f6f1e7", front: "#182033" },
};

function systemTheme() {
  try {
    return wx.getSystemInfoSync?.().theme === "light" ? "light" : "dark";
  } catch (_) {
    return "dark";
  }
}

function resolveTheme(theme = loadSettings().theme) {
  return theme === "light" || theme === "dark" ? theme : systemTheme();
}

function themeClass(theme) {
  return resolveTheme(theme) === "light" ? "theme-light" : "theme-dark";
}

function applyTheme(theme = loadSettings().theme) {
  const selected = resolveTheme(theme);
  const colors = COLORS[selected];
  try {
    wx.setNavigationBarColor({ frontColor: colors.front, backgroundColor: colors.navigation });
    wx.setBackgroundColor({ backgroundColor: colors.page, backgroundColorTop: colors.page, backgroundColorBottom: colors.page });
  } catch (_) { /* preview and older clients may not expose theme APIs */ }
  return themeClass(selected);
}

module.exports = { applyTheme, resolveTheme, themeClass };

const { loadSettings } = require("./settings");

const COLORS = {
  dark: { page: "#101827", navigation: "#101827", front: "#ffffff" },
  light: { page: "#f6f1e7", navigation: "#f6f1e7", front: "#182033" },
};

function themeClass(theme) {
  return theme === "light" ? "theme-light" : "theme-dark";
}

function applyTheme(theme = loadSettings().theme) {
  const selected = theme === "light" ? "light" : "dark";
  const colors = COLORS[selected];
  try {
    wx.setNavigationBarColor({ frontColor: colors.front, backgroundColor: colors.navigation });
    wx.setBackgroundColor({ backgroundColor: colors.page, backgroundColorTop: colors.page, backgroundColorBottom: colors.page });
  } catch (_) { /* preview and older clients may not expose theme APIs */ }
  return themeClass(selected);
}

module.exports = { applyTheme, themeClass };

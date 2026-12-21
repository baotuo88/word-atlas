const { loadVocabulary } = require("../../services/atlas");
const { applyTheme } = require("../../services/theme");

const RESOURCES = [
  { key: "repository", label: "GitHub 仓库", url: "https://github.com/designfuchen/word-atlas" },
  { key: "json", label: "词库 JSON", url: "https://raw.githubusercontent.com/designfuchen/word-atlas/main/data/word-atlas.json" },
  { key: "csv", label: "词库 CSV", url: "https://raw.githubusercontent.com/designfuchen/word-atlas/main/data/word-atlas.csv" },
  { key: "docs", label: "项目文档", url: "https://github.com/designfuchen/word-atlas/blob/main/README.md" },
];

Page({
  data: { wordCount: 0, source: "正在读取词库", themeClass: "theme-dark", resources: RESOURCES },

  onShow() { this.setData({ themeClass: applyTheme() }); },

  onLoad() {
    loadVocabulary().then((catalog) => this.setData({
      wordCount: catalog.words.length,
      source: catalog.source === "remote" ? "完整在线词库" : "离线演示词库",
    })).catch((error) => console.warn("读取关于页词库统计失败", error));
  },

  copyResource(event) {
    const key = event.currentTarget.dataset.key;
    const resource = this.data.resources.find((item) => item.key === key);
    if (!resource) return;
    wx.setClipboardData({
      data: resource.url,
      success() { wx.showToast({ title: `${resource.label}地址已复制`, icon: "success" }); },
      fail() { wx.showToast({ title: "复制失败，请稍后重试", icon: "none" }); },
    });
  },
});

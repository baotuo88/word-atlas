const { loadVocabulary } = require("../../services/atlas");

Page({
  data: { wordCount: 0, source: "正在读取词库" },

  onLoad() {
    loadVocabulary().then((catalog) => this.setData({
      wordCount: catalog.words.length,
      source: catalog.source === "remote" ? "完整在线词库" : "离线演示词库",
    })).catch((error) => console.warn("读取关于页词库统计失败", error));
  },

  copyRepository() {
    wx.setClipboardData({
      data: "https://github.com/designfuchen/word-atlas",
      success() { wx.showToast({ title: "原项目地址已复制", icon: "success" }); },
    });
  },
});

const ACTIONS = [
  { id: "today", label: "今日学习", icon: "◷", type: "tab", url: "/pages/today/index" },
  { id: "vocabulary", label: "词库", icon: "▤", type: "tab", url: "/pages/vocabulary/index" },
  { id: "search", label: "全局搜索", icon: "⌕", type: "page", url: "/pages/search/index" },
  { id: "learn", label: "开始学习", icon: "✦", type: "page", url: "/pages/learn/index?mode=new" },
  { id: "practice", label: "练习", icon: "✎", type: "tab", url: "/pages/practice/index" },
  { id: "galaxy", label: "词汇星图", icon: "✧", type: "page", url: "/pages/galaxy/index" },
  { id: "placement", label: "词汇定级", icon: "◈", type: "page", url: "/pages/placement/index" },
  { id: "profile", label: "我的", icon: "◎", type: "tab", url: "/pages/profile/index" },
  { id: "about", label: "关于项目", icon: "ⓘ", type: "page", url: "/pages/about/index" },
];

function openPage(url) {
  const stack = typeof getCurrentPages === "function" ? getCurrentPages() : [];
  const navigate = stack.length >= 10 ? wx.redirectTo : wx.navigateTo;
  navigate({ url });
}

Component({
  data: { open: false, actions: ACTIONS },

  methods: {
    toggle() { this.setData({ open: !this.data.open }); },
    close() { this.setData({ open: false }); },
    stopTap() {},

    openAction(event) {
      const id = event.currentTarget.dataset.id;
      if (id === "word") {
        const wordId = event.currentTarget.dataset.wordId;
        if (!wordId) return;
        this.close();
        openPage(`/pages/word/index?id=${encodeURIComponent(wordId)}`);
        return;
      }
      const action = ACTIONS.find((item) => item.id === id);
      if (!action) return;
      this.close();
      if (action.type === "tab") wx.switchTab({ url: action.url });
      else openPage(action.url);
    },
  },
});

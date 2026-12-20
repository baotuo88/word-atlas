function getWordNavigation(words, currentId) {
  const list = Array.isArray(words) ? words : [];
  const index = list.findIndex((word) => word?.id === currentId);
  if (index < 0) return { index: 0, total: list.length, previous: null, next: null };
  return {
    index: index + 1,
    total: list.length,
    previous: index > 0 ? list[index - 1] : null,
    next: index < list.length - 1 ? list[index + 1] : null,
  };
}

module.exports = { getWordNavigation };

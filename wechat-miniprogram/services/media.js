const { ATLAS_BASE_URL } = require("../config");
const { getOfflineAudioPacks, getOfflineAudioTasks, getOfflineMediaPacks, getOfflineMediaTasks } = require("./atlas");

const CACHE_KEY = "baotuo:offline-audio-v1";
const CONCURRENCY = 4;

function readAudioCache() {
  try { return wx.getStorageSync(CACHE_KEY) || {}; } catch (_) { return {}; }
}

function writeAudioCache(cache) {
  try { wx.setStorageSync(CACHE_KEY, cache); return true; } catch (error) {
    console.warn("保存离线音频索引失败", error);
    return false;
  }
}

function resolveMediaSource(source) {
  if (!source || !source.startsWith(`${ATLAS_BASE_URL.replace(/\/$/, "")}/`)) return source;
  return readAudioCache()[source] || source;
}

function resolveAudioSource(source) { return resolveMediaSource(source); }

function unlink(filePath) {
  if (!filePath || !wx.getFileSystemManager) return;
  try { wx.getFileSystemManager().unlink({ filePath, fail() {} }); } catch (_) { /* best effort */ }
}

function startOfflineAudioPack(level, accent, onProgress) {
  let cancelled = false;
  let cursor = 0;
  let done = 0;
  let succeeded = 0;
  let failed = 0;
  const requests = new Set();
  const cache = readAudioCache();
  const report = (total) => {
    if (typeof onProgress === "function") onProgress({ level, done, total, succeeded, failed, percent: total ? Math.round(done / total * 100) : 100 });
  };

  const promise = getOfflineAudioTasks(level, accent).then(async (tasks) => {
    const total = tasks.length;
    if (!total) return { level, total, succeeded: 0, failed: 0, cancelled: false };
    const worker = async () => {
      while (!cancelled) {
        const index = cursor++;
        if (index >= total) break;
        const { id, url } = tasks[index];
        if (cache[url]) {
          succeeded += 1;
          done += 1;
          report(total);
          continue;
        }
        const filename = id.replace(/[^a-zA-Z0-9_-]/g, "_");
        const filePath = `${wx.env.USER_DATA_PATH}/baotuo-audio-${accent}-${filename}.mp3`;
        let requestTask;
        try {
          await new Promise((resolve, reject) => {
            requestTask = wx.downloadFile({
              url,
              filePath,
              success(result) {
                if (result.statusCode === 200 && result.filePath) resolve(result.filePath);
                else reject(new Error(`音频下载失败 (${result.statusCode || "network"})`));
              },
              fail: reject,
            });
            if (requestTask) requests.add(requestTask);
          });
          cache[url] = filePath;
          if (!writeAudioCache(cache)) throw new Error("离线音频索引无法保存");
          succeeded += 1;
        } catch (error) {
          unlink(filePath);
          if (!cancelled) {
            failed += 1;
            console.warn(`离线音频下载失败：${id}`, error);
          }
        } finally {
          if (requestTask) requests.delete(requestTask);
          if (!cancelled) {
            done += 1;
            report(total);
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, worker));
    return { level, total, succeeded, failed, cancelled };
  });

  return {
    promise,
    cancel() {
      cancelled = true;
      for (const request of requests) {
        try { request.abort(); } catch (_) { /* download may have completed */ }
      }
    },
  };
}

function startOfflineMediaPack(level, onProgress) {
  let cancelled = false;
  let cursor = 0;
  let done = 0;
  let succeeded = 0;
  let failed = 0;
  const requests = new Set();
  const cache = readAudioCache();
  const report = (total) => {
    if (typeof onProgress === "function") onProgress({ level, done, total, succeeded, failed, percent: total ? Math.round(done / total * 100) : 100 });
  };
  const promise = getOfflineMediaTasks(level).then(async (tasks) => {
    const total = tasks.length;
    if (!total) return { level, total: 0, succeeded: 0, failed: 0, cancelled: false };
    const worker = async () => {
      while (!cancelled) {
        const task = tasks[cursor++];
        if (!task) break;
        if (cache[task.url]) {
          succeeded += 1;
          done += 1;
          report(total);
          continue;
        }
        const filename = task.id.replace(/[^a-zA-Z0-9_-]/g, "_");
        const extension = task.url.endsWith(".webp") ? "webp" : "mp3";
        const filePath = `${wx.env.USER_DATA_PATH}/baotuo-media-${task.kind}-${filename}.${extension}`;
        let requestTask;
        try {
          await new Promise((resolve, reject) => {
            requestTask = wx.downloadFile({
              url: task.url,
              filePath,
              success(result) {
                if (result.statusCode === 200 && result.filePath) resolve(result.filePath);
                else reject(new Error(`媒体下载失败 (${result.statusCode || "network"})`));
              },
              fail: reject,
            });
            if (requestTask) requests.add(requestTask);
          });
          cache[task.url] = filePath;
          if (!writeAudioCache(cache)) throw new Error("离线媒体索引无法保存");
          succeeded += 1;
        } catch (error) {
          unlink(filePath);
          if (!cancelled) {
            failed += 1;
            console.warn(`离线媒体下载失败：${task.id}/${task.kind}`, error);
          }
        } finally {
          if (requestTask) requests.delete(requestTask);
          if (!cancelled) {
            done += 1;
            report(total);
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, worker));
    return { level, total, succeeded, failed, cancelled };
  });
  return {
    promise,
    cancel() {
      cancelled = true;
      for (const request of requests) { try { request.abort(); } catch (_) { /* already completed */ } }
    },
  };
}

async function clearOfflineAudioPack(level, accent) {
  const tasks = await getOfflineAudioTasks(level, accent);
  const cache = readAudioCache();
  let removed = 0;
  const fs = wx.getFileSystemManager?.();
  for (const task of tasks) {
    const filePath = cache[task.url];
    if (!filePath) continue;
    delete cache[task.url];
    removed += 1;
    if (fs) {
      try { fs.unlink({ filePath, fail() {} }); } catch (_) { /* best effort cleanup */ }
    }
  }
  if (!writeAudioCache(cache)) throw new Error("无法更新离线音频索引");
  return removed;
}

async function listOfflineAudioPacks(accent) {
  return getOfflineAudioPacks(accent, readAudioCache());
}

async function listOfflineMediaPacks() {
  return getOfflineMediaPacks(readAudioCache());
}

async function clearOfflineMediaPack(level) {
  const tasks = await getOfflineMediaTasks(level);
  const cache = readAudioCache();
  let removed = 0;
  const fs = wx.getFileSystemManager?.();
  for (const task of tasks) {
    const filePath = cache[task.url];
    if (!filePath) continue;
    delete cache[task.url];
    removed += 1;
    if (fs) { try { fs.unlink({ filePath, fail() {} }); } catch (_) { /* best effort */ } }
  }
  if (!writeAudioCache(cache)) throw new Error("无法更新离线媒体索引");
  return removed;
}

module.exports = { clearOfflineAudioPack, clearOfflineMediaPack, listOfflineAudioPacks, listOfflineMediaPacks, readAudioCache, resolveAudioSource, resolveMediaSource, startOfflineAudioPack, startOfflineMediaPack };

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth, maxLines) {
  const tokens = /[\u3400-\u9fff]/.test(text) ? Array.from(text) : text.split(/(\s+)/);
  const lines = [];
  let line = "";
  for (const token of tokens) {
    if (ctx.measureText(line + token).width > maxWidth && line.trim()) {
      lines.push(line.trim());
      line = token.trimStart();
      if (lines.length >= maxLines) break;
    } else line += token;
  }
  if (line.trim() && lines.length < maxLines) lines.push(line.trim());
  if (lines.length === maxLines && lines.join("").length < String(text).length) {
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function textBlock(ctx, text, x, y, width, lineHeight, maxLines) {
  const lines = wrapText(ctx, String(text || ""), width, maxLines);
  lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
  return lines.length * lineHeight;
}

function loadCanvasImage(canvas, source) {
  if (!source || !canvas.createImage) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = canvas.createImage();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}

async function drawPoster(canvas, data) {
  const ctx = canvas.getContext("2d");
  const image = data.image ? await loadCanvasImage(canvas, data.image) : null;
  const info = wx.getSystemInfoSync();
  const ratio = Math.max(2, Math.min(3, info.pixelRatio || 2));
  canvas.width = 360 * ratio;
  canvas.height = 480 * ratio;
  ctx.scale(ratio, ratio);

  ctx.fillStyle = "#f3ecdf";
  ctx.fillRect(0, 0, 360, 480);
  const gradient = ctx.createLinearGradient(0, 0, 360, 480);
  gradient.addColorStop(0, "#152239");
  gradient.addColorStop(1, "#25364f");
  roundedRect(ctx, 16, 16, 328, 448, 24);
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.strokeStyle = "rgba(233,189,127,.42)";
  ctx.lineWidth = 1;
  roundedRect(ctx, 25, 25, 310, 430, 18);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#e9bd7f";
  ctx.font = "500 10px sans-serif";
  ctx.fillText("BAOTUO ENGLISH · 宝拓开口说英语", 42, 58);
  ctx.fillStyle = "rgba(233,189,127,.35)";
  ctx.fillRect(42, 74, 276, 1);

  if (data.kind === "word") {
    ctx.save();
    roundedRect(ctx, 42, 88, 276, 100, 14);
    ctx.clip();
    ctx.fillStyle = "#31435d";
    ctx.fillRect(42, 88, 276, 100);
    if (image) {
      const scale = Math.max(276 / image.width, 100 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      ctx.drawImage(image, 42 + (276 - width) / 2, 88 + (100 - height) / 2, width, height);
    } else {
      ctx.fillStyle = "rgba(233,189,127,.22)";
      ctx.font = "600 38px serif";
      ctx.textAlign = "center";
      ctx.fillText("✦", 180, 151);
      ctx.textAlign = "left";
    }
    ctx.restore();
  }

  ctx.fillStyle = "#f6efe3";
  const wordCard = data.kind === "word";
  ctx.font = wordCard ? "600 29px serif" : "600 24px serif";
  const titleY = wordCard ? 225 : 145;
  textBlock(ctx, data.title, 42, titleY, 276, wordCard ? 32 : 30, wordCard ? 1 : 2);

  ctx.fillStyle = "#e9bd7f";
  ctx.font = "500 12px sans-serif";
  textBlock(ctx, data.subtitle || "", 42, titleY + (wordCard ? 31 : 57), 276, 16, 1);

  ctx.fillStyle = "rgba(241,238,229,.16)";
  roundedRect(ctx, 42, titleY + (wordCard ? 53 : 83), 276, 1, 1);
  ctx.fill();

  ctx.fillStyle = "#f2ebdd";
  ctx.font = wordCard ? "500 15px sans-serif" : "500 17px sans-serif";
  textBlock(ctx, data.primary || "", 42, titleY + (wordCard ? 76 : 115), 276, wordCard ? 20 : 23, wordCard ? 2 : 2);

  ctx.fillStyle = "#c1cad6";
  ctx.font = wordCard ? "400 11px sans-serif" : "400 12px sans-serif";
  textBlock(ctx, data.secondary || "", 42, titleY + (wordCard ? 124 : 166), 276, wordCard ? 15 : 17, 2);

  if (data.extra) {
    ctx.fillStyle = "rgba(233,189,127,.12)";
    roundedRect(ctx, 42, wordCard ? 384 : 390, 276, 35, 9);
    ctx.fill();
    ctx.fillStyle = "#e9bd7f";
    ctx.font = "500 11px sans-serif";
    textBlock(ctx, data.extra, 54, wordCard ? 404 : 411, 252, 13, 2);
  }

  ctx.fillStyle = "rgba(241,238,229,.16)";
  ctx.fillRect(42, 425, 276, 1);
  ctx.fillStyle = "#f2ebdd";
  ctx.font = "600 13px serif";
  ctx.fillText("宝拓开口说英语", 42, 445);
  ctx.textAlign = "right";
  ctx.fillStyle = "#a9b4c3";
  ctx.font = "400 10px sans-serif";
  ctx.fillText("每天一点点，开口更自信", 318, 445);
  return canvas;
}

function renderPoster(page, data) {
  wx.showLoading({ title: "正在生成海报" });
  return new Promise((resolve, reject) => {
    wx.createSelectorQuery().in(page).select("#sharePoster").fields({ node: true, size: true }).exec((result) => {
      const canvas = result && result[0] && result[0].node;
      if (!canvas) {
        wx.hideLoading();
        reject(new Error("poster canvas is unavailable"));
        return;
      }
      try {
        drawPoster(canvas, data).then(() => wx.canvasToTempFilePath({
          canvas,
          destWidth: 1080,
          destHeight: 1440,
          success(response) { wx.hideLoading(); resolve(response.tempFilePath); },
          fail(error) { wx.hideLoading(); reject(error); },
        }, page)).catch((error) => { wx.hideLoading(); reject(error); });
      } catch (error) {
        wx.hideLoading();
        reject(error);
      }
    });
  });
}

async function sharePoster(page, data) {
  try {
    const path = await renderPoster(page, data);
    if (typeof wx.showShareImageMenu === "function") {
      wx.showShareImageMenu({
        path,
        success() {},
        fail(error) {
          console.warn("打开图片分享菜单失败", error);
          wx.showToast({ title: "图片已生成，但当前微信版本无法直接分享", icon: "none" });
        },
      });
    } else {
      wx.showToast({ title: "当前微信版本暂不支持图片分享", icon: "none" });
    }
  } catch (error) {
    console.warn("生成分享海报失败", error);
    wx.showToast({ title: "海报生成失败，请稍后重试", icon: "none" });
  }
}

module.exports = { renderPoster, sharePoster };

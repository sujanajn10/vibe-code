const CANVAS_W = 1080;
const CANVAS_H = 1350;
const BROWN = "#3a231e";

const state = {
  theme: "collage", // "collage" (9) | "retro" (5)
  tracks: [],
  filteredTracks: [],
  selected: new Array(9).fill(null),
  bgColor: "#8CA7E2",
  ipodColor: "#F5C7DB",
  dragSrcIndex: null,
};

function getMaxSlots() {
  return state.theme === "retro" ? 5 : 9;
}

// Demo playlist using Spotify's public Today's Top Hits / sample covers
const DEMO_PLAYLIST_URL = "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M";

const els = {
  playlistUrl: document.getElementById("playlistUrl"),
  loadBtn: document.getElementById("loadBtn"),
  demoBtn: document.getElementById("demoBtn"),
  statusMsg: document.getElementById("statusMsg"),
  songSearch: document.getElementById("songSearch"),
  songList: document.getElementById("songList"),
  selectedCount: document.getElementById("selectedCount"),
  clearGridBtn: document.getElementById("clearGridBtn"),
  collageGrid: document.getElementById("collageGrid"),
  downloadBtn: document.getElementById("downloadBtn"),
  poster: document.getElementById("posterCanvasPreview"),
  retroPoster: document.getElementById("retroPosterPreview"),
  themeCollageBtn: document.getElementById("themeCollageBtn"),
  themeRetroBtn: document.getElementById("themeRetroBtn"),
  maxSlotsLabel: document.getElementById("maxSlotsLabel"),
  maxSlotsTotal: document.getElementById("maxSlotsTotal"),
  collageControls: document.getElementById("collageControls"),
  retroControls: document.getElementById("retroControls"),
  retroCardsList: document.getElementById("retroCardsList"),
  retroTitle1: document.getElementById("retroTitle1"),
  retroTitle2: document.getElementById("retroTitle2"),
  retroSubtitle: document.getElementById("retroSubtitle"),
  retroSubtitlePill: document.getElementById("retroSubtitlePill"),
  toggleRetroSwirls: document.getElementById("toggleRetroSwirls"),
  toggleRetroCord: document.getElementById("toggleRetroCord"),
  toggleRetroButtons: document.getElementById("toggleRetroButtons"),
  retroSwirls: document.getElementById("retroSwirls"),
  retroHeartCord: document.getElementById("retroHeartCord"),
  retroStarButtons: document.getElementById("retroStarButtons"),
  retroSwatches: document.querySelectorAll(".retro-swatch"),

  titleLine1: document.getElementById("titleLine1"),
  titleLine2: document.getElementById("titleLine2"),
  previewTitle1: document.getElementById("previewTitle1"),
  previewTitle2: document.getElementById("previewTitle2"),

  noteTopRight: document.getElementById("noteTopRight"),
  noteMiddle: document.getElementById("noteMiddle"),
  noteBottomLeft: document.getElementById("noteBottomLeft"),
  stickerTopRight: document.getElementById("stickerTopRight"),
  stickerMiddle: document.getElementById("stickerMiddle"),
  stickerBottomLeft: document.getElementById("stickerBottomLeft"),

  toggleSongNames: document.getElementById("toggleSongNames"),
  toggleSnoopy: document.getElementById("toggleSnoopy"),
  toggleStars: document.getElementById("toggleStars"),
  toggleEarphones: document.getElementById("toggleEarphones"),
  toggleDots: document.getElementById("toggleDots"),

  decoSnoopy: document.getElementById("decoSnoopy"),
  decoSnoopyImg: document.getElementById("decoSnoopyImg"),
  characterUpload: document.getElementById("characterUpload"),
  decoStars: document.getElementById("decoStars"),
  decoEarphones: document.getElementById("decoEarphones"),
  decoDots: document.getElementById("decoDots"),

  swatches: document.querySelectorAll(".swatch"),
  customBgColor: document.getElementById("customBgColor"),
};

function setStatus(message, isError = false) {
  els.statusMsg.textContent = message;
  els.statusMsg.classList.toggle("error", isError);
}

function proxiedUrl(url) {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("/")) return url;
  return `/api/image-proxy?url=${encodeURIComponent(url)}`;
}

async function loadPlaylist(url) {
  const trimmed = url.trim();
  if (!trimmed) {
    setStatus("Paste a Spotify playlist link first.", true);
    return;
  }

  els.loadBtn.disabled = true;
  setStatus("Loading playlist...");

  try {
    const res = await fetch(`/api/playlist?url=${encodeURIComponent(trimmed)}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to load playlist");
    }

    state.tracks = data.tracks || [];
    state.filteredTracks = state.tracks;
    els.songSearch.disabled = false;
    els.songSearch.value = "";

    setStatus(`Loaded ${state.tracks.length} songs from "${data.title}"`);
    renderSongList();
  } catch (err) {
    setStatus(err.message || "Could not load playlist", true);
  } finally {
    els.loadBtn.disabled = false;
  }
}

function getSlotOfTrack(trackId) {
  const max = getMaxSlots();
  return state.selected.slice(0, max).findIndex((t) => t && t.id === trackId);
}

function toggleTrackSelection(track) {
  const max = getMaxSlots();
  const existingIdx = getSlotOfTrack(track.id);
  if (existingIdx !== -1) {
    state.selected[existingIdx] = null;
  } else {
    let emptyIdx = -1;
    for (let i = 0; i < max; i++) {
      if (state.selected[i] === null) {
        emptyIdx = i;
        break;
      }
    }
    if (emptyIdx === -1) {
      setStatus(`All ${max} slots are full! Click a tile to remove one.`, true);
      return;
    }
    state.selected[emptyIdx] = track;
  }
  renderSongList();
  renderActiveTheme();
}

function renderActiveTheme() {
  if (state.theme === "retro") {
    renderRetroCards();
  } else {
    renderGrid();
  }
}

function renderSongList() {
  const max = getMaxSlots();
  const count = state.selected.slice(0, max).filter(Boolean).length;
  els.selectedCount.textContent = String(count);
  els.maxSlotsLabel.textContent = String(max);
  els.maxSlotsTotal.textContent = String(max);

  if (!state.tracks.length) {
    els.songList.innerHTML = `<div class="empty-state">Paste a public Spotify playlist link above (or click <strong>Try sample playlist</strong>) to browse songs.</div>`;
    return;
  }

  if (!state.filteredTracks.length) {
    els.songList.innerHTML = `<div class="empty-state">No songs match your search.</div>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const track of state.filteredTracks) {
    const slotIdx = getSlotOfTrack(track.id);
    const isSelected = slotIdx !== -1;

    const item = document.createElement("div");
    item.className = `song-item${isSelected ? " selected" : ""}`;
    item.addEventListener("click", () => toggleTrackSelection(track));

    const img = document.createElement("img");
    img.className = "song-thumb";
    img.loading = "lazy";
    img.src = track.coverUrl ? proxiedUrl(track.coverUrl) : "";
    img.alt = track.title;

    const meta = document.createElement("div");
    meta.className = "song-meta";
    const titleEl = document.createElement("div");
    titleEl.className = "song-title";
    titleEl.textContent = track.title;
    const artistEl = document.createElement("div");
    artistEl.className = "song-artist";
    artistEl.textContent = track.artist || "Unknown artist";
    meta.append(titleEl, artistEl);

    const badge = document.createElement("div");
    badge.className = "song-slot-badge";
    badge.textContent = isSelected ? String(slotIdx + 1) : "+";

    item.append(img, meta, badge);
    fragment.appendChild(item);
  }

  els.songList.innerHTML = "";
  els.songList.appendChild(fragment);
}

function renderGrid() {
  const max = getMaxSlots();
  const count = state.selected.slice(0, max).filter(Boolean).length;
  els.selectedCount.textContent = String(count);

  const fragment = document.createDocumentFragment();
  state.selected.slice(0, 9).forEach((track, idx) => {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.draggable = Boolean(track);

    tile.addEventListener("dragstart", () => {
      state.dragSrcIndex = idx;
    });

    tile.addEventListener("dragover", (e) => {
      e.preventDefault();
      tile.classList.add("drag-over");
    });

    tile.addEventListener("dragleave", () => {
      tile.classList.remove("drag-over");
    });

    tile.addEventListener("drop", (e) => {
      e.preventDefault();
      tile.classList.remove("drag-over");
      if (state.dragSrcIndex === null || state.dragSrcIndex === idx) return;
      const tmp = state.selected[idx];
      state.selected[idx] = state.selected[state.dragSrcIndex];
      state.selected[state.dragSrcIndex] = tmp;
      state.dragSrcIndex = null;
      renderGrid();
      renderSongList();
    });

    if (track) {
      const img = document.createElement("img");
      img.src = proxiedUrl(track.coverUrl);
      img.alt = `${track.title} cover`;
      img.crossOrigin = "anonymous";

      const removeBtn = document.createElement("button");
      removeBtn.className = "tile-remove";
      removeBtn.type = "button";
      removeBtn.title = "Remove song";
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.selected[idx] = null;
        renderGrid();
        renderSongList();
      });

      tile.title = `${track.title} — ${track.artist} (click to remove or drag to swap)`;
      tile.addEventListener("click", () => {
        state.selected[idx] = null;
        renderGrid();
        renderSongList();
      });

      tile.append(img, removeBtn);
      if (els.toggleSongNames.checked) {
        const label = document.createElement("div");
        label.className = "tile-label";
        label.textContent = track.title;
        tile.appendChild(label);
      }
    } else {
      const ph = document.createElement("span");
      ph.className = "tile-placeholder";
      ph.textContent = String(idx + 1);
      tile.appendChild(ph);
    }

    fragment.appendChild(tile);
  });

  els.collageGrid.innerHTML = "";
  els.collageGrid.appendChild(fragment);
}

function renderRetroCards() {
  const max = getMaxSlots();
  const count = state.selected.slice(0, max).filter(Boolean).length;
  els.selectedCount.textContent = String(count);

  const fragment = document.createDocumentFragment();
  for (let idx = 0; idx < 5; idx++) {
    const track = state.selected[idx];
    const card = document.createElement("div");
    card.className = "retro-card";
    card.draggable = Boolean(track);

    card.addEventListener("dragstart", () => {
      state.dragSrcIndex = idx;
    });
    card.addEventListener("dragover", (e) => {
      e.preventDefault();
      card.classList.add("drag-over");
    });
    card.addEventListener("dragleave", () => {
      card.classList.remove("drag-over");
    });
    card.addEventListener("drop", (e) => {
      e.preventDefault();
      card.classList.remove("drag-over");
      if (state.dragSrcIndex === null || state.dragSrcIndex === idx) return;
      const tmp = state.selected[idx];
      state.selected[idx] = state.selected[state.dragSrcIndex];
      state.selected[state.dragSrcIndex] = tmp;
      state.dragSrcIndex = null;
      renderRetroCards();
      renderSongList();
    });

    if (track) {
      const img = document.createElement("img");
      img.className = "retro-card-cover";
      img.src = proxiedUrl(track.coverUrl);
      img.alt = track.title;
      img.crossOrigin = "anonymous";

      const info = document.createElement("div");
      info.className = "retro-card-info";
      const tEl = document.createElement("div");
      tEl.className = "retro-card-title";
      tEl.textContent = track.title;
      const aEl = document.createElement("div");
      aEl.className = "retro-card-artist";
      aEl.textContent = track.artist || "Unknown artist";
      const pill = document.createElement("span");
      pill.className = "retro-preview-pill";
      pill.textContent = "Preview";
      info.append(tEl, aEl, pill);

      const icons = document.createElement("div");
      icons.className = "retro-card-icons";
      icons.innerHTML = `<span title="Spotify">◉</span><span>▶</span>`;

      card.title = `${track.title} — ${track.artist} (click to remove or drag to swap)`;
      card.addEventListener("click", () => {
        state.selected[idx] = null;
        renderRetroCards();
        renderSongList();
      });

      card.append(img, info, icons);
    } else {
      const ph = document.createElement("div");
      ph.className = "retro-card-placeholder";
      ph.textContent = String(idx + 1);

      const info = document.createElement("div");
      info.className = "retro-card-info";
      const tEl = document.createElement("div");
      tEl.className = "retro-card-title";
      tEl.textContent = `Song slot ${idx + 1}`;
      const aEl = document.createElement("div");
      aEl.className = "retro-card-artist";
      aEl.textContent = "Pick a song from the list";
      info.append(tEl, aEl);

      card.append(ph, info);
    }

    fragment.appendChild(card);
  }

  els.retroCardsList.innerHTML = "";
  els.retroCardsList.appendChild(fragment);
}

function syncCustomization() {
  els.previewTitle1.textContent = els.titleLine1.value;
  els.previewTitle2.textContent = els.titleLine2.value;
  els.retroTitle1.textContent = els.titleLine1.value;
  els.retroTitle2.textContent = els.titleLine2.value;

  const subVal = els.retroSubtitle.value.trim();
  els.retroSubtitlePill.textContent = subVal;
  els.retroSubtitlePill.classList.toggle("hidden", !subVal);
  els.retroSwirls.style.display = els.toggleRetroSwirls.checked ? "" : "none";
  els.retroHeartCord.style.display = els.toggleRetroCord.checked ? "" : "none";
  els.retroStarButtons.style.display = els.toggleRetroButtons.checked ? "" : "none";

  const updateSticker = (inputEl, stickerEl) => {
    const val = inputEl.value.trim();
    stickerEl.textContent = val;
    stickerEl.classList.toggle("hidden", !val);
  };

  updateSticker(els.noteTopRight, els.stickerTopRight);
  updateSticker(els.noteMiddle, els.stickerMiddle);
  updateSticker(els.noteBottomLeft, els.stickerBottomLeft);

  els.decoSnoopy.style.display = els.toggleSnoopy.checked ? "" : "none";
  els.decoStars.style.display = els.toggleStars.checked ? "" : "none";
  els.decoEarphones.style.display = els.toggleEarphones.checked ? "" : "none";
  els.decoDots.style.display = els.toggleDots.checked ? "" : "none";
}

function setBgColor(hex) {
  state.bgColor = hex;
  els.poster.style.setProperty("--poster-bg", hex);
  els.customBgColor.value = hex;
  els.swatches.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.color.toLowerCase() === hex.toLowerCase());
  });
}

function setIpodColor(hex) {
  state.ipodColor = hex;
  els.retroPoster.style.setProperty("--ipod-color", hex);
  els.retroSwatches.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.color.toLowerCase() === hex.toLowerCase());
  });
}

function switchTheme(theme) {
  state.theme = theme;
  const isRetro = theme === "retro";

  els.themeCollageBtn.classList.toggle("active", !isRetro);
  els.themeRetroBtn.classList.toggle("active", isRetro);

  els.poster.style.display = isRetro ? "none" : "block";
  els.retroPoster.style.display = isRetro ? "block" : "none";
  els.collageControls.style.display = isRetro ? "none" : "flex";
  els.retroControls.style.display = isRetro ? "flex" : "none";

  if (isRetro && els.titleLine1.value === "My music" && els.titleLine2.value === "taste") {
    els.titleLine1.value = "My";
    els.titleLine2.value = "playlist";
  } else if (!isRetro && els.titleLine1.value === "My" && els.titleLine2.value === "playlist") {
    els.titleLine1.value = "My music";
    els.titleLine2.value = "taste";
  }

  syncCustomization();
  renderSongList();
  renderActiveTheme();
}

// --- Canvas Export Helpers ---
function truncateText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(out + "…").width > maxW) {
    out = out.slice(0, -1);
  }
  return out.trimEnd() + "…";
}

async function renderRetroPosterCanvas(ctx) {
  // 1. Cream graph paper background
  ctx.fillStyle = "#FAF8F3";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.strokeStyle = "rgba(190, 195, 205, 0.42)";
  ctx.lineWidth = 2;
  const step = 48;
  for (let x = 0; x <= CANVAS_W; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CANVAS_H);
    ctx.stroke();
  }
  for (let y = 0; y <= CANVAS_H; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_W, y);
    ctx.stroke();
  }

  // 2. Top-right pixel swirls
  if (els.toggleRetroSwirls.checked) {
    const swirlSvg = els.retroSwirls.querySelector("svg");
    if (swirlSvg) {
      const swirlImg = await svgElementToImage(swirlSvg);
      const sw = CANVAS_W * 0.52;
      const sh = sw * (150 / 260);
      ctx.drawImage(swirlImg, CANVAS_W - sw, 0, sw, sh);
    }
  }

  // 3. Pixel Title
  ctx.save();
  ctx.font = '700 112px "Pixelify Sans", "DM Sans", sans-serif';
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  const tx = CANVAS_W * 0.05;
  const ty = CANVAS_H * 0.035;
  const lines = [els.titleLine1.value, els.titleLine2.value];
  lines.forEach((line, i) => {
    const ly = ty + i * 100;
    ctx.fillStyle = "#2B2528";
    ctx.fillText(line, tx + 5, ly + 5);
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#2B2528";
    ctx.strokeText(line, tx, ly);
    ctx.fillStyle = "#F7C5DC";
    ctx.fillText(line, tx, ly);
  });
  ctx.restore();

  // 4. Subtitle Oval
  const subText = els.retroSubtitle.value.trim();
  if (subText) {
    ctx.save();
    ctx.font = '500 26px "Playfair Display", Georgia, serif';
    const boxX = CANVAS_W * 0.04;
    const boxY = CANVAS_H * 0.255;
    const boxW = CANVAS_W * 0.39;
    const boxH = 88;
    ctx.beginPath();
    ctx.ellipse(boxX + boxW / 2, boxY + boxH / 2, boxW / 2, boxH / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#CEE3FA";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#2B2528";
    ctx.stroke();

    ctx.fillStyle = "#201D1F";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const words = subText.split(/\s+/);
    const subLines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > boxW - 56 && cur) {
        subLines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) subLines.push(cur);
    const lineH = 30;
    const startY = boxY + boxH / 2 - ((subLines.length - 1) * lineH) / 2;
    subLines.forEach((l, i) => ctx.fillText(l, boxX + boxW / 2, startY + i * lineH));
    ctx.restore();
  }

  // 5. 5 Staggered Song Cards
  const loadedImages = await Promise.all(
    state.selected.slice(0, 5).map(async (track) => {
      if (!track || !track.coverUrl) return null;
      try {
        return await loadImage(proxiedUrl(track.coverUrl));
      } catch {
        return null;
      }
    })
  );

  const listX = CANVAS_W * 0.395;
  const listY = CANVAS_H * 0.21;
  const cardW = CANVAS_W * 0.56;
  const cardH = 166;
  const cardGap = 32;

  for (let i = 0; i < 5; i++) {
    const offsetX = i === 1 ? -30 : i === 3 ? -24 : 0;
    const cx = listX + offsetX;
    const cy = listY + i * (cardH + cardGap);
    const track = state.selected[i];

    ctx.save();
    ctx.shadowColor = "rgba(45, 38, 35, 0.16)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    drawRoundedRectPath(ctx, cx, cy, cardW, cardH, 22);
    ctx.fillStyle = "#F5F1E8";
    ctx.fill();
    ctx.restore();

    const coverSize = 128;
    const coverX = cx + 18;
    const coverY = cy + (cardH - coverSize) / 2;
    ctx.save();
    drawRoundedRectPath(ctx, coverX, coverY, coverSize, coverSize, 16);
    ctx.clip();
    if (loadedImages[i]) {
      drawCoverImage(ctx, loadedImages[i], coverX, coverY, coverSize, coverSize);
    } else {
      ctx.fillStyle = "#E5E0D5";
      ctx.fillRect(coverX, coverY, coverSize, coverSize);
    }
    ctx.restore();

    const textX = coverX + coverSize + 22;
    const textMaxW = cardW - (coverSize + 96);
    ctx.save();
    ctx.textBaseline = "top";
    ctx.fillStyle = "#1F1B1A";
    ctx.font = '700 30px "DM Sans", sans-serif';
    ctx.fillText(truncateText(ctx, track ? track.title : `Song slot ${i + 1}`, textMaxW), textX, cy + 26);

    ctx.fillStyle = "#5B5550";
    ctx.font = '500 23px "DM Sans", sans-serif';
    ctx.fillText(truncateText(ctx, track ? (track.artist || "Unknown artist") : "Pick a song", textMaxW), textX, cy + 66);

    drawRoundedRectPath(ctx, textX, cy + 108, 114, 34, 8);
    ctx.fillStyle = "#E4DFD6";
    ctx.fill();
    ctx.fillStyle = "#4B4642";
    ctx.font = '600 19px "DM Sans", sans-serif';
    ctx.fillText("Preview", textX + 20, cy + 114);

    const rx = cx + cardW - 44;
    ctx.fillStyle = "#2F2C2A";
    ctx.beginPath();
    ctx.arc(rx + 6, cy + 36, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '700 24px "DM Sans", sans-serif';
    ctx.fillText("▶", rx - 4, cy + 114);
    ctx.restore();
  }

  // 6. Tilted iPod
  ctx.save();
  const ipodW = CANVAS_W * 0.48;
  const ipodH = ipodW * 1.65;
  ctx.translate(CANVAS_W * 0.20, CANVAS_H * 0.86);
  ctx.rotate((-16 * Math.PI) / 180);
  ctx.shadowColor = "rgba(35, 25, 30, 0.24)";
  ctx.shadowBlur = 32;
  ctx.shadowOffsetX = 14;
  ctx.shadowOffsetY = 16;
  drawRoundedRectPath(ctx, -ipodW / 2, -ipodH / 2, ipodW, ipodH, 46);
  ctx.fillStyle = state.ipodColor;
  ctx.fill();
  ctx.shadowColor = "transparent";

  const scrW = ipodW * 0.84;
  const scrH = ipodH * 0.34;
  drawRoundedRectPath(ctx, -scrW / 2, -ipodH / 2 + 48, scrW, scrH, 18);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.fillStyle = "#E9A3C4";
  ctx.font = '700 76px "Pixelify Sans", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★ 5", 0, -ipodH / 2 + 48 + scrH / 2);

  const wheelR = ipodW * 0.38;
  const wheelY = ipodH * 0.17;
  ctx.beginPath();
  ctx.arc(0, wheelY, wheelR, 0, Math.PI * 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, wheelY, wheelR * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = "#F8F5F7";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#EADDE4";
  ctx.stroke();

  ctx.fillStyle = "#E59DBE";
  ctx.font = '700 22px "DM Sans", sans-serif';
  ctx.fillText("♥♥", 0, wheelY - wheelR * 0.66);
  ctx.fillText("|◀◀", -wheelR * 0.65, wheelY);
  ctx.fillText("▶▶|", wheelR * 0.65, wheelY);
  ctx.restore();

  // 7. Heart Cord
  if (els.toggleRetroCord.checked) {
    const cordSvg = els.retroHeartCord.querySelector("svg");
    if (cordSvg) {
      const cordImg = await svgElementToImage(cordSvg);
      const cw = CANVAS_W * 0.48;
      const ch = cw * (220 / 360);
      ctx.drawImage(cordImg, CANVAS_W * 0.31, CANVAS_H - ch + 20, cw, ch);
    }
  }

  // 8. Star Buttons
  if (els.toggleRetroButtons.checked) {
    const yBtn = els.retroStarButtons.querySelector(".star-btn-yellow");
    const pBtn = els.retroStarButtons.querySelector(".star-btn-pink");
    if (yBtn) {
      const yImg = await svgElementToImage(yBtn);
      const s = CANVAS_W * 0.105;
      ctx.drawImage(yImg, CANVAS_W * 0.32, CANVAS_H * 0.33, s, s);
    }
    if (pBtn) {
      const pImg = await svgElementToImage(pBtn);
      const s = CANVAS_W * 0.14;
      ctx.drawImage(pImg, CANVAS_W - s + 18, CANVAS_H - s + 18, s, s);
    }
  }
}
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

async function svgElementToImage(svgEl) {
  const clone = svgEl.cloneNode(true);
  if (!clone.getAttribute("xmlns")) {
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  }
  const xml = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCoverImage(ctx, img, x, y, w, h) {
  const imgRatio = img.width / img.height;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (imgRatio > boxRatio) {
    sw = img.height * boxRatio;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / boxRatio;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawStar(ctx, cx, cy, outerR, innerR, rotationDeg, fill) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawStickerNote(ctx, text, x, y, maxW, align = "center") {
  if (!text) return;
  ctx.save();
  ctx.font = '500 28px "Barlow Condensed", "DM Sans", sans-serif';
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxW - 28 && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const lineH = 34;
  const padX = 18;
  const padY = 10;
  const textW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const boxW = textW + padX * 2;
  const boxH = lines.length * lineH + padY * 2;

  ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
  ctx.fillRect(x, y, boxW, boxH);

  ctx.fillStyle = "#241b19";
  ctx.textBaseline = "top";
  ctx.textAlign = align;
  lines.forEach((line, i) => {
    const tx = align === "center" ? x + boxW / 2 : x + padX;
    ctx.fillText(line, tx, y + padY + i * lineH);
  });
  ctx.restore();
}

async function exportPosterPng() {
  els.downloadBtn.disabled = true;
  const originalText = els.downloadBtn.innerHTML;
  els.downloadBtn.textContent = "Rendering...";

  try {
    await document.fonts.ready;

    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext("2d");

    if (state.theme === "retro") {
      await renderRetroPosterCanvas(ctx);
      const link = document.createElement("a");
      link.download = "retro-playlist.png";
      link.href = canvas.toDataURL("image/png");
      link.click();
      return;
    }

    // 1. Background
    ctx.fillStyle = state.bgColor;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle paper grain
    ctx.save();
    for (let y = 0; y < CANVAS_H; y += 6) {
      for (let x = 0; x < CANVAS_W; x += 6) {
        const hash = ((x * 73856093) ^ (y * 19349663)) & 255;
        ctx.fillStyle = hash > 128 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.025)";
        ctx.fillRect(x, y, 3, 3);
      }
    }
    ctx.restore();

    // 2. Dots
    if (els.toggleDots.checked) {
      ctx.fillStyle = BROWN;
      const dots = [
        [CANVAS_W * 0.082, CANVAS_H * 0.065, 18],
        [CANVAS_W * 0.938, CANVAS_H * 0.178, 18],
        [CANVAS_W * 0.055, CANVAS_H * 0.842, 18],
        [CANVAS_W * 0.948, CANVAS_H * 0.842, 18],
      ];
      for (const [cx, cy, r] of dots) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Stars (behind grid)
    if (els.toggleStars.checked) {
      drawStar(ctx, CANVAS_W * 0.055, CANVAS_H * 0.30, 92, 40, -16, "#F6ED9A");
      drawStar(ctx, CANVAS_W * 0.875, CANVAS_H * 0.485, 96, 42, 14, "#F6ED9A");
    }

    // 4. Title
    ctx.save();
    ctx.fillStyle = BROWN;
    ctx.font = '700 92px "Fredoka", "DM Sans", sans-serif';
    ctx.textBaseline = "top";
    ctx.fillText(els.titleLine1.value, CANVAS_W * 0.205, CANVAS_H * 0.055);
    ctx.fillText(els.titleLine2.value, CANVAS_W * 0.205, CANVAS_H * 0.055 + 88);
    ctx.restore();

    // 5. 3x3 Grid
    const gridX = CANVAS_W * 0.10;
    const gridY = CANVAS_H * 0.264;
    const gridSize = CANVAS_W * 0.80;
    const gap = gridSize * 0.026;
    const tileSize = (gridSize - gap * 2) / 3;
    const radius = tileSize * 0.09;

    const loadedImages = await Promise.all(
      state.selected.map(async (track) => {
        if (!track || !track.coverUrl) return null;
        try {
          return await loadImage(proxiedUrl(track.coverUrl));
        } catch {
          return null;
        }
      })
    );

    for (let i = 0; i < 9; i++) {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const tx = gridX + col * (tileSize + gap);
      const ty = gridY + row * (tileSize + gap);

      ctx.save();
      drawRoundedRectPath(ctx, tx, ty, tileSize, tileSize, radius);
      ctx.clip();

      const img = loadedImages[i];
      if (img) {
        drawCoverImage(ctx, img, tx, ty, tileSize, tileSize);
      } else {
        ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
        ctx.fillRect(tx, ty, tileSize, tileSize);
      }

      if (els.toggleSongNames.checked && state.selected[i]) {
        const grad = ctx.createLinearGradient(0, ty + tileSize * 0.62, 0, ty + tileSize);
        grad.addColorStop(0, "rgba(20, 14, 12, 0)");
        grad.addColorStop(1, "rgba(20, 14, 12, 0.84)");
        ctx.fillStyle = grad;
        ctx.fillRect(tx, ty + tileSize * 0.62, tileSize, tileSize * 0.38);

        ctx.fillStyle = "#ffffff";
        ctx.font = '600 20px "DM Sans", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        let title = state.selected[i].title || "";
        const maxLabelW = tileSize - 20;
        while (title.length > 1 && ctx.measureText(title).width > maxLabelW) {
          title = title.slice(0, -1);
        }
        if (title !== state.selected[i].title) title = title.trimEnd() + "…";
        ctx.fillText(title, tx + tileSize / 2, ty + tileSize - 10);
      }
      ctx.restore();

      ctx.save();
      drawRoundedRectPath(ctx, tx, ty, tileSize, tileSize, radius);
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = BROWN;
      ctx.stroke();
      ctx.restore();
    }

    // 6. Custom Character / Sticker Image
    if (els.toggleSnoopy.checked && els.decoSnoopyImg.src && els.decoSnoopyImg.style.display !== "none") {
      const charImg = await loadImage(els.decoSnoopyImg.src);
      const sw = CANVAS_W * 0.245;
      const sh = sw * (charImg.height / charImg.width);
      ctx.drawImage(charImg, CANVAS_W * 0.63, CANVAS_H * 0.095, sw, sh);
    }

    // 7. Earphones
    if (els.toggleEarphones.checked) {
      const earSvg = els.decoEarphones.querySelector("svg");
      if (earSvg) {
        const earImg = await svgElementToImage(earSvg);
        const ew = CANVAS_W * 0.30;
        const eh = ew * (260 / 180);
        ctx.drawImage(earImg, CANVAS_W * 0.72, CANVAS_H - eh + 24, ew, eh);
      }
    }

    // 8. Optional Sticker Notes
    drawStickerNote(
      ctx,
      els.noteTopRight.value.trim(),
      CANVAS_W * 0.63,
      CANVAS_H * 0.018,
      365,
      "center"
    );
    drawStickerNote(
      ctx,
      els.noteMiddle.value.trim(),
      CANVAS_W * 0.51,
      CANVAS_H * 0.555,
      325,
      "left"
    );
    drawStickerNote(
      ctx,
      els.noteBottomLeft.value.trim(),
      CANVAS_W * 0.098,
      CANVAS_H * 0.925,
      360,
      "center"
    );

    // 9. Trigger Download
    const link = document.createElement("a");
    link.download = "my-music-taste.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  } catch (err) {
    setStatus(`Export failed: ${err.message}`, true);
  } finally {
    els.downloadBtn.disabled = false;
    els.downloadBtn.innerHTML = originalText;
  }
}

// Event Listeners
els.loadBtn.addEventListener("click", () => loadPlaylist(els.playlistUrl.value));
els.playlistUrl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") loadPlaylist(els.playlistUrl.value);
});

els.demoBtn.addEventListener("click", () => {
  els.playlistUrl.value = DEMO_PLAYLIST_URL;
  loadPlaylist(DEMO_PLAYLIST_URL);
});

els.songSearch.addEventListener("input", () => {
  const q = els.songSearch.value.trim().toLowerCase();
  if (!q) {
    state.filteredTracks = state.tracks;
  } else {
    state.filteredTracks = state.tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.artist && t.artist.toLowerCase().includes(q))
    );
  }
  renderSongList();
});

els.clearGridBtn.addEventListener("click", () => {
  state.selected.fill(null);
  renderActiveTheme();
  renderSongList();
});

[
  els.titleLine1,
  els.titleLine2,
  els.noteTopRight,
  els.noteMiddle,
  els.noteBottomLeft,
  els.retroSubtitle,
  els.toggleRetroSwirls,
  els.toggleRetroCord,
  els.toggleRetroButtons,
  els.toggleSongNames,
  els.toggleSnoopy,
  els.toggleStars,
  els.toggleEarphones,
  els.toggleDots,
].forEach((el) => el.addEventListener("input", () => {
  syncCustomization();
  renderActiveTheme();
}));

els.themeCollageBtn.addEventListener("click", () => switchTheme("collage"));
els.themeRetroBtn.addEventListener("click", () => switchTheme("retro"));

els.retroSwatches.forEach((btn) => {
  btn.addEventListener("click", () => setIpodColor(btn.dataset.color));
});

els.swatches.forEach((btn) => {
  btn.addEventListener("click", () => setBgColor(btn.dataset.color));
});
els.customBgColor.addEventListener("input", (e) => setBgColor(e.target.value));

els.downloadBtn.addEventListener("click", exportPosterPng);

async function removeOuterBackground(dataUrl) {
  const img = await loadImage(dataUrl);
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;

  // If corners are already transparent, keep original transparency
  const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
  if (corners.every((idx) => d[idx + 3] < 20)) {
    return canvas.toDataURL("image/png");
  }

  // Average opaque corner colors as background reference
  let sumR = 0, sumG = 0, sumB = 0, count = 0;
  for (const idx of corners) {
    if (d[idx + 3] >= 20) {
      sumR += d[idx];
      sumG += d[idx + 1];
      sumB += d[idx + 2];
      count++;
    }
  }
  const bgR = count ? sumR / count : 255;
  const bgG = count ? sumG / count : 255;
  const bgB = count ? sumB / count : 255;
  const tolerance = 45;

  const isBg = (p) => {
    const i = p * 4;
    if (d[i + 3] < 20) return true;
    const dr = d[i] - bgR;
    const dg = d[i + 1] - bgG;
    const db = d[i + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db) <= tolerance;
  };

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueue = (x, y) => {
    const p = y * w + x;
    if (!visited[p] && isBg(p)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    d[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) enqueue(x - 1, y);
    if (x < w - 1) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y < h - 1) enqueue(x, y + 1);
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL("image/png");
}

els.characterUpload.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const cleaned = await removeOuterBackground(reader.result);
      els.decoSnoopyImg.src = cleaned;
    } catch {
      els.decoSnoopyImg.src = reader.result;
    }
    els.decoSnoopyImg.style.display = "block";
    els.toggleSnoopy.checked = true;
    syncCustomization();
  };
  reader.readAsDataURL(file);
});

// Initial render
syncCustomization();
renderGrid();

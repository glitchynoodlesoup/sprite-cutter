const els = {
  fileInput: document.getElementById('fileInput'),
  fileInputHero: document.getElementById('fileInputHero'),
  topUpload: document.getElementById('topUpload'),
  fileInfo: document.getElementById('fileInfo'),
  emptyState: document.getElementById('emptyState'),
  app: document.getElementById('app'),
  canvas: document.getElementById('sheetCanvas'),
  frames: document.getElementById('frames'),
  status: document.getElementById('status'),
  coordLabel: document.getElementById('coordLabel'),
  cropSizeLabel: document.getElementById('cropSizeLabel'),
  cellCountLabel: document.getElementById('cellCountLabel'),
  frameCountLabel: document.getElementById('frameCountLabel'),
  zoomLabel: document.getElementById('zoomLabel'),
  zoomIn: document.getElementById('zoomIn'),
  zoomOut: document.getElementById('zoomOut'),
  resetMargin: document.getElementById('resetMargin'),
  previewButton: document.getElementById('previewButton'),
  downloadButton: document.getElementById('downloadButton'),
  inputs: {
    frameWidth: document.getElementById('frameWidth'),
    frameHeight: document.getElementById('frameHeight'),
    marginX: document.getElementById('marginX'),
    marginY: document.getElementById('marginY'),
    spacingX: document.getElementById('spacingX'),
    spacingY: document.getElementById('spacingY'),
    innerLeft: document.getElementById('innerLeft'),
    innerRight: document.getElementById('innerRight'),
    innerTop: document.getElementById('innerTop'),
    innerBottom: document.getElementById('innerBottom'),
    namingPrefix: document.getElementById('namingPrefix'),
    startIndex: document.getElementById('startIndex'),
    maxFrames: document.getElementById('maxFrames'),
    alphaThreshold: document.getElementById('alphaThreshold'),
    skipEmptyByAlpha: document.getElementById('skipEmptyByAlpha'),
  }
};

const ctx = els.canvas.getContext('2d', { willReadFrequently: true });
const sourceCanvas = document.createElement('canvas');
const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
let sourceImage = null;
let sourceFileName = 'spritesheet.png';
let zoom = 3;
let lastFrames = [];

function intValue(input, fallback = 0) {
  const value = parseInt(input.value, 10);
  return Number.isFinite(value) ? value : fallback;
}

function safePrefix() {
  return (els.inputs.namingPrefix.value.trim() || 'frame').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getSettings() {
  const fw = Math.max(1, intValue(els.inputs.frameWidth, 16));
  const fh = Math.max(1, intValue(els.inputs.frameHeight, 16));
  const il = Math.max(0, intValue(els.inputs.innerLeft, 0));
  const ir = Math.max(0, intValue(els.inputs.innerRight, 0));
  const it = Math.max(0, intValue(els.inputs.innerTop, 0));
  const ib = Math.max(0, intValue(els.inputs.innerBottom, 0));
  return {
    frameWidth: fw,
    frameHeight: fh,
    marginX: Math.max(0, intValue(els.inputs.marginX, 0)),
    marginY: Math.max(0, intValue(els.inputs.marginY, 0)),
    spacingX: Math.max(0, intValue(els.inputs.spacingX, 0)),
    spacingY: Math.max(0, intValue(els.inputs.spacingY, 0)),
    innerLeft: il,
    innerRight: ir,
    innerTop: it,
    innerBottom: ib,
    cropWidth: Math.max(0, fw - il - ir),
    cropHeight: Math.max(0, fh - it - ib),
    startIndex: Math.max(0, intValue(els.inputs.startIndex, 0)),
    maxFrames: Math.max(0, intValue(els.inputs.maxFrames, 0)),
    alphaThreshold: Math.max(0, Math.min(255, intValue(els.inputs.alphaThreshold, 1))),
    skipEmptyByAlpha: els.inputs.skipEmptyByAlpha.checked,
    prefix: safePrefix(),
  };
}

function applyZoom() {
  els.canvas.style.width = `${els.canvas.width * zoom}px`;
  els.canvas.style.height = `${els.canvas.height * zoom}px`;
  els.zoomLabel.textContent = `${zoom}×`;
}

function drawChecker(context, width, height) {
  const size = 8;
  for (let y = 0; y < height; y += size) {
    for (let x = 0; x < width; x += size) {
      context.fillStyle = ((x / size + y / size) % 2 === 0) ? '#323844' : '#232832';
      context.fillRect(x, y, size, size);
    }
  }
}

function redrawSheet() {
  if (!sourceImage) return;
  const s = getSettings();
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
  drawChecker(ctx, els.canvas.width, els.canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceImage, 0, 0);

  els.coordLabel.textContent = `${s.marginX}, ${s.marginY}`;
  els.cropSizeLabel.textContent = `${s.cropWidth} × ${s.cropHeight}`;

  let cells = 0;
  ctx.save();
  for (let y = s.marginY; y + s.frameHeight <= els.canvas.height; y += s.frameHeight + s.spacingY) {
    for (let x = s.marginX; x + s.frameWidth <= els.canvas.width; x += s.frameWidth + s.spacingX) {
      cells++;
      ctx.strokeStyle = 'rgba(55, 220, 105, 0.95)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x + 0.5, y + 0.5, s.frameWidth - 1, s.frameHeight - 1);

      if (s.cropWidth > 0 && s.cropHeight > 0) {
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255, 210, 72, 0.95)';
        ctx.fillStyle = 'rgba(255, 210, 72, 0.10)';
        ctx.fillRect(x + s.innerLeft + 0.5, y + s.innerTop + 0.5, s.cropWidth - 1, s.cropHeight - 1);
        ctx.strokeRect(x + s.innerLeft + 0.5, y + s.innerTop + 0.5, s.cropWidth - 1, s.cropHeight - 1);
      }
    }
  }

  ctx.setLineDash([]);
  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(s.marginX - 6, s.marginY);
  ctx.lineTo(s.marginX + 6, s.marginY);
  ctx.moveTo(s.marginX, s.marginY - 6);
  ctx.lineTo(s.marginX, s.marginY + 6);
  ctx.stroke();
  ctx.restore();

  els.cellCountLabel.textContent = cells;
}

function isTransparentCrop(cropCanvas, alphaThreshold) {
  const data = cropCanvas.getContext('2d', { willReadFrequently: true })
    .getImageData(0, 0, cropCanvas.width, cropCanvas.height).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > alphaThreshold) return false;
  }
  return true;
}

function makeFrameCanvas(x, y, width, height) {
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = width;
  frameCanvas.height = height;
  const frameCtx = frameCanvas.getContext('2d', { willReadFrequently: true });
  frameCtx.imageSmoothingEnabled = false;
  frameCtx.drawImage(sourceCanvas, x, y, width, height, 0, 0, width, height);
  return frameCanvas;
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not create PNG blob.')), 'image/png');
  });
}

function buildFrames() {
  if (!sourceImage) return [];
  const s = getSettings();
  if (s.cropWidth <= 0 || s.cropHeight <= 0) {
    throw new Error('Inner margins are too large. Export size is zero or negative.');
  }

  const frames = [];
  let outputIndex = s.startIndex;
  let sourceIndex = 0;

  outer:
  for (let y = s.marginY; y + s.frameHeight <= sourceCanvas.height; y += s.frameHeight + s.spacingY) {
    for (let x = s.marginX; x + s.frameWidth <= sourceCanvas.width; x += s.frameWidth + s.spacingX) {
      if (s.maxFrames > 0 && frames.length >= s.maxFrames) break outer;

      const cropX = x + s.innerLeft;
      const cropY = y + s.innerTop;
      const frameCanvas = makeFrameCanvas(cropX, cropY, s.cropWidth, s.cropHeight);

      if (s.skipEmptyByAlpha && isTransparentCrop(frameCanvas, s.alphaThreshold)) {
        sourceIndex++;
        continue;
      }

      const name = `${s.prefix}_${String(outputIndex).padStart(3, '0')}.png`;
      frames.push({ name, canvas: frameCanvas, sourceIndex, x, y, cropX, cropY });
      sourceIndex++;
      outputIndex++;
    }
  }
  return frames;
}

function renderFrames() {
  try {
    redrawSheet();
    lastFrames = buildFrames();
    els.frames.innerHTML = '';
    const fragment = document.createDocumentFragment();
    for (const frame of lastFrames) {
      const card = document.createElement('div');
      card.className = 'frame-card';
      const img = document.createElement('img');
      img.src = frame.canvas.toDataURL('image/png');
      const label = document.createElement('small');
      label.textContent = frame.name;
      card.append(img, label);
      fragment.appendChild(card);
    }
    els.frames.appendChild(fragment);
    els.frameCountLabel.textContent = lastFrames.length;
    els.status.textContent = lastFrames.length ? `${lastFrames.length} frames ready.` : 'No frames generated. Check margins or frame size.';
  } catch (error) {
    els.status.textContent = error.message;
  }
}

async function downloadZip() {
  if (!sourceImage) return;
  try {
    els.status.textContent = 'Building ZIP...';
    const frames = buildFrames();
    if (!frames.length) throw new Error('No frames to export.');
    const zip = new JSZip();
    for (const frame of frames) {
      zip.file(frame.name, await canvasToBlob(frame.canvas));
    }
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 } });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gdevelop-sprites.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    els.status.textContent = `Exported ${frames.length} frames.`;
  } catch (error) {
    els.status.textContent = error.message;
  }
}

function loadFile(file) {
  if (!file) return;
  sourceFileName = file.name;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    sourceImage = img;
    els.canvas.width = img.naturalWidth;
    els.canvas.height = img.naturalHeight;
    sourceCanvas.width = img.naturalWidth;
    sourceCanvas.height = img.naturalHeight;
    sourceCtx.clearRect(0, 0, sourceCanvas.width, sourceCanvas.height);
    sourceCtx.imageSmoothingEnabled = false;
    sourceCtx.drawImage(img, 0, 0);
    els.fileInfo.textContent = `${sourceFileName} · ${img.naturalWidth} × ${img.naturalHeight} px`;
    els.emptyState.classList.add('hidden');
    els.app.classList.remove('hidden');
    els.topUpload.classList.remove('hidden');
    applyZoom();
    renderFrames();
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    els.status.textContent = 'Could not load image.';
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

els.fileInput.addEventListener('change', event => loadFile(event.target.files[0]));
els.fileInputHero.addEventListener('change', event => loadFile(event.target.files[0]));
Object.values(els.inputs).forEach(input => input.addEventListener('input', renderFrames));
els.inputs.skipEmptyByAlpha.addEventListener('change', renderFrames);
els.previewButton.addEventListener('click', renderFrames);
els.downloadButton.addEventListener('click', downloadZip);
els.zoomIn.addEventListener('click', () => { zoom = Math.min(8, zoom + 1); applyZoom(); });
els.zoomOut.addEventListener('click', () => { zoom = Math.max(1, zoom - 1); applyZoom(); });
els.resetMargin.addEventListener('click', () => { els.inputs.marginX.value = 0; els.inputs.marginY.value = 0; renderFrames(); });
els.canvas.addEventListener('click', event => {
  const rect = els.canvas.getBoundingClientRect();
  els.inputs.marginX.value = Math.max(0, Math.floor((event.clientX - rect.left) * els.canvas.width / rect.width));
  els.inputs.marginY.value = Math.max(0, Math.floor((event.clientY - rect.top) * els.canvas.height / rect.height));
  renderFrames();
});
applyZoom();

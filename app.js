const canvas = document.getElementById('pixel-canvas');
const ctx = canvas.getContext('2d');
const previewCanvas = document.getElementById('preview-canvas');
const coordsDisplay = document.getElementById('coords');
const saveStatus = document.getElementById('save-status');
const colorPicker = document.getElementById('color-picker');
const swatchesContainer = document.getElementById('swatches');
const gridSizeSelect = document.getElementById('grid-size-select');
const mirrorBtn = document.getElementById('mirror-btn');
const onionBtn = document.getElementById('onion-btn');
const undoBtn = document.getElementById('undo-btn');
const redoBtn = document.getElementById('redo-btn');
const clearBtn = document.getElementById('clear-btn');
const exportPngBtn = document.getElementById('export-png-btn');
const exportSheetBtn = document.getElementById('export-sheet-btn');
const toolButtons = document.querySelectorAll('.tool-btn');

const framesStrip = document.getElementById('frames-strip');
const addFrameBtn = document.getElementById('add-frame-btn');
const dupFrameBtn = document.getElementById('dup-frame-btn');
const delFrameBtn = document.getElementById('del-frame-btn');
const fpsSlider = document.getElementById('fps-slider');
const fpsValue = document.getElementById('fps-value');
const playBtn = document.getElementById('play-btn');

const MAX_HISTORY = 30;
const STORAGE_KEY = 'my_pixelcraft_v1';
const PRESET_COLORS = [
  '#000000', '#ffffff', '#ef4444', '#f97316',
  '#eab308', '#22c55e', '#06b6d4', '#6366f1', '#ec4899'
];

let gridSize = 16;
let cellSize = canvas.width / gridSize;

let isDrawing = false;
let currentColor = '#6366f1';
let currentTool = 'pen';
let mirrorMode = false;
let onionSkin = false;

let frames = [];
let currentFrameIndex = 0;
let fps = 5;
let isPlaying = true;
let previewIndex = 0;
let animationTimer = null;

let undoStack = [];
let redoStack = [];

// 1. Dynamic Grid Helpers
function setGridSize(newSize) {
  gridSize = newSize;
  cellSize = canvas.width / gridSize;
  gridSizeSelect.value = String(gridSize);
}

function createEmptyGrid(size) {
  const matrix = [];
  for (let y = 0; y < size; y++) {
    matrix.push(new Array(size).fill(null));
  }
  return matrix;
}

function getCurrentGrid() {
  return frames[currentFrameIndex];
}

// 2. LocalStorage Persistence
function saveToStorage() {
  try {
    const data = {
      gridSize,
      frames,
      currentFrameIndex,
      fps,
      currentColor
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    saveStatus.textContent = 'Saved locally ✓';
    saveStatus.style.color = '#34d399';
  } catch (err) {
    saveStatus.textContent = 'Save failed';
    saveStatus.style.color = '#f87171';
  }
}

function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;

    const data = JSON.parse(raw);
    const savedSize = [16, 24, 32].includes(data.gridSize) ? data.gridSize : 16;
    if (!Array.isArray(data.frames) || data.frames.length === 0) return false;

    const validFrames = data.frames.every(
      (f) =>
        Array.isArray(f) &&
        f.length === savedSize &&
        f.every((row) => Array.isArray(row) && row.length === savedSize)
    );
    if (!validFrames) return false;

    setGridSize(savedSize);
    frames = data.frames;
    currentFrameIndex = Math.max(0, Math.min(frames.length - 1, Number(data.currentFrameIndex) || 0));
    if (typeof data.fps === 'number' && data.fps >= 1 && data.fps <= 15) fps = data.fps;
    if (typeof data.currentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.currentColor)) {
      currentColor = data.currentColor.toLowerCase();
    }
    return true;
  } catch (err) {
    return false;
  }
}

// 3. Undo / Redo History
function cloneGrid(matrix) {
  return matrix.map((row) => [...row]);
}

function cloneAllFrames(frameList) {
  return frameList.map(cloneGrid);
}

function updateHistoryButtons() {
  undoBtn.disabled = undoStack.length === 0;
  redoBtn.disabled = redoStack.length === 0;
}

function saveHistory() {
  undoStack.push({
    gridSize,
    frames: cloneAllFrames(frames),
    currentFrameIndex
  });
  if (undoStack.length > MAX_HISTORY) undoStack.shift();
  redoStack = [];
  updateHistoryButtons();
}

function applySnapshot(snapshot) {
  setGridSize(snapshot.gridSize);
  frames = snapshot.frames;
  currentFrameIndex = Math.min(snapshot.currentFrameIndex, frames.length - 1);
  updateHistoryButtons();
  render();
  renderFramesStrip();
  renderPreviewFrame(currentFrameIndex);
  saveToStorage();
}

function undo() {
  if (undoStack.length === 0) return;
  redoStack.push({
    gridSize,
    frames: cloneAllFrames(frames),
    currentFrameIndex
  });
  applySnapshot(undoStack.pop());
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push({
    gridSize,
    frames: cloneAllFrames(frames),
    currentFrameIndex
  });
  applySnapshot(redoStack.pop());
}

// 4. Shared Crisp Renderer (supports optional clearFirst for Onion Skinning)
function drawGridToCanvas(targetGrid, targetCanvas, clearFirst = true) {
  const targetCtx = targetCanvas.getContext('2d');
  const size = targetGrid.length;
  const cellW = targetCanvas.width / size;
  const cellH = targetCanvas.height / size;

  if (clearFirst) {
    targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  }
  targetCtx.imageSmoothingEnabled = false;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const color = targetGrid[y][x];
      if (color) {
        targetCtx.fillStyle = color;
        targetCtx.fillRect(
          Math.floor(x * cellW),
          Math.floor(y * cellH),
          Math.ceil(cellW),
          Math.ceil(cellH)
        );
      }
    }
  }
}

function drawGridLines() {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();

  for (let i = 0; i <= gridSize; i++) {
    const pos = Math.floor(i * cellSize) + 0.5;
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, canvas.height);
    ctx.moveTo(0, pos);
    ctx.lineTo(canvas.width, pos);
  }
  ctx.stroke();

  // Draw glowing center symmetry line when Mirror Mode is ON
  if (mirrorMode) {
    const centerX = canvas.width / 2;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX, 0);
    ctx.lineTo(centerX, canvas.height);
    ctx.stroke();
  }
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Onion Skinning: draw previous frame faintly underneath
  if (onionSkin && currentFrameIndex > 0) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    drawGridToCanvas(frames[currentFrameIndex - 1], canvas, false);
    ctx.restore();
  }

  drawGridToCanvas(getCurrentGrid(), canvas, false);
  drawGridLines();
}

// 5. Coordinate Math
function getGridPos(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  const canvasX = (e.clientX - rect.left) * scaleX;
  const canvasY = (e.clientY - rect.top) * scaleY;

  const x = Math.floor(canvasX / cellSize);
  const y = Math.floor(canvasY / cellSize);

  return {
    x: Math.max(0, Math.min(gridSize - 1, x)),
    y: Math.max(0, Math.min(gridSize - 1, y))
  };
}

// 6. Tools, Modes & Colors
function setTool(toolName) {
  currentTool = toolName;
  toolButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tool === toolName);
  });
}

function toggleMirror() {
  mirrorMode = !mirrorMode;
  mirrorBtn.classList.toggle('active', mirrorMode);
  render();
}

function toggleOnion() {
  onionSkin = !onionSkin;
  onionBtn.classList.toggle('active', onionSkin);
  render();
}

function setColor(hex) {
  currentColor = hex.toLowerCase();
  colorPicker.value = currentColor;

  document.querySelectorAll('.swatch').forEach((swatch) => {
    swatch.classList.toggle('active', swatch.dataset.color === currentColor);
  });
}

function renderSwatches() {
  swatchesContainer.innerHTML = '';
  PRESET_COLORS.forEach((color) => {
    const btn = document.createElement('button');
    btn.className = 'swatch';
    btn.style.backgroundColor = color;
    btn.dataset.color = color;
    btn.title = color;
    btn.addEventListener('click', () => {
      setColor(color);
      if (currentTool === 'eraser') setTool('pen');
      saveToStorage();
    });
    swatchesContainer.appendChild(btn);
  });
}

// 7. BFS Flood-Fill Algorithm
function floodFill(startX, startY, replacementColor) {
  const grid = getCurrentGrid();
  const targetColor = grid[startY][startX];
  if (targetColor === replacementColor) return;

  grid[startY][startX] = replacementColor;
  const queue = [[startX, startY]];
  const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (queue.length > 0) {
    const [cx, cy] = queue.shift();

    for (const [dx, dy] of directions) {
      const nx = cx + dx;
      const ny = cy + dy;

      if (nx >= 0 && nx < gridSize && ny >= 0 && ny < gridSize) {
        if (grid[ny][nx] === targetColor) {
          grid[ny][nx] = replacementColor;
          queue.push([nx, ny]);
        }
      }
    }
  }
}

function refreshAfterEdit() {
  render();
  updateCurrentThumbnail();
  if (!isPlaying) renderPreviewFrame(currentFrameIndex);
}

function applyTool(x, y) {
  const grid = getCurrentGrid();
  const mirrorX = gridSize - 1 - x;

  if (currentTool === 'pen') {
    let changed = false;
    if (grid[y][x] !== currentColor) {
      grid[y][x] = currentColor;
      changed = true;
    }
    if (mirrorMode && grid[y][mirrorX] !== currentColor) {
      grid[y][mirrorX] = currentColor;
      changed = true;
    }
    if (changed) refreshAfterEdit();
  } else if (currentTool === 'eraser') {
    let changed = false;
    if (grid[y][x] !== null) {
      grid[y][x] = null;
      changed = true;
    }
    if (mirrorMode && grid[y][mirrorX] !== null) {
      grid[y][mirrorX] = null;
      changed = true;
    }
    if (changed) refreshAfterEdit();
  } else if (currentTool === 'bucket') {
    floodFill(x, y, currentColor);
    if (mirrorMode && mirrorX !== x) {
      floodFill(mirrorX, y, currentColor);
    }
    refreshAfterEdit();
  } else if (currentTool === 'eyedropper') {
    const picked = grid[y][x];
    if (picked) {
      setColor(picked);
      setTool('pen');
      saveToStorage();
    }
  }
}

// 8. Timeline & Animation Loop
function renderFramesStrip() {
  framesStrip.innerHTML = '';

  frames.forEach((frameGrid, index) => {
    const thumb = document.createElement('div');
    thumb.className = `frame-thumb ${index === currentFrameIndex ? 'active' : ''}`;
    thumb.title = `Frame ${index + 1}`;

    const label = document.createElement('span');
    label.className = 'frame-num';
    label.textContent = index + 1;
    thumb.appendChild(label);

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = gridSize;
    thumbCanvas.height = gridSize;
    drawGridToCanvas(frameGrid, thumbCanvas);
    thumb.appendChild(thumbCanvas);

    thumb.addEventListener('click', () => {
      currentFrameIndex = index;
      render();
      renderFramesStrip();
      if (!isPlaying) renderPreviewFrame(index);
      saveToStorage();
    });

    framesStrip.appendChild(thumb);
  });
}

function updateCurrentThumbnail() {
  const activeThumb = framesStrip.children[currentFrameIndex];
  if (!activeThumb) return;
  const thumbCanvas = activeThumb.querySelector('canvas');
  if (thumbCanvas) drawGridToCanvas(getCurrentGrid(), thumbCanvas);
}

function renderPreviewFrame(index) {
  const safeIndex = index % frames.length;
  drawGridToCanvas(frames[safeIndex], previewCanvas);
}

function startAnimationLoop() {
  if (animationTimer) clearInterval(animationTimer);

  animationTimer = setInterval(() => {
    if (!isPlaying || frames.length === 0) return;
    previewIndex = (previewIndex + 1) % frames.length;
    renderPreviewFrame(previewIndex);
  }, 1000 / fps);
}

// 9. Off-Screen PNG & Sprite Sheet Exporters
function downloadCanvas(targetCanvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = targetCanvas.toDataURL('image/png');
  link.click();
}

exportPngBtn.addEventListener('click', () => {
  const exportCanvas = document.createElement('canvas');
  exportCanvas.width = 512;
  exportCanvas.height = 512;
  drawGridToCanvas(getCurrentGrid(), exportCanvas);
  downloadCanvas(exportCanvas, `pixelcraft_${gridSize}x${gridSize}_frame_${currentFrameIndex + 1}.png`);
});

exportSheetBtn.addEventListener('click', () => {
  const frameSize = 256;
  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = frames.length * frameSize;
  sheetCanvas.height = frameSize;

  const sheetCtx = sheetCanvas.getContext('2d');
  sheetCtx.imageSmoothingEnabled = false;
  const cellPx = frameSize / gridSize;

  frames.forEach((frameGrid, frameIdx) => {
    const offsetX = frameIdx * frameSize;
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        const color = frameGrid[y][x];
        if (color) {
          sheetCtx.fillStyle = color;
          sheetCtx.fillRect(
            Math.floor(offsetX + x * cellPx),
            Math.floor(y * cellPx),
            Math.ceil(cellPx),
            Math.ceil(cellPx)
          );
        }
      }
    }
  });

  downloadCanvas(sheetCanvas, `pixelcraft_${gridSize}x${gridSize}_sheet_${frames.length}frames.png`);
});

// 10. Event Listeners
canvas.addEventListener('pointerdown', (e) => {
  if (currentTool !== 'eyedropper') saveHistory();
  isDrawing = true;
  const { x, y } = getGridPos(e);
  applyTool(x, y);
});

canvas.addEventListener('pointermove', (e) => {
  const { x, y } = getGridPos(e);
  coordsDisplay.textContent = `X: ${x} | Y: ${y}`;
  if (isDrawing && currentTool !== 'bucket') applyTool(x, y);
});

window.addEventListener('pointerup', () => {
  if (isDrawing) {
    isDrawing = false;
    saveToStorage();
  }
});

toolButtons.forEach((btn) => {
  btn.addEventListener('click', () => setTool(btn.dataset.tool));
});

mirrorBtn.addEventListener('click', toggleMirror);
onionBtn.addEventListener('click', toggleOnion);

gridSizeSelect.addEventListener('change', (e) => {
  const newSize = parseInt(e.target.value, 10);
  if (confirm(`Switch to ${newSize}×${newSize} grid? This starts a fresh canvas.`)) {
    saveHistory();
    setGridSize(newSize);
    frames = [createEmptyGrid(newSize)];
    currentFrameIndex = 0;
    render();
    renderFramesStrip();
    renderPreviewFrame(0);
    saveToStorage();
  } else {
    gridSizeSelect.value = String(gridSize);
  }
});

colorPicker.addEventListener('input', (e) => {
  setColor(e.target.value);
  if (currentTool === 'eraser') setTool('pen');
  saveToStorage();
});

undoBtn.addEventListener('click', undo);
redoBtn.addEventListener('click', redo);

clearBtn.addEventListener('click', () => {
  saveHistory();
  frames[currentFrameIndex] = createEmptyGrid(gridSize);
  refreshAfterEdit();
  saveToStorage();
});

addFrameBtn.addEventListener('click', () => {
  saveHistory();
  frames.push(createEmptyGrid(gridSize));
  currentFrameIndex = frames.length - 1;
  render();
  renderFramesStrip();
  saveToStorage();
});

dupFrameBtn.addEventListener('click', () => {
  saveHistory();
  frames.splice(currentFrameIndex + 1, 0, cloneGrid(getCurrentGrid()));
  currentFrameIndex++;
  render();
  renderFramesStrip();
  saveToStorage();
});

delFrameBtn.addEventListener('click', () => {
  if (frames.length <= 1) {
    alert('You need at least 1 frame.');
    return;
  }
  saveHistory();
  frames.splice(currentFrameIndex, 1);
  if (currentFrameIndex >= frames.length) currentFrameIndex = frames.length - 1;
  render();
  renderFramesStrip();
  renderPreviewFrame(currentFrameIndex);
  saveToStorage();
});

fpsSlider.addEventListener('input', (e) => {
  fps = parseInt(e.target.value, 10);
  fpsValue.textContent = fps;
  startAnimationLoop();
  saveToStorage();
});

playBtn.addEventListener('click', () => {
  isPlaying = !isPlaying;
  playBtn.textContent = isPlaying ? '⏸️ Pause' : '▶️ Play';
});

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (key === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if (key === 'y') {
      e.preventDefault();
      redo();
    }
    return;
  }
  if (key === 'b') setTool('pen');
  if (key === 'e') setTool('eraser');
  if (key === 'g') setTool('bucket');
  if (key === 'i') setTool('eyedropper');
  if (key === 'm') toggleMirror();
  if (key === 'o') toggleOnion();
});

// 11. Bootstrap App
if (!loadFromStorage()) {
  setGridSize(16);
  frames = [createEmptyGrid(gridSize)];
}

fpsSlider.value = String(fps);
fpsValue.textContent = String(fps);
renderSwatches();
setColor(currentColor);
updateHistoryButtons();
render();
renderFramesStrip();
renderPreviewFrame(currentFrameIndex);
startAnimationLoop();
saveToStorage();
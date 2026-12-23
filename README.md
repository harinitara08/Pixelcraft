# PixelCraft 👾 — Retro Pixel Art & Sprite Animation Studio

A zero-dependency, browser-based pixel art editor and frame-by-frame animation studio built from scratch using **HTML5 Canvas, CSS3, and Vanilla JavaScript**.

🔗 **Live Demo:** https://harinitara08.github.io/Pixelcraft/

---

## ✨ Features

- **Drawing Tools:** Pen, Eraser, Paint Bucket (Flood-Fill), and Eyedropper Color Picker
- **Creator Modes:**
  - **Mirror Symmetry (`M`):** Draws symmetrically across a live vertical center axis
  - **Onion Skinning (`O`):** Displays the previous frame at 25% opacity underneath for smooth animation alignment
- **Multi-Resolution Grids:** Switch between `16×16`, `24×24`, and `32×32`
- **Undo / Redo History:** Multi-step state history across pixel edits and frame changes
- **Frame-by-Frame Animation:** Add, duplicate, and delete frames with a live preview (`1–15 FPS`)
- **Auto-Save:** Automatic browser persistence via `localStorage` with schema validation
- **Game-Ready Exports:**
  - Crisp `512×512` PNG export (`imageSmoothingEnabled = false`)
  - Horizontal **Sprite Sheet** export combining all animation frames

---

## 🧠 Engineering & DSA Concepts Used

- **2D / 3D Matrix Data Model:** Single source of truth stored as `frames[frameIndex][y][x]`
- **Breadth-First Search (BFS) Flood-Fill:** Iterative queue-based fill ($O(N^2)$ time & space) avoiding recursive call-stack overflow
- **Immutable Command History:** Dual LIFO stacks (`undoStack` / `redoStack`) with deep-copied grid snapshots
- **Coordinate Transformation:** Screen-to-grid mapping via `getBoundingClientRect()` and sub-pixel rounding
- **Off-Screen Canvas Rendering:** Shared crisp renderer for main editor, thumbnails, live preview, and PNG/sprite-sheet exports

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `B` | Pen Tool |
| `E` | Eraser Tool |
| `G` | Paint Bucket (Flood-Fill) |
| `I` | Eyedropper (Pick Color) |
| `M` | Toggle Mirror Symmetry |
| `O` | Toggle Onion Skinning |
| `Ctrl + Z` | Undo |
| `Ctrl + Y` / `Ctrl + Shift + Z` | Redo |

---

## 🚀 Run Locally

1. Clone the repository:
   ```bash
   git clone https://github.com/harinitara08/Pixelcraft.git
   ```
2. Open `index.html` in any modern web browser.

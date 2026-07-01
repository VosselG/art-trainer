# Software Design Document: Art Trainer

> **Version:** 1.0  
> **Author:** Taif Al-Badri  
> **Date:** June 30, 2026  
> **Status:** Draft  

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [System Architecture & Tech Stack](#2-system-architecture--tech-stack)
3. [User Interface (UI) & User Experience (UX) Design](#3-user-interface-ui--user-experience-ux-design)
4. [Core Application Modules](#4-core-application-modules)
5. [Algorithmic Validation Engine](#5-algorithmic-validation-engine-the-core-logic)
6. [Data Models & State Management](#6-data-models--state-management)
7. [Progression & Resolution Scaling](#7-progression--resolution-scaling)
8. [Performance & Optimization](#8-performance--optimization)
9. [Error Handling & Edge Cases](#9-error-handling--edge-cases)
10. [Future Considerations / Extensibility](#10-future-considerations--extensibility)
11. [Challenge Catalog](#11-challenge-catalog)

---

## 1. Introduction

### 1.1 Purpose

Art Trainer is a browser-based drawing education application designed to teach the **absolute fundamentals** of drawing using a mouse. Rather than starting with freeform sketching, the app takes a radically systematic approach: it begins at the lowest possible pixel resolution (16×16) and presents the user with structured, verifiable challenges. The app **algorithmically validates** whether the user completed each challenge correctly, providing immediate, objective feedback.

The core philosophy is:

- **Drawing is a learnable motor skill.** Like learning to type, it can be broken into discrete, measurable sub-skills.
- **Start absurdly simple.** At 16×16, a "straight line" is 8 pixels. You can literally count them. This removes intimidation entirely.
- **Progressively increase complexity.** Each challenge has phases that double the resolution (16→32→64→128→256→512), forcing the user to re-learn the same skill at increasing fidelity.
- **Objective feedback over subjective judgment.** The app doesn't say "that looks nice." It says "your line deviated by 2 pixels from straight — try again" or "✅ Perfect. Move on."

### 1.2 Scope

**In Scope (v1.0):**

- Single-page vanilla HTML/CSS/JS application — no frameworks, no build tools, no dependencies
- A canvas-based pixel drawing surface with configurable resolution (16×16 through 512×512)
- A sidebar listing all available challenges, organized by category
- A minimum of **6 fully implemented challenges** across at least 3 categories (Lines, Shapes, Patterns)
- Per-challenge algorithmic validation that detects whether the user completed the task correctly
- Per-challenge settings panel to adjust difficulty (tolerance, number of repetitions, etc.)
- Phase/level system where each phase doubles the canvas resolution
- Visual feedback on success/failure with specific, helpful error messages
- Progress persistence via `localStorage`
- Grid overlay toggle to assist with pixel counting
- Undo/redo functionality
- Clear canvas functionality

**Out of Scope (v1.0):**

- Tablet/stylus pressure sensitivity
- Color mixing or multi-color drawing (v1 is monochrome black on white)
- Freeform drawing mode without challenges
- User accounts or cloud-based progress syncing
- Mobile/touch input support (mouse only for v1)
- Image import/export
- Multiplayer or leaderboard features
- AI-powered feedback (all validation is algorithmic/deterministic)

### 1.3 Target Audience

- **Primary:** Complete beginners who want to learn drawing fundamentals from scratch, specifically using a mouse
- **Secondary:** Digital artists who want to sharpen their precision and motor control
- **Tertiary:** Pixel art enthusiasts who want structured exercises at low resolutions

**Assumptions about the user:**

- They have a mouse (not a trackpad — though trackpads will technically work)
- They are using a modern desktop browser (Chrome, Firefox, Edge)
- They have no prior drawing experience and need the app to start from zero

### 1.4 Glossary / Terminology

| Term | Definition |
|------|-----------|
| **Challenge** | A specific drawing task with clear success criteria and algorithmic validation. Example: "Draw 20 horizontal lines, each exactly 50% the width of the canvas." |
| **Phase** (aka Level) | A resolution tier within a challenge. Each challenge has multiple phases, starting at 16×16 and doubling up to 512×512. Completing all phases completes the challenge. |
| **Logical Resolution** | The actual pixel dimensions of the drawing grid (e.g., 16×16, 32×32). This is the `width` and `height` of the `<canvas>` element's internal bitmap. |
| **Display Size** | The physical size of the canvas element on screen in CSS pixels. A 16×16 logical canvas might be displayed at 512×512 CSS pixels so each logical pixel appears as a 32×32 block. |
| **Pixel** | One cell in the logical grid. At 16×16, there are 256 pixels total. At 256×256, there are 65,536. |
| **Stroke** | A continuous path drawn by the user from mousedown to mouseup. Consists of an array of pixel coordinates. |
| **Validation** | The algorithmic process of analyzing the user's drawing to determine if it meets the challenge's success criteria. |
| **Tolerance** | A configurable margin of error. For example, a "straight line" challenge might allow a deviation of ±0 pixels (strict) or ±1 pixel (lenient). |
| **Grid Overlay** | A visual overlay that draws thin lines on the canvas to delineate individual logical pixels. Helps the user count and place pixels accurately. |
| **Settings Panel** | A per-challenge popup/drawer where the user can adjust difficulty parameters like tolerance, number of required repetitions, time limits, etc. |

---

## 2. System Architecture & Tech Stack

### 2.1 High-Level Architecture

The application follows a **modular, event-driven architecture** with clear separation of concerns. There is no backend; everything runs client-side in the browser.

```
┌─────────────────────────────────────────────────────────────┐
│                        Browser Window                       │
├──────────────┬──────────────────────────────────────────────┤
│              │                                              │
│  Challenge   │            Canvas Viewport                   │
│  Sidebar     │  ┌──────────────────────────────────┐       │
│              │  │                                    │       │
│  - Category  │  │    Drawing Surface                 │       │
│  - Challenge │  │    (HTML5 <canvas>)                │       │
│  - Progress  │  │                                    │       │
│              │  │    + Grid Overlay Layer             │       │
│              │  │    + Feedback Overlay Layer         │       │
│              │  │                                    │       │
│              │  └──────────────────────────────────┘       │
│              │                                              │
│              │  [Undo] [Redo] [Clear] [Submit] [Settings]  │
├──────────────┴──────────────────────────────────────────────┤
│  Global Controls: [Resolution Selector ▼]   [Grid Toggle]  │
└─────────────────────────────────────────────────────────────┘
```

**Module Dependency Graph:**

```
main.js (Entry Point / App Initialization)
  ├── state.js (Global State Management)
  ├── canvas.js (Canvas Rendering Engine)
  │     └── grid.js (Grid Overlay Rendering)
  ├── input.js (Mouse Interaction Handler)
  ├── challenges.js (Challenge Registry & Management)
  │     ├── challenge-data/ (Individual challenge definitions)
  │     └── validators/ (Per-challenge validation logic)
  ├── ui.js (DOM Manipulation & UI Components)
  │     ├── sidebar.js (Challenge list & progress display)
  │     ├── toolbar.js (Undo/redo/clear/submit buttons)
  │     └── settings-panel.js (Per-challenge settings modal)
  ├── progress.js (LocalStorage persistence layer)
  └── feedback.js (Visual & textual feedback rendering)
```

**Data Flow:**

1. User interacts with the canvas via mouse → `input.js` captures events
2. `input.js` translates mouse coordinates to logical pixel coordinates → sends to `canvas.js`
3. `canvas.js` updates the pixel grid and re-renders the canvas
4. User clicks "Submit" → `challenges.js` loads the active challenge's validator
5. Validator in `validators/` analyzes the pixel grid data → returns a `ValidationResult`
6. `feedback.js` renders the result (success animation, error highlights, etc.)
7. On success, `progress.js` saves completion to `localStorage` and `ui.js` updates the sidebar

### 2.2 Technology Stack

| Layer | Technology | Rationale |
|-------|-----------|-----------|
| **Structure** | HTML5 | Semantic markup, no templating engine needed |
| **Styling** | Vanilla CSS3 | CSS Custom Properties for theming, CSS Grid for layout, CSS transitions/animations for micro-interactions |
| **Logic** | Vanilla JavaScript (ES2020+) | ES Modules for code organization, no bundler needed (native `<script type="module">`) |
| **Drawing** | HTML5 Canvas API (2D Context) | `CanvasRenderingContext2D` for all pixel manipulation. We use `getImageData()` and `putImageData()` for pixel-level access |
| **Persistence** | `localStorage` | Simple key-value storage for user progress. JSON serialized. |
| **Typography** | Google Fonts (Inter) | Clean, modern sans-serif. Loaded via `<link>` in the HTML `<head>` |
| **Icons** | Inline SVG | No icon library dependency. Hand-crafted or minimal SVG icons for buttons |

**Key Browser APIs Used:**

- `CanvasRenderingContext2D` — Core drawing API
- `ImageData` — Direct pixel buffer manipulation for validation
- `requestAnimationFrame` — Smooth rendering loop
- `localStorage` — Progress persistence
- `MouseEvent` — Mouse tracking (clientX, clientY, buttons)
- `CSS Custom Properties` — Dynamic theming
- `CSS Grid` & `CSS Flexbox` — Layout
- `ES Modules` — Code organization (`import`/`export`)
- `structuredClone()` — Deep cloning state for undo/redo

### 2.3 Directory Structure

```
art-trainer/
├── index.html                  # Single HTML entry point
├── css/
│   ├── main.css                # Global styles, CSS variables, reset
│   ├── layout.css              # Grid layout for sidebar + canvas area
│   ├── sidebar.css             # Challenge list & category styles
│   ├── canvas.css              # Canvas viewport & overlay styles
│   ├── toolbar.css             # Toolbar button styles
│   ├── settings-panel.css      # Settings modal styles
│   ├── feedback.css            # Success/failure animation styles
│   └── animations.css          # Keyframe animations & transitions
├── js/
│   ├── main.js                 # App initialization & event wiring
│   ├── state.js                # Central state management
│   ├── canvas.js               # Canvas rendering engine
│   ├── grid.js                 # Grid overlay rendering
│   ├── input.js                # Mouse event handling & coordinate mapping
│   ├── challenges.js           # Challenge registry, loading, phase management
│   ├── ui.js                   # DOM manipulation utilities
│   ├── sidebar.js              # Sidebar rendering & interaction
│   ├── toolbar.js              # Toolbar button handlers
│   ├── settings-panel.js       # Settings modal logic
│   ├── progress.js             # LocalStorage persistence
│   ├── feedback.js             # Feedback rendering (overlays, toasts, animations)
│   ├── history.js              # Undo/redo stack management
│   ├── challenges/
│   │   ├── straight-lines.js       # Challenge: Straight Lines
│   │   ├── parallel-lines.js       # Challenge: Parallel Lines
│   │   ├── diagonal-lines.js       # Challenge: Diagonal Lines
│   │   ├── rectangles.js           # Challenge: Rectangles
│   │   ├── centered-cross.js       # Challenge: Centered Cross
│   │   └── checkerboard.js         # Challenge: Checkerboard Pattern
│   └── validators/
│       ├── line-validator.js        # Validates straight line properties
│       ├── shape-validator.js       # Validates closed shape properties
│       └── pattern-validator.js     # Validates repeating pattern properties
├── assets/
│   └── fonts/                  # Local font fallbacks (if needed)
└── docs/
    └── SoftwareDesignDocument.md   # This document
```

---

## 3. User Interface (UI) & User Experience (UX) Design

### 3.1 Layout & Grid System

The application uses a **two-panel layout** implemented with CSS Grid:

```
┌─────────────────────────────────────────────────────────────────┐
│  HEADER BAR                                                     │
│  [Art Trainer Logo/Title]                     [Resolution: ▼]   │
├────────────────┬────────────────────────────────────────────────┤
│                │  CHALLENGE HEADER                              │
│  SIDEBAR       │  Challenge Name — Phase 3/6 (64×64)           │
│  (300px fixed) │  "Draw 20 straight horizontal lines..."       │
│                ├────────────────────────────────────────────────┤
│  Categories:   │                                                │
│  ▼ Lines       │           ┌──────────────────┐                │
│    ✅ Straight  │           │                  │                │
│    🔓 Parallel  │           │   CANVAS AREA    │                │
│    🔒 Diagonal  │           │   (centered)     │                │
│  ▼ Shapes      │           │                  │                │
│    🔒 Rects     │           │   512×512 CSS px │                │
│    🔒 Cross     │           │                  │                │
│  ▼ Patterns    │           └──────────────────┘                │
│    🔒 Checker   │                                                │
│                │  TOOLBAR                                       │
│                │  [Undo] [Redo] [Clear] [Grid] [Submit] [⚙️]   │
│                ├────────────────────────────────────────────────┤
│  PROGRESS      │  FEEDBACK AREA                                │
│  Overall: 15%  │  "✅ 18/20 lines valid. 2 lines deviated..."  │
│                │                                                │
└────────────────┴────────────────────────────────────────────────┘
```

**CSS Grid Definition:**

```css
.app-layout {
  display: grid;
  grid-template-columns: 300px 1fr;
  grid-template-rows: 56px 1fr;
  grid-template-areas:
    "header  header"
    "sidebar main";
  height: 100vh;
  overflow: hidden;
}
```

**Key Layout Decisions:**

- **Sidebar is fixed-width (300px)** — It does not resize. It scrolls vertically if content overflows.
- **Canvas area is fluid** — The canvas element itself is always square and centered within the available space. Its CSS display size is calculated as `min(availableWidth, availableHeight)` to ensure it fills the viewport without distortion.
- **The canvas logical resolution is independent of its display size.** A 16×16 canvas is displayed at 512×512 CSS pixels, making each pixel a 32×32 block. A 512×512 canvas is displayed at 512×512 CSS pixels, making each pixel 1:1.
- **Resolution selector is in the header bar, top-right corner** — It is a dropdown (`<select>`) showing available resolutions: 16, 32, 64, 128, 256, 512.

### 3.2 Visual Aesthetics & Theme

**Color Palette:**

The design uses a dark theme with vibrant accent colors to create a premium, focused drawing environment.

| Token | Value | Usage |
|-------|-------|-------|
| `--bg-primary` | `hsl(225, 25%, 8%)` | Main background (near-black with blue tint) |
| `--bg-secondary` | `hsl(225, 20%, 12%)` | Sidebar background, card backgrounds |
| `--bg-tertiary` | `hsl(225, 18%, 16%)` | Hover states, input backgrounds |
| `--bg-canvas` | `hsl(0, 0%, 100%)` | Canvas background (pure white) |
| `--text-primary` | `hsl(220, 20%, 90%)` | Primary text color |
| `--text-secondary` | `hsl(220, 15%, 60%)` | Secondary/muted text |
| `--text-on-accent` | `hsl(0, 0%, 100%)` | Text on accent-colored backgrounds |
| `--accent-primary` | `hsl(265, 85%, 65%)` | Primary accent (vibrant purple) |
| `--accent-primary-hover` | `hsl(265, 85%, 55%)` | Hover state for primary accent |
| `--accent-success` | `hsl(145, 70%, 50%)` | Success states (green) |
| `--accent-error` | `hsl(0, 80%, 60%)` | Error/failure states (red) |
| `--accent-warning` | `hsl(40, 90%, 55%)` | Warning states (amber) |
| `--border-subtle` | `hsl(225, 15%, 20%)` | Subtle borders between sections |
| `--border-active` | `hsl(265, 85%, 65%)` | Active/focused element borders |
| `--glow-primary` | `hsla(265, 85%, 65%, 0.3)` | Glow effect on active elements |
| `--grid-line` | `hsla(0, 0%, 0%, 0.15)` | Grid overlay line color |

**Typography:**

| Element | Font | Weight | Size |
|---------|------|--------|------|
| App Title | Inter | 700 | 20px |
| Section Headers | Inter | 600 | 14px, uppercase, letter-spacing: 0.08em |
| Challenge Names | Inter | 500 | 15px |
| Body Text | Inter | 400 | 14px |
| Code/Pixel Counts | JetBrains Mono (monospace fallback) | 400 | 13px |
| Feedback Messages | Inter | 500 | 14px |
| Tooltips | Inter | 400 | 12px |

**Visual Effects & Micro-Animations:**

| Element | Effect | Implementation |
|---------|--------|----------------|
| Sidebar challenge items | Hover: slide-in highlight bar from left | `::before` pseudo-element with `transform: scaleX(0→1)`, `transition: 150ms ease-out` |
| Active challenge | Glowing left border | `border-left: 3px solid var(--accent-primary)` + `box-shadow: inset 4px 0 12px var(--glow-primary)` |
| Toolbar buttons | Hover: scale up slightly + glow | `transform: scale(1.05)`, `box-shadow` with accent color glow |
| Submit button | Pulse animation when drawing is complete | `@keyframes pulse` with subtle scale oscillation |
| Success feedback | Confetti burst + green overlay fade | Canvas overlay with particle system (JS) + CSS fade |
| Failure feedback | Shake animation + red flash | `@keyframes shake` on canvas container + red border flash |
| Phase completion | Progress bar fill animation | `transition: width 600ms cubic-bezier(0.4, 0, 0.2, 1)` |
| Settings panel | Slide-in from right | `transform: translateX(100% → 0)`, `transition: 300ms ease-out` |
| Resolution change | Canvas scale animation | `transform: scale()` with transition for smooth resize |
| Grid overlay toggle | Fade in/out | `opacity` transition, 200ms |

**Design Principles:**

- **Glassmorphism** on the settings panel: semi-transparent background with `backdrop-filter: blur(12px)`
- **Depth via shadows:** Multiple layered `box-shadow` values for cards and modals
- **Smooth transitions everywhere:** No abrupt state changes. Every UI state change has a transition (150–300ms)
- **Canvas area has maximum visual focus:** Dark surroundings draw the eye to the bright white canvas
- **Consistent 8px spacing grid:** All padding, margins, and gaps are multiples of 8px

### 3.3 Responsiveness & Scaling

**The app is designed for desktop use only (v1).** However, we still handle a range of desktop viewport sizes:

| Viewport Width | Behavior |
|---------------|----------|
| **≥ 1200px** | Full layout. Sidebar (300px) + canvas area. Canvas displays at up to 640×640 CSS pixels. |
| **960–1199px** | Sidebar shrinks to 260px. Canvas displays at up to 512×512 CSS pixels. |
| **768–959px** | Sidebar collapses to icon-only mode (60px wide). Challenge names shown on hover as tooltips. Canvas fills remaining space. |
| **< 768px** | Banner message: "Art Trainer is designed for desktop use. Please use a larger screen." |

**Canvas Display Size Calculation:**

```javascript
function calculateCanvasDisplaySize() {
  const container = document.querySelector('.canvas-container');
  const available = Math.min(container.clientWidth, container.clientHeight);
  const displaySize = Math.min(available - 48, 640); // 48px padding, max 640
  return Math.floor(displaySize / logicalResolution) * logicalResolution; // Snap to pixel grid
}
```

The display size is always a **multiple of the logical resolution** to ensure pixel-perfect rendering. A 16×16 canvas displayed at 512px means each logical pixel is exactly 32 CSS pixels. No sub-pixel blurring.

### 3.4 User Flows

**Flow 1: First-Time User Experience**

1. User opens `index.html` in their browser
2. App initializes with a welcome overlay explaining the concept (2–3 sentences + "Get Started" button)
3. First challenge ("Straight Lines") is auto-selected and highlighted in the sidebar
4. Canvas shows a 16×16 grid (Phase 1)
5. Challenge instructions are displayed above the canvas: "Draw 20 horizontal lines, each exactly 50% the width of the canvas (8 pixels wide)"
6. Grid overlay is ON by default for Phase 1
7. User draws on the canvas using mouse click-and-drag
8. User clicks "Submit" when done
9. Validation runs → feedback is displayed
10. On success → confetti animation → "Phase 1 Complete! Next: 32×32" → auto-advance to Phase 2
11. On failure → specific error feedback ("Line 3 is 7 pixels wide, expected 8") → user can retry

**Flow 2: Selecting a Challenge**

1. User clicks a challenge in the sidebar (only unlocked challenges are clickable)
2. Canvas clears
3. Challenge header updates with new name, description, and phase indicator
4. Resolution automatically adjusts to the user's current phase for that challenge
5. User begins drawing

**Flow 3: Adjusting Settings**

1. User clicks the ⚙️ (gear) icon next to a challenge name or in the toolbar
2. Settings panel slides in from the right, overlaying the canvas area
3. User adjusts sliders/inputs (e.g., tolerance: ±0px → ±2px, required lines: 20 → 10)
4. Changes take effect immediately (no "save" button needed — auto-save on change)
5. User clicks outside or hits Esc → panel slides away
6. Canvas retains current drawing; settings apply to the next "Submit"

**Flow 4: Changing Global Resolution**

1. User clicks the resolution dropdown in the top-right header
2. Dropdown shows: 16, 32, 64, 128, 256, 512
3. User selects a new resolution
4. **Warning modal:** "Changing resolution will clear your current drawing. Continue?"
5. On confirm: canvas clears, resizes to new logical resolution, display size recalculates
6. Current challenge's phase indicator updates to reflect the closest matching phase
7. On cancel: nothing changes

---

## 4. Core Application Modules

### 4.1 Canvas Rendering Engine (`canvas.js`)

The Canvas Rendering Engine is responsible for managing the HTML5 `<canvas>` element, rendering the pixel grid, and providing an API for reading and writing individual pixels.

**Responsibilities:**

- Initialize the `<canvas>` element with the correct logical resolution
- Maintain a 2D array (`pixelGrid`) representing the current state of every pixel (0 = white/empty, 1 = black/filled)
- Render the pixel grid to the canvas using `fillRect()` for each filled pixel
- Handle canvas resizing when the logical resolution changes
- Provide methods: `setPixel(x, y, value)`, `getPixel(x, y)`, `clearCanvas()`, `getPixelGrid()`
- Apply `image-rendering: pixelated` CSS to prevent anti-aliasing when scaling up

**Key Implementation Details:**

```javascript
class CanvasEngine {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.ctx = canvasElement.getContext('2d', { willReadFrequently: true });
    this.resolution = 16;       // Logical resolution (default)
    this.pixelGrid = [];        // 2D array: pixelGrid[y][x]
    this.displaySize = 512;     // CSS display size in pixels
  }

  /** Set logical resolution and reinitialize the grid */
  setResolution(res) {
    this.resolution = res;
    this.canvas.width = res;
    this.canvas.height = res;
    this.pixelGrid = Array.from({ length: res }, () => Array(res).fill(0));
    this.render();
  }

  /** Set a pixel on the grid (1 = filled, 0 = empty) */
  setPixel(x, y, value = 1) {
    if (x < 0 || x >= this.resolution || y < 0 || y >= this.resolution) return;
    this.pixelGrid[y][x] = value;
  }

  /** Render the entire grid to the canvas */
  render() {
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.fillRect(0, 0, this.resolution, this.resolution);
    this.ctx.fillStyle = '#000000';
    for (let y = 0; y < this.resolution; y++) {
      for (let x = 0; x < this.resolution; x++) {
        if (this.pixelGrid[y][x] === 1) {
          this.ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  /** Return a deep copy of the pixel grid for validation */
  getPixelGrid() {
    return this.pixelGrid.map(row => [...row]);
  }

  /** Clear all pixels */
  clearCanvas() {
    this.pixelGrid = Array.from(
      { length: this.resolution },
      () => Array(this.resolution).fill(0)
    );
    this.render();
  }
}
```

**CSS for pixel-perfect rendering:**

```css
canvas#drawing-canvas {
  image-rendering: pixelated;
  image-rendering: crisp-edges;        /* Firefox fallback */
  -ms-interpolation-mode: nearest-neighbor; /* IE/Edge legacy */
  cursor: crosshair;
}
```

### 4.2 Mouse Interaction Handler (`input.js`)

The Mouse Interaction Handler captures mouse events on the canvas and translates screen coordinates into logical pixel coordinates. It also records strokes as ordered arrays of pixel positions.

**Responsibilities:**

- Listen for `mousedown`, `mousemove`, `mouseup`, and `mouseleave` events on the canvas
- Convert `event.clientX / clientY` to logical grid coordinates using the canvas bounding rect and scaling factor
- Implement Bresenham's line algorithm to fill in gaps between fast mouse movements (so the user doesn't get "dotted" lines when moving quickly)
- Record each stroke (mousedown → mouseup) as an array of `{x, y}` coordinates
- Send pixel updates to `CanvasEngine.setPixel()` in real-time as the user draws

**Coordinate Mapping:**

```javascript
function screenToLogical(event, canvas, resolution) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = resolution / rect.width;
  const scaleY = resolution / rect.height;
  const x = Math.floor((event.clientX - rect.left) * scaleX);
  const y = Math.floor((event.clientY - rect.top) * scaleY);
  return {
    x: Math.max(0, Math.min(resolution - 1, x)),
    y: Math.max(0, Math.min(resolution - 1, y))
  };
}
```

**Bresenham's Line Algorithm (for interpolation between frames):**

When the mouse moves faster than the browser's event rate, there will be gaps between consecutive `mousemove` events. We use Bresenham's algorithm to fill in every pixel along the straight line between the previous and current mouse position:

```javascript
function bresenhamLine(x0, y0, x1, y1) {
  const points = [];
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1;
  let sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (true) {
    points.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) break;
    let e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx)  { err += dx; y0 += sy; }
  }
  return points;
}
```

**Stroke Recording:**

```javascript
class InputHandler {
  constructor(canvas, canvasEngine, state) {
    this.isDrawing = false;
    this.currentStroke = [];
    this.lastPixel = null;
    // ... event listener setup
  }

  onMouseDown(event) {
    this.isDrawing = true;
    const pixel = screenToLogical(event, this.canvas, this.canvasEngine.resolution);
    this.currentStroke = [pixel];
    this.lastPixel = pixel;
    this.canvasEngine.setPixel(pixel.x, pixel.y, 1);
    this.canvasEngine.render();
    // Push undo snapshot
  }

  onMouseMove(event) {
    if (!this.isDrawing) return;
    const pixel = screenToLogical(event, this.canvas, this.canvasEngine.resolution);
    const interpolated = bresenhamLine(
      this.lastPixel.x, this.lastPixel.y,
      pixel.x, pixel.y
    );
    for (const p of interpolated) {
      this.canvasEngine.setPixel(p.x, p.y, 1);
      this.currentStroke.push(p);
    }
    this.lastPixel = pixel;
    this.canvasEngine.render();
  }

  onMouseUp(event) {
    if (!this.isDrawing) return;
    this.isDrawing = false;
    this.state.strokes.push([...this.currentStroke]);
    this.currentStroke = [];
    this.lastPixel = null;
  }
}
```

### 4.3 Challenge Management System (`challenges.js`)

The Challenge Management System is the central registry for all challenges. It handles loading challenge definitions, managing the current active challenge, tracking phase progression, and dispatching validation.

**Responsibilities:**

- Maintain a registry of all challenge definitions (imported from `challenges/*.js`)
- Track the currently active challenge and its current phase
- Provide the active challenge's description, instructions, and validation function to the UI
- Handle phase progression (advance to next phase on success)
- Interface with `progress.js` to persist completion state

**Challenge Registry Structure:**

```javascript
// challenges.js
import { straightLinesChallenge } from './challenges/straight-lines.js';
import { parallelLinesChallenge } from './challenges/parallel-lines.js';
// ... etc

const challengeRegistry = {
  categories: [
    {
      id: 'lines',
      name: 'Lines',
      icon: '─',  // or an SVG
      challenges: [straightLinesChallenge, parallelLinesChallenge, diagonalLinesChallenge]
    },
    {
      id: 'shapes',
      name: 'Shapes',
      icon: '□',
      challenges: [rectanglesChallenge, centeredCrossChallenge]
    },
    {
      id: 'patterns',
      name: 'Patterns',
      icon: '▦',
      challenges: [checkerboardChallenge]
    }
  ]
};
```

**Phase Management:**

Each challenge has 6 phases, one per resolution tier:

| Phase | Resolution | Pixels Total | Half-Width |
|-------|-----------|-------------|------------|
| 1     | 16×16     | 256         | 8          |
| 2     | 32×32     | 1,024       | 16         |
| 3     | 64×64     | 4,096       | 32         |
| 4     | 128×128   | 16,384      | 64         |
| 5     | 256×256   | 65,536      | 128        |
| 6     | 512×512   | 262,144     | 256        |

When the user completes Phase N, the system:
1. Records completion in `progress.js`
2. Shows a "Phase Complete!" celebration
3. Automatically loads Phase N+1 (doubles resolution)
4. If N was 6, the entire challenge is marked complete

### 4.4 Settings & Configuration Manager (`settings-panel.js`)

Each challenge has configurable difficulty parameters. The settings panel provides a UI for adjusting these.

**Global Settings (Header Bar):**

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| Resolution Override | Dropdown | Auto (follows phase) | Force a specific resolution regardless of challenge phase |
| Grid Overlay | Toggle | ON | Show/hide pixel grid lines |
| Grid Opacity | Slider | 30% | How visible the grid lines are |

**Per-Challenge Settings (⚙️ button):**

Each challenge defines its own settings schema. Common settings include:

| Setting | Type | Range | Default | Description |
|---------|------|-------|---------|-------------|
| Tolerance | Slider | 0–5 px | 0 | Maximum pixel deviation allowed from the ideal shape |
| Required Count | Number Input | 1–50 | 20 | How many instances to draw (e.g., 20 lines) |
| Time Limit | Toggle + Input | Off / 10–300s | Off | Optional time limit to add pressure |
| Show Guide | Toggle | On/Off | Off | Show faint guide lines indicating where to draw |
| Strict Mode | Toggle | On/Off | On | If on, ALL instances must pass. If off, >80% must pass. |

**Settings Panel UI:**

The settings panel is a **slide-in drawer** that appears from the right edge of the screen, overlaying the canvas area. It has a semi-transparent dark background with `backdrop-filter: blur(12px)` for a glassmorphism effect.

```
┌──────────────────────────┐
│  ⚙️ Challenge Settings    │
│  ─────────────────────── │
│                          │
│  Tolerance               │
│  ○━━━━━━━━━━━○  2 px    │
│                          │
│  Required Lines          │
│  [  20  ] ▲▼             │
│                          │
│  Time Limit              │
│  [OFF] ○ On              │
│  [ 60 ] seconds          │
│                          │
│  Show Guides             │
│  ● On   ○ Off            │
│                          │
│  Strict Mode             │
│  ● On   ○ Off            │
│                          │
│  ─────────────────────── │
│  [Reset to Defaults]     │
└──────────────────────────┘
```

Settings are persisted per-challenge in `localStorage` and survive page reloads.

---

## 5. Algorithmic Validation Engine (The Core Logic)

### 5.1 Stroke Data Capture

When the user draws, we capture data at two levels:

**Level 1: Stroke History (Ordered Pixel Sequences)**

Each stroke is stored as an ordered array of `{x, y}` coordinates, representing the path the mouse took from `mousedown` to `mouseup`. This is useful for challenges that care about the *process* of drawing (e.g., "draw in one continuous stroke").

```javascript
// Example stroke data
stroke = [
  { x: 0, y: 4 },
  { x: 1, y: 4 },
  { x: 2, y: 4 },
  { x: 3, y: 4 },
  { x: 4, y: 4 },
  { x: 5, y: 4 },
  { x: 6, y: 4 },
  { x: 7, y: 4 }
]; // A horizontal line at y=4, 8 pixels long
```

**Level 2: Pixel Grid Snapshot (Final State)**

The complete pixel grid at the time of submission. This is a 2D array where `1` = filled and `0` = empty. This is used for challenges that only care about the *result*, not the process.

```javascript
// 16×16 pixel grid (simplified)
pixelGrid = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],  // row 0
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],  // row 1
  // ...
  [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0],  // row 4 (8px line)
  // ...
];
```

Both data sources are passed to the validator function so it can choose which to analyze.

### 5.2 Validation Criteria & Heuristics

Each challenge has a dedicated validator function. Here is the detailed logic for each of the 6 initial challenges:

---

#### Challenge 1: Straight Horizontal Lines (`line-validator.js`)

**Goal:** Draw N horizontal lines, each exactly `resolution / 2` pixels wide.

**Validation Algorithm:**

1. **Extract rows with filled pixels:** Scan each row of the pixel grid. A row with ≥1 filled pixel is a "candidate row."
2. **Identify contiguous line segments per row:** For each candidate row, find contiguous runs of filled pixels. Each run is a "line segment" defined by `{ y, startX, endX, length }`.
3. **Filter for valid lines:** A valid line segment has:
   - `length === resolution / 2` (within tolerance)
   - All pixels in the segment are contiguous (no gaps)
   - The row contains exactly one contiguous segment (no extra pixels)
4. **Count valid lines:** Check if the count ≥ required count (default: 20).
5. **Check for uniqueness:** Each valid line must be on a different row (no two lines on the same row).

**Tolerance Handling:**

- At tolerance 0: length must be **exactly** `resolution / 2`
- At tolerance T: length must be within `[resolution/2 - T, resolution/2 + T]`

**Error Reporting:**

The validator returns detailed, line-by-line feedback:

```javascript
{
  passed: false,
  summary: "17/20 lines are valid",
  details: [
    { row: 3, status: 'valid', length: 8, expected: 8 },
    { row: 5, status: 'invalid', reason: 'length', length: 7, expected: 8 },
    { row: 8, status: 'invalid', reason: 'gap', gapAt: 4 },
    // ...
  ],
  highlights: [  // Pixels to highlight red on the canvas
    { x: 0, y: 5, color: 'error' },  // line too short
    // ...
  ]
}
```

---

#### Challenge 2: Parallel Lines (`line-validator.js`)

**Goal:** Draw N horizontal lines that are evenly spaced (equal vertical distance between each pair of adjacent lines).

**Validation Algorithm:**

1. Detect all horizontal line segments (same as Challenge 1, Step 1–3).
2. Sort lines by their Y coordinate.
3. Calculate the spacing between adjacent lines: `spacing[i] = lines[i+1].y - lines[i].y`.
4. Check if all spacings are equal (within tolerance).
5. Check if all lines have the same length (within tolerance).

**Error Reporting:**

```javascript
{
  passed: false,
  summary: "Lines are not evenly spaced",
  details: [
    { pair: [0, 1], spacing: 4, expected: 3 },
    { pair: [1, 2], spacing: 3, expected: 3 },
    { pair: [2, 3], spacing: 2, expected: 3 },
  ]
}
```

---

#### Challenge 3: Diagonal Lines (`line-validator.js`)

**Goal:** Draw N diagonal lines at a 45° angle from top-left to bottom-right.

**Validation Algorithm:**

1. Extract all filled pixels from the grid.
2. Group pixels into connected components using flood-fill with 8-connectivity.
3. For each component (candidate line):
   a. Compute a bounding box.
   b. Check if the bounding box is roughly square (width ≈ height, within tolerance).
   c. For a perfect 45° diagonal, each pixel at position `(x, y)` should satisfy `x - startX === y - startY` (within tolerance).
   d. Use linear regression on the pixel coordinates: compute the slope. A perfect 45° line has a slope of exactly `1.0`.
4. Count components that pass the diagonal test.

**Tolerance Handling:**

- At tolerance 0: slope must be exactly 1.0 and every pixel must lie on the diagonal.
- At tolerance T: slope must be within `[1.0 - T*0.1, 1.0 + T*0.1]` and each pixel can deviate by ±T from the ideal diagonal.

---

#### Challenge 4: Rectangles (`shape-validator.js`)

**Goal:** Draw N closed rectangles of a specified size.

**Validation Algorithm:**

1. Extract all filled pixels.
2. Group into connected components (4-connectivity for rectangles).
3. For each component:
   a. Compute bounding box `{ minX, minY, maxX, maxY }`.
   b. A perfect rectangle outline consists of: top edge, bottom edge, left edge, right edge.
   c. Check that all pixels in the component lie on exactly one of these four edges.
   d. Check that no edge has gaps (all pixels along each edge are filled).
   e. Check that the interior is empty (no fill, just outline).
4. Validate dimensions match the required size (within tolerance).

---

#### Challenge 5: Centered Cross (`shape-validator.js`)

**Goal:** Draw a cross (plus sign) that is perfectly centered on the canvas.

**Validation Algorithm:**

1. Calculate the canvas center: `centerX = Math.floor(resolution / 2)`, `centerY = Math.floor(resolution / 2)`.
2. Extract all filled pixels.
3. Check that there is a horizontal line passing through `centerY` and a vertical line passing through `centerX`.
4. Both lines should be centered on the canvas (equal overshoot on each side).
5. Both lines should be the same length.
6. The intersection should be at `(centerX, centerY)`.
7. No stray pixels outside the cross shape.

---

#### Challenge 6: Checkerboard (`pattern-validator.js`)

**Goal:** Fill the canvas with a checkerboard pattern (alternating filled and empty pixels).

**Validation Algorithm:**

1. For every pixel `(x, y)`:
   - If `(x + y) % 2 === 0` → pixel should be filled (1)
   - If `(x + y) % 2 === 1` → pixel should be empty (0)
   - (Or the inverse — detect which pattern the user intended by checking the top-left pixel)
2. Count mismatches.
3. Pass if mismatches ≤ tolerance × total pixels (as a percentage).

---

### 5.3 Tolerance & Difficulty Scaling

Tolerance is the most important difficulty parameter. It affects every validator differently:

| Challenge | Tolerance 0 (Strict) | Tolerance 1 | Tolerance 2 | Tolerance 3+ |
|-----------|---------------------|-------------|-------------|---------------|
| Straight Lines | Exactly `res/2` px wide | ±1 px width | ±2 px width | ±3+ px width |
| Parallel Lines | Spacing must be identical | ±1 px spacing variance | ±2 px spacing variance | ±3+ px |
| Diagonal Lines | Perfect 45° (every pixel on diagonal) | ±1 px deviation per pixel | ±2 px deviation | ±3+ px |
| Rectangles | All edges perfectly aligned | ±1 px edge wobble | ±2 px | ±3+ px |
| Centered Cross | Pixel-perfect center | Center within ±1 px | ±2 px | ±3+ px |
| Checkerboard | 0 mismatches | ≤1% mismatches | ≤3% | ≤5%+ |

**Difficulty Presets:**

| Preset | Tolerance | Count | Time Limit | Guides |
|--------|-----------|-------|-----------|--------|
| Easy | 3 | 5 | Off | On |
| Normal | 1 | 15 | Off | Off |
| Hard | 0 | 20 | 120s | Off |
| Extreme | 0 | 30 | 60s | Off |

### 5.4 Feedback Mechanism

Feedback is delivered in three ways simultaneously:

**1. Visual Canvas Overlay**

After validation, incorrect elements are highlighted directly on the canvas:

- **Red-tinted pixels:** Pixels that shouldn't be there (false positives)
- **Green-outlined cells:** Pixels that are missing (false negatives)
- **Blue guide lines:** The "ideal" shape overlaid faintly so the user can see where they went wrong

This overlay is rendered on a second canvas layered on top of the drawing canvas, so the user's work is preserved.

**2. Textual Feedback Panel**

Below the canvas, a feedback area displays:

- **Summary line:** "✅ 18/20 lines valid" or "❌ Failed — 12/20 lines valid"
- **Detail list:** Scrollable list of per-element results with specific error reasons
- **Actionable tips:** "Line 5 is 7 pixels wide (expected 8). Try extending it by 1 pixel to the right."

**3. Animated Feedback**

- **Success:** The canvas border glows green, a burst of confetti particles animates above it, and a "Phase Complete!" banner slides in from the top
- **Failure:** The canvas container performs a subtle shake animation (150ms, 3 oscillations), and the border flashes red twice
- **Partial Success (>80% but not 100% in non-strict mode):** Canvas border glows amber, summary says "Almost! Try again."

---

## 6. Data Models & State Management

### 6.1 App State Schema (`state.js`)

The application uses a centralized state object that acts as the single source of truth. All modules read from and write to this object.

```javascript
const AppState = {
  // --- Global ---
  currentResolution: 16,          // Active logical resolution (16, 32, 64, 128, 256, 512)
  gridVisible: true,              // Whether the grid overlay is shown
  gridOpacity: 0.3,               // Grid overlay opacity (0–1)
  isFirstVisit: true,             // Show welcome overlay on first visit

  // --- Challenge ---
  activeChallengeId: 'straight-lines',  // ID of the currently selected challenge
  activePhase: 1,                       // Current phase (1–6) within the active challenge
  challengeSettings: {                  // Per-challenge settings, keyed by challenge ID
    'straight-lines': {
      tolerance: 0,
      requiredCount: 20,
      timeLimit: null,
      showGuides: false,
      strictMode: true
    },
    // ... other challenges
  },

  // --- Drawing ---
  pixelGrid: [],                 // 2D array [y][x] — the current canvas state
  strokes: [],                   // Array of stroke arrays (ordered pixel coordinates)
  undoStack: [],                 // Array of pixelGrid snapshots for undo
  redoStack: [],                 // Array of pixelGrid snapshots for redo
  isDrawing: false,              // Whether the mouse is currently pressed and drawing

  // --- Validation ---
  lastValidationResult: null,    // The most recent ValidationResult object
  feedbackVisible: false,        // Whether the feedback overlay is shown

  // --- Progress ---
  progress: {
    // Keyed by challenge ID, value is highest completed phase (0 = not started)
    'straight-lines': 0,
    'parallel-lines': 0,
    'diagonal-lines': 0,
    'rectangles': 0,
    'centered-cross': 0,
    'checkerboard': 0
  }
};
```

**State Update Pattern:**

We use a simple publish-subscribe pattern. Modules subscribe to state changes and re-render when relevant state changes:

```javascript
class StateManager {
  constructor(initialState) {
    this.state = initialState;
    this.listeners = new Map();  // key: state path, value: Set of callbacks
  }

  get(path) { /* deep get by dot notation */ }

  set(path, value) {
    /* deep set by dot notation */
    this.notify(path);
  }

  subscribe(path, callback) {
    if (!this.listeners.has(path)) this.listeners.set(path, new Set());
    this.listeners.get(path).add(callback);
  }

  notify(path) {
    for (const [subscribedPath, callbacks] of this.listeners) {
      if (path.startsWith(subscribedPath) || subscribedPath.startsWith(path)) {
        callbacks.forEach(cb => cb(this.state));
      }
    }
  }
}
```

### 6.2 Challenge Schema

Each challenge is defined as a JavaScript object with the following structure:

```javascript
// Example: challenges/straight-lines.js
export const straightLinesChallenge = {
  id: 'straight-lines',
  name: 'Straight Lines',
  category: 'lines',
  icon: '━',
  description: 'Master the most fundamental skill: drawing a straight horizontal line.',
  instructions: (settings, resolution) => {
    const halfWidth = resolution / 2;
    return `Draw ${settings.requiredCount} horizontal lines, each exactly ${halfWidth} pixels wide.`;
  },

  // Phase definitions
  phases: [
    { phase: 1, resolution: 16 },
    { phase: 2, resolution: 32 },
    { phase: 3, resolution: 64 },
    { phase: 4, resolution: 128 },
    { phase: 5, resolution: 256 },
    { phase: 6, resolution: 512 }
  ],

  // Default settings
  defaultSettings: {
    tolerance: 0,
    requiredCount: 20,
    timeLimit: null,
    showGuides: false,
    strictMode: true
  },

  // Settings schema (for rendering the settings panel)
  settingsSchema: [
    {
      key: 'tolerance',
      label: 'Tolerance (px)',
      type: 'slider',
      min: 0,
      max: 5,
      step: 1,
      description: 'Max pixel deviation allowed from exact length'
    },
    {
      key: 'requiredCount',
      label: 'Required Lines',
      type: 'number',
      min: 1,
      max: 50,
      step: 1,
      description: 'How many lines you must draw'
    },
    {
      key: 'timeLimit',
      label: 'Time Limit (seconds)',
      type: 'optional-number',
      min: 10,
      max: 300,
      step: 5,
      description: 'Optional countdown timer'
    },
    {
      key: 'showGuides',
      label: 'Show Guides',
      type: 'toggle',
      description: 'Show faint guide lines on the canvas'
    },
    {
      key: 'strictMode',
      label: 'Strict Mode',
      type: 'toggle',
      description: 'All lines must pass (vs. 80% threshold)'
    }
  ],

  // Unlock condition (what must be completed before this challenge is available)
  unlockCondition: null,  // First challenge: always unlocked

  // Validation function
  validate: (pixelGrid, strokes, settings, resolution) => {
    // ... returns a ValidationResult object
  }
};
```

**ValidationResult Schema:**

```javascript
{
  passed: Boolean,              // Overall pass/fail
  score: Number,                // 0–100 percentage score
  summary: String,              // Human-readable summary
  details: [                    // Per-element breakdown
    {
      index: Number,            // Which element (e.g., line #3)
      status: 'valid' | 'invalid' | 'missing',
      reason: String | null,    // Why it failed (e.g., 'too_short', 'not_straight')
      actual: any,              // What was detected
      expected: any             // What was expected
    }
  ],
  highlights: [                 // Pixels to highlight on the feedback overlay
    {
      x: Number,
      y: Number,
      type: 'error' | 'missing' | 'guide'
    }
  ]
}
```

### 6.3 User Progress Storage (`progress.js`)

Progress is persisted in `localStorage` under the key `art-trainer-progress`.

**Stored Data Structure:**

```javascript
{
  version: 1,                   // Schema version for future migrations
  lastUpdated: '2026-06-30T23:30:00Z',
  isFirstVisit: false,

  challengeProgress: {
    'straight-lines': {
      highestPhaseCompleted: 3, // Completed phases 1, 2, 3
      attempts: 47,             // Total submit attempts
      totalTimeSpent: 3600,     // Seconds spent on this challenge
      phaseHistory: {
        1: { completedAt: '2026-06-28T10:00:00Z', attempts: 5 },
        2: { completedAt: '2026-06-29T14:00:00Z', attempts: 12 },
        3: { completedAt: '2026-06-30T09:00:00Z', attempts: 30 },
      }
    },
    // ... other challenges
  },

  challengeSettings: {
    'straight-lines': {
      tolerance: 1,
      requiredCount: 15,
      timeLimit: null,
      showGuides: false,
      strictMode: true
    },
    // ... other challenges (only stored if user modified defaults)
  },

  globalSettings: {
    gridVisible: true,
    gridOpacity: 0.3
  }
}
```

**Persistence API:**

```javascript
class ProgressManager {
  static STORAGE_KEY = 'art-trainer-progress';

  static load() {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    if (!raw) return this.createDefault();
    try {
      const data = JSON.parse(raw);
      return this.migrate(data);  // Handle schema version upgrades
    } catch (e) {
      console.error('Failed to load progress, resetting:', e);
      return this.createDefault();
    }
  }

  static save(progressData) {
    progressData.lastUpdated = new Date().toISOString();
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(progressData));
  }

  static createDefault() { /* returns empty progress object */ }

  static migrate(data) {
    // Handle version upgrades if schema changes in future
    if (data.version < 1) { /* migrate v0 → v1 */ }
    return data;
  }

  static clearAll() {
    localStorage.removeItem(this.STORAGE_KEY);
  }
}
```

---

## 7. Progression & Resolution Scaling

### 7.1 Resolution Tiers (Phases/Levels)

Each challenge has exactly **6 phases**, each corresponding to a resolution tier. The resolutions double at each phase:

| Phase | Resolution | Total Pixels | Half-Width | Pixel Display Size (at 512px canvas) | Difficulty |
|-------|-----------|-------------|------------|--------------------------------------|------------|
| 1 | 16×16 | 256 | 8 | 32×32 CSS px per pixel | Trivial — you can count every pixel |
| 2 | 32×32 | 1,024 | 16 | 16×16 CSS px per pixel | Easy — pixels are large and countable |
| 3 | 64×64 | 4,096 | 32 | 8×8 CSS px per pixel | Moderate — grid is helpful |
| 4 | 128×128 | 16,384 | 64 | 4×4 CSS px per pixel | Challenging — precision matters |
| 5 | 256×256 | 65,536 | 128 | 2×2 CSS px per pixel | Hard — mouse control is key |
| 6 | 512×512 | 262,144 | 256 | 1×1 CSS px per pixel | Expert — 1:1 pixel mapping |

**Progression Rules:**

1. Completing Phase N unlocks Phase N+1 for the **same challenge**
2. Completing Phase 1 of a challenge unlocks the **next challenge** in the same category
3. The first challenge ("Straight Lines") is always unlocked
4. The user cannot skip phases (must complete them in order)
5. The user CAN go back and replay completed phases at any time

**Why Doubling Works:**

The doubling progression is pedagogically sound because:

- At 16×16 → 32×32: the user must draw lines twice as long, but the pixels are still visible. This reinforces the skill at slightly higher fidelity.
- At 128×128 → 256×256: the jump is significant. The user can no longer count individual pixels and must rely on developed motor control.
- At 512×512: This is true freehand drawing at standard pixel density. If the user can draw a perfectly straight 256px line at 1:1 pixel mapping, they have genuine mouse control.

### 7.2 Canvas vs. Display Size

This is a critical concept. The `<canvas>` element has two sizes:

1. **Logical size** (`canvas.width` / `canvas.height`): The actual pixel buffer. At 16×16, the canvas has 256 pixels of data.
2. **Display size** (`canvas.style.width` / `canvas.style.height`): The CSS size on screen. We always display the canvas at a large, comfortable size (up to 640×640 CSS pixels).

**Scaling Factor:**

```
scaleFactor = displaySize / logicalResolution
```

| Resolution | Display Size | Scale Factor | Each Logical Pixel Appears As |
|-----------|-------------|-------------|-------------------------------|
| 16 | 512px | 32x | 32×32 CSS pixels |
| 32 | 512px | 16x | 16×16 CSS pixels |
| 64 | 512px | 8x | 8×8 CSS pixels |
| 128 | 512px | 4x | 4×4 CSS pixels |
| 256 | 512px | 2x | 2×2 CSS pixels |
| 512 | 512px | 1x | 1×1 CSS pixel (native) |

**Critical CSS Property:**

```css
canvas {
  image-rendering: pixelated;
}
```

This prevents the browser from applying bilinear interpolation when scaling the canvas up. Without this, a 16×16 canvas scaled to 512px would look blurry. With it, each pixel is a crisp, sharp square.

**Grid Overlay Implementation:**

The grid is rendered on a separate `<canvas>` element layered on top of the drawing canvas. The grid canvas always has `width = height = displaySize` (CSS pixels) and draws 1px lines at every `scaleFactor` interval:

```javascript
function renderGrid(gridCtx, displaySize, resolution) {
  const cellSize = displaySize / resolution;
  gridCtx.clearRect(0, 0, displaySize, displaySize);
  gridCtx.strokeStyle = `rgba(0, 0, 0, ${gridOpacity})`;
  gridCtx.lineWidth = 1;

  for (let i = 0; i <= resolution; i++) {
    const pos = Math.floor(i * cellSize) + 0.5; // +0.5 for crisp 1px lines
    gridCtx.beginPath();
    gridCtx.moveTo(pos, 0);
    gridCtx.lineTo(pos, displaySize);
    gridCtx.stroke();
    gridCtx.beginPath();
    gridCtx.moveTo(0, pos);
    gridCtx.lineTo(displaySize, pos);
    gridCtx.stroke();
  }
}
```

---

## 8. Performance & Optimization

### 8.1 Rendering Loop

**Drawing Performance:**

The canvas is re-rendered on every `mousemove` event during drawing. At low resolutions (16×16), this is trivially fast. At 512×512, we need to be more careful.

**Optimization Strategies:**

1. **Dirty Rectangle Rendering:** Instead of re-rendering the entire canvas on every pixel change, only repaint the area that changed. Track a "dirty region" and use `ctx.fillRect()` only for modified pixels.

```javascript
// Instead of full re-render:
render() {
  // Only clear and redraw dirty pixels
  for (const { x, y } of this.dirtyPixels) {
    if (this.pixelGrid[y][x] === 1) {
      this.ctx.fillStyle = '#000000';
      this.ctx.fillRect(x, y, 1, 1);
    } else {
      this.ctx.fillStyle = '#FFFFFF';
      this.ctx.fillRect(x, y, 1, 1);
    }
  }
  this.dirtyPixels = [];
}
```

2. **`requestAnimationFrame` Batching:** Instead of rendering on every `mousemove`, batch pixel changes and render once per animation frame:

```javascript
onMouseMove(event) {
  // Record the pixel change but don't render immediately
  this.pendingPixels.push(pixel);
  if (!this.frameRequested) {
    this.frameRequested = true;
    requestAnimationFrame(() => {
      this.flushPendingPixels();
      this.frameRequested = false;
    });
  }
}
```

3. **`willReadFrequently` hint:** We pass `{ willReadFrequently: true }` to `getContext('2d')` because validators use `getImageData()`. This tells the browser to optimize for frequent reads (it may use a software-backed canvas instead of GPU-accelerated).

4. **Avoid `getImageData` during drawing:** `getImageData` is expensive. We only call it during validation (on "Submit"), never during live drawing. During drawing, we maintain our own `pixelGrid` array as the source of truth.

### 8.2 Memory Management

**Undo/Redo Stack:**

The undo stack stores full snapshots of the `pixelGrid` array. At 512×512, each snapshot is a 512×512 array of numbers = ~262KB per snapshot.

**Limits:**

- Maximum undo depth: **50 snapshots**
- When the stack exceeds 50, the oldest snapshot is discarded (FIFO)
- Redo stack is cleared whenever the user draws a new stroke (standard undo/redo behavior)

**Snapshot Efficiency:**

```javascript
function createSnapshot(pixelGrid) {
  // Use structuredClone for deep copy — fastest native option
  return structuredClone(pixelGrid);
}
```

At 512×512 with 50 undo levels: ~13MB of memory. This is acceptable for a desktop browser.

**Stroke Data Cleanup:**

Stroke data (`strokes[]`) accumulates over a session. Since strokes are only needed for process-based validation (e.g., "draw in one stroke"), we can cap the stroke history at **100 strokes** and discard the oldest when exceeded. Strokes are also cleared when the canvas is cleared.

**Event Listener Cleanup:**

When switching challenges or resolutions, all event listeners on the old canvas are properly removed using `AbortController` to prevent memory leaks:

```javascript
const controller = new AbortController();
canvas.addEventListener('mousedown', handler, { signal: controller.signal });
// When switching:
controller.abort();  // Removes all listeners registered with this controller
```

---

## 9. Error Handling & Edge Cases

### 9.1 Drawing Out of Bounds

**Scenario:** User presses mouse on the canvas, drags outside the canvas boundary, then releases.

**Handling:**

1. `mouseleave` event on the canvas: Set `isDrawing = false`, finalize the current stroke.
2. If the user re-enters the canvas while the mouse button is still held down (detectable via `event.buttons` in `mouseenter`), start a new stroke.
3. All coordinate calculations clamp to `[0, resolution-1]`:

```javascript
const x = Math.max(0, Math.min(resolution - 1, rawX));
const y = Math.max(0, Math.min(resolution - 1, rawY));
```

### 9.2 Invalid Inputs/Settings

| Scenario | Handling |
|----------|---------|
| User sets tolerance to a negative number | Clamp to 0 (slider min is 0) |
| User sets required count to 0 | Clamp to 1 (number input min is 1) |
| User manually edits localStorage with invalid data | `ProgressManager.load()` catches JSON parse errors and resets to defaults |
| User's browser doesn't support Canvas API | Show a full-page error: "Your browser doesn't support the HTML5 Canvas API. Please use a modern browser." |
| User has localStorage disabled/full | Catch `QuotaExceededError` and `SecurityError`, show a warning toast: "Progress cannot be saved. Storage is disabled or full." |
| Resolution dropdown receives unexpected value | Validate against allowed set `[16, 32, 64, 128, 256, 512]` and fallback to 16 |

### 9.3 Rapid Mouse Clicking

**Scenario:** User rapidly clicks (not drags) in different spots, creating single-pixel dots everywhere.

**Handling:** This is valid behavior. The validation engine handles it correctly because it analyzes the final pixel grid, not the drawing process. Single dots will fail most challenge validations (not a line, not a shape), and the feedback will explain why.

### 9.4 Canvas Context Loss

**Scenario:** Browser may reclaim the canvas GPU context under memory pressure (rare but possible).

**Handling:** We maintain the `pixelGrid` array as the source of truth, not the canvas pixel buffer. If the context is lost, we can re-render from `pixelGrid`. We listen for the `contextlost` and `contextrestored` events:

```javascript
canvas.addEventListener('contextlost', (e) => {
  e.preventDefault();  // Prevent default "canvas is blank" behavior
  console.warn('Canvas context lost — will re-render on restore');
});

canvas.addEventListener('contextrestored', () => {
  canvasEngine.render();  // Re-render from pixelGrid
});
```

### 9.5 Empty Canvas Submission

**Scenario:** User clicks "Submit" without drawing anything.

**Handling:** The validator receives an all-zeros grid, immediately fails, and returns:

```javascript
{
  passed: false,
  score: 0,
  summary: "No drawing detected. Draw on the canvas before submitting!",
  details: [],
  highlights: []
}
```

The feedback panel shows a friendly "Nothing to check!" message instead of a list of errors.

---

## 10. Future Considerations / Extensibility

### 10.1 Future Challenge Types

The challenge system is designed to be extensible. New challenges can be added by:

1. Creating a new file in `js/challenges/` with the challenge object
2. Importing it in `challenges.js` and adding it to the registry
3. Writing a validator function (or reusing existing validators)

**Planned Future Challenge Categories:**

| Category | Challenge Ideas |
|----------|----------------|
| **Curves** | Draw smooth arcs, quarter circles, S-curves, sine waves |
| **Symmetry** | Draw a shape on the left half, mirror it on the right |
| **Proportion** | Draw two rectangles where one is exactly half the size of the other |
| **Freeform Shapes** | Draw circles, triangles, pentagons — validated by roundness/angle metrics |
| **Shading** | Fill areas with consistent density (stippling, hatching) |
| **Tracing** | A faint guide image appears; draw over it. Validated by overlap percentage |
| **Speed Drills** | Draw N straight lines in under 30 seconds |
| **Memory** | A shape is briefly shown, then hidden. Recreate it from memory |

### 10.2 Additional Input Methods

**Stylus/Tablet Support:**

The Pointer Events API (`pointerdown`, `pointermove`, `pointerup`) can replace Mouse Events to support:

- Stylus input with pressure sensitivity (useful for future shading challenges)
- Touch input for tablet/iPad use
- Both mouse and stylus simultaneously

**Migration Path:**

```javascript
// Current (mouse only):
canvas.addEventListener('mousedown', onDown);

// Future (all pointer types):
canvas.addEventListener('pointerdown', onDown);
canvas.addEventListener('pointermove', onMove);
canvas.addEventListener('pointerup', onUp);
canvas.setPointerCapture(event.pointerId);  // Capture for reliable tracking
```

### 10.3 Additional Future Features

| Feature | Description | Complexity |
|---------|-------------|-----------|
| **Color Support** | Expand from monochrome to a palette selector. Validators would check color as well as position | Medium |
| **Custom Challenges** | Let users define their own challenge criteria via a form | High |
| **Export/Import** | Save drawings as PNG or share challenge results | Low |
| **Statistics Dashboard** | Charts showing improvement over time (accuracy %, time per challenge) | Medium |
| **Achievement System** | Badges for milestones ("Completed all Line challenges", "100% accuracy on Hard mode") | Low |
| **Community Challenges** | User-submitted challenges shared via URL-encoded challenge definitions | High |

---

## 11. Challenge Catalog

This section provides detailed descriptions and validation rules for every challenge included in v1.0.

---

### 11.1 Category: Lines

#### Challenge 1: Straight Horizontal Lines

| Property | Value |
|----------|-------|
| **ID** | `straight-lines` |
| **Name** | Straight Lines |
| **Unlock** | Always unlocked (first challenge) |
| **Skill Taught** | Horizontal mouse dragging with consistent length |
| **Description** | Draw horizontal lines that are exactly half the canvas width. This is the most fundamental skill — controlling horizontal mouse movement at a precise distance. |
| **Instructions** | "Draw {count} horizontal lines, each exactly {resolution/2} pixels wide." |
| **Default Settings** | Tolerance: 0, Count: 20, Time: Off, Guides: Off, Strict: On |
| **Validation Summary** | Scan rows for contiguous horizontal segments. Each must be exactly `resolution/2` long (±tolerance). Must find ≥ `count` valid lines on distinct rows. No stray pixels outside of lines. |

#### Challenge 2: Parallel Lines

| Property | Value |
|----------|-------|
| **ID** | `parallel-lines` |
| **Name** | Parallel Lines |
| **Unlock** | Complete Phase 1 of Straight Lines |
| **Skill Taught** | Consistent vertical spacing while maintaining horizontal precision |
| **Description** | Draw horizontal lines that are not only straight but also evenly spaced apart. This builds on straight lines by adding a spatial awareness component. |
| **Instructions** | "Draw {count} horizontal lines, each {resolution/2} pixels wide, with equal spacing between each line." |
| **Default Settings** | Tolerance: 1, Count: 10, Time: Off, Guides: Off, Strict: On |
| **Validation Summary** | First validates each line individually (like Challenge 1). Then calculates spacing between consecutive lines. All spacings must be equal (±tolerance). |

#### Challenge 3: Diagonal Lines

| Property | Value |
|----------|-------|
| **ID** | `diagonal-lines` |
| **Name** | Diagonal Lines |
| **Unlock** | Complete Phase 1 of Parallel Lines |
| **Skill Taught** | Coordinated horizontal AND vertical mouse movement at a 45° angle |
| **Description** | Draw perfect 45° diagonal lines. This requires coordinating two axes of mouse movement simultaneously — a significant step up from horizontal-only lines. |
| **Instructions** | "Draw {count} diagonal lines at 45° (top-left to bottom-right), each {resolution/2} pixels long." |
| **Default Settings** | Tolerance: 1, Count: 10, Time: Off, Guides: Off, Strict: On |
| **Validation Summary** | Group filled pixels into connected components. For each, compute linear regression slope. Must be within [1.0 - tol, 1.0 + tol]. Length must match target. |

---

### 11.2 Category: Shapes

#### Challenge 4: Rectangles

| Property | Value |
|----------|-------|
| **ID** | `rectangles` |
| **Name** | Rectangles |
| **Unlock** | Complete Phase 1 of Diagonal Lines |
| **Skill Taught** | Drawing closed shapes with 90° corners and straight edges |
| **Description** | Draw rectangle outlines. This combines horizontal lines, vertical lines, and the ability to connect them at precise corners. |
| **Instructions** | "Draw {count} rectangles, each {resolution/4}×{resolution/4} pixels." |
| **Default Settings** | Tolerance: 1, Count: 5, Time: Off, Guides: Off, Strict: On |
| **Validation Summary** | Group filled pixels into connected components. For each, verify it forms a closed rectangle: 4 straight edges, 4 right-angle corners, matching target dimensions. Interior must be empty. |

#### Challenge 5: Centered Cross

| Property | Value |
|----------|-------|
| **ID** | `centered-cross` |
| **Name** | Centered Cross |
| **Unlock** | Complete Phase 1 of Rectangles |
| **Skill Taught** | Spatial awareness — finding and drawing relative to the canvas center |
| **Description** | Draw a plus-sign (+) shape perfectly centered on the canvas. This teaches you to gauge the center of a space and draw symmetrically from it. |
| **Instructions** | "Draw a cross (+) centered on the canvas. Both arms should be {resolution/2} pixels long and 1 pixel thick." |
| **Default Settings** | Tolerance: 0, Count: 1, Time: Off, Guides: Off, Strict: On |
| **Validation Summary** | Identify horizontal and vertical segments passing through the canvas center. Both must be centered, same length, intersect at (center, center), 1px thick. No stray pixels. |

---

### 11.3 Category: Patterns

#### Challenge 6: Checkerboard

| Property | Value |
|----------|-------|
| **ID** | `checkerboard` |
| **Name** | Checkerboard |
| **Unlock** | Complete Phase 1 of Centered Cross |
| **Skill Taught** | Precision placement of individual pixels in a repeating pattern |
| **Description** | Fill the canvas with a perfect checkerboard pattern. At 16×16, this means toggling every single pixel. This is the ultimate precision test. |
| **Instructions** | "Fill the canvas with a checkerboard pattern. Alternating pixels should be filled and empty." |
| **Default Settings** | Tolerance: 0, Count: N/A, Time: Off, Guides: Off, Strict: On |
| **Validation Summary** | Check every pixel against the expected pattern: `filled = (x + y) % 2 === 0` (or its inverse). Count mismatches. Pass if mismatches ≤ tolerance%. |

---

*End of Software Design Document v1.0*

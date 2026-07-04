# Art Trainer Architectural Constraints

## 1. Strict Offline-First Execution (No Server)
The user explicitly requires this application to run flawlessly by simply double-clicking `index.html` (using the `file://` protocol). Do **NOT** rely on a Node.js server or any backend service.

Because of the strict browser security sandbox on the `file://` protocol, you must adhere to the following constraints:
- **No ES Modules:** Do not use `<script type="module">` in `index.html`, as browsers block ES module imports over the `file://` protocol due to CORS. All JavaScript must be standard scripts.
- **No Fetch/XHR for Saving:** You cannot use `fetch()` or `XMLHttpRequest` to POST data to a backend for saving.
- **No File System Access API:** The modern `window.showDirectoryPicker` API is completely disabled on `file://`. Do not attempt to use it for direct folder saving.

## 2. Handling Data Persistence Offline
Since we are locked out of server and native filesystem APIs, use the following patterns:
- **Auto-Saves:** Rely exclusively on `localStorage` (or `IndexedDB` if payload is large) to persist the drawing state (`strokes`) across sessions and page reloads.
- **File Exports:** For exporting PNGs or data files, you must use standard HTML5 download attributes. Generate a `dataUrl` or `Blob`, attach it to an invisible `<a>` element, set the `download` attribute, and programmatically trigger a `.click()` to route the file to the user's Downloads folder.

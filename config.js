// Display settings. Edit the values below, then reload the page.
// Use `true` or `false` for the on/off settings and a plain number for the numeric ones. Missing or invalid values fall back to the built-in defaults.
window.ArtTrainerConfig = {
  // The app version (three whole numbers, for example '0.10.0'). It is shown at the bottom of Settings. This is the only place the number is written: bump it here and nowhere else (rules: CLAUDE.md, Versioning).
  version: '0.28.0',
  // Show the zoom percentage in the bottom-left corner.
  showZoomIndicator: true,
  // Start with the interface hidden. F12 hides or shows it at any time.
  // The tracing ghost is never hidden by F12.
  startUiHidden: false,
  // Perspective guides, Randomize in 2-point and 3-point mode. The chance (0 to 1) that a point is placed inside the window instead of far outside it.
  // 0 forces nothing inside (the old behaviour: points are far outside the window), 1 puts every point inside. Each of the two horizon points rolls on its own.
  perspectivePairInsideChance: 0.25,
  // The same for the third point in 3-point mode.
  perspectiveThirdInsideChance: 0.25
};

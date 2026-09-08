# Phase 6 Hover Tooltip Patch

Variation histogram bars now expose their exact represented sample count immediately on hover.

## Behavior

- Hover any size, rotation, or proportion histogram column.
- A small tooltip follows the pointer and displays the exact sample count.
- Zero-height/near-zero columns use a full-height invisible hover slot, so tiny bars are still easy to inspect.
- The visual bar height remains unchanged; only the hit target is enlarged.
- The tooltip is hidden automatically when leaving a bar or closing the inspector.

No telemetry calculations, persistence formats, shape recognition, or lifetime counters were changed by this patch.

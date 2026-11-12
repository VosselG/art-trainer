# Art Trainer — center the stroke-direction ring in the free space (CSS only)

## Now (user screenshot)
In the Line directions modal the ring sits right under the "Direction coverage" heading, and a large empty gap is left between the ring
and the legend line at the bottom. The ring should sit in the middle of that free space.

## Why
`.stats-direction-view .stats-direction-chart` (`css/style.css` ~1149) already grows to fill the free height (`flex:1 0 auto`),
but its children are laid out top-down, so the extra height ends up below the ring. The ring's own box
(`.direction-rose`, ~802, `display:flex; align-items:center; justify-content:center`) is only as tall as its content.

## Change — `css/style.css` only
Next to the existing `.stats-direction-view` rules (~1148-1150) add two rules:

    .stats-direction-view .stats-direction-chart { display: flex; flex-direction: column; }
    .stats-direction-view .stats-direction-chart .direction-rose { flex: 1 0 auto; }

(The existing `.stats-direction-view .stats-direction-chart { flex: 1 0 auto; margin-top: 20px; }` stays; you may merge the new
`display`/`flex-direction` declarations into it instead of a second rule.) Nothing else changes: the ring is already centered
horizontally and vertically inside `.direction-rose`, which now takes all the height under the heading, so the ring ends up
centered between the heading and the legend. Do not touch ring size, the 720 px media block, the legend rules, or any JS/HTML.

## Rules for Haiku
Allowed file: `css/style.css`. No tests, no commits. If the CSS does not match this description, stop and report.

## Hand test (user)
1. Open Line directions: the ring sits in the middle of the space between the "Direction coverage" heading and the legend line at the bottom.
2. Hover and click on spokes still show tooltips. Corners and shape stats modals look the same as before.
3. Make the window short: the modal still scrolls and nothing overlaps (the ring keeps at least its normal size).

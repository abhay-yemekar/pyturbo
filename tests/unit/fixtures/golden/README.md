# PyTurbo visual fixtures

The File menu and Open dialog fixtures record PyTurbo's rendered cell grids.
Each text file has a header followed by 25 pairs of rows. The first row in
each pair holds 80 display cells between `|` delimiters. The second holds the
80 hexadecimal VGA attributes. A shadow retains the underlying characters and
sets their attributes to `08`.

Regenerate the two text snapshots after reviewing an intentional visual change.

```powershell
pnpm exec vitest run tests/unit/shell-golden.test.ts --update
```

`menu-bar.cells.json` defines the 80-column command bar with its Py badge,
keyboard cues, and File selection. `menu-disabled.colors.json` covers the
factory colors and two custom palettes, including the selected-disabled state.

`status-line.cells.json` defines the ready-editor command row. The browser
test checks its pixels with the licensed 9×16 atlas and verifies that the row
returns when a menu closes.

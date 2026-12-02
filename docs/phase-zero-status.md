# Phase 0 checklist

Updated on 2 December 2026. **Phase 0 remains open.** The
[original roadmap](project-plan.md#phase-0-foundations-and-spikes-1-week) and
[accepted decisions](decisions.md) define the current foundation work.

| Foundation task                                  | Status                | Evidence                                                                                                                                                                                             |
| ------------------------------------------------ | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub, licensing, CI and Cloudflare Pages       | Verified              | Required CI, preview deployments, the original editor origin and the isolated runtime origin are operational.                                                                                        |
| Licensed 9×16 font, renderer and integer scaling | Covered by automation | The default 80×25 desktop draws at 720×400. The Run menu regression covers the full canvas at 1×, 2× and 3×.                                                                                         |
| Browser Python, input and interrupts             | Verified              | The real runtime ran on matching Pages previews and production. CI exercises input and interrupt behavior.                                                                                           |
| Browser and OS shortcuts                         | Partial               | Native Chrome and owner-run Safari observations cover a subset of keys. Controlled browser checks cover the fullscreen workflow and the Keyboard Lock API. Reserved keys still need native evidence. |
| Palette and visual baseline                      | Covered by automation | Cell fixtures cover the Py menu badge, ready-editor hints, and editor position indicator. The graphical baseline covers PyTurbo's own retro desktop and Run menu.                                    |

PyTurbo's current visual criterion comes from its own colors and layout. The
menu bar starts with the Py badge, the active file has a cyan title strip,
and the bottom bar shows Run and User screen. The agreed 80×25 grid, 9×16
font, and shortcut workflows are part of the checks.

Browser Python ran and accepted input on deployed previews. The paired
runtime and editor also passed project file and offline checks after
[PR #69](https://github.com/abhay-yemekar/pyturbo/pull/69).
[PR #70](https://github.com/abhay-yemekar/pyturbo/pull/70) added direct pixel
checks for the output and its separate Enter prompt.

## Latest delivered comparison

[PR #47](https://github.com/abhay-yemekar/pyturbo/pull/47) corrects the measured
Run, Compile and Debug widths and renders menu ellipses as three VGA period
cells. All **267 browser CI cases** passed in the
[final CI run](https://github.com/abhay-yemekar/pyturbo/actions/runs/40872169877)
across Chromium, Firefox and
Playwright WebKit. Nine Chromium smoke cases passed on its exact Pages preview,
then nine passed on production after merge `60da202`.

The [fidelity record](fidelity-status.md#pull-down-comparison-29-october-2026)
separates measured original facts from PyTurbo's own implementation snapshots.
These results establish the tested behavior, not complete original-IDE fidelity
or certification of physical browser shortcuts.

[PR #50](https://github.com/abhay-yemekar/pyturbo/pull/50) delivered the measured
selected-disabled Color-mode attributes and illustrated manual after owner
testing. All 270 browser CI cases and required checks passed; ten exact-preview
and ten production Chromium smoke cases passed after merge `8f6f3e0`.

The normal ready-editor status row's reference fixture and regression shipped in
[PR #51](https://github.com/abhay-yemekar/pyturbo/pull/51) after all 273 browser CI
cases and required checks passed. The new exact-preview and production cases
also pass. The owner-tested #52 correction addresses the editor frame's position indicator.
[PR #54](https://github.com/abhay-yemekar/pyturbo/pull/54) delivered it after 276
browser CI cases, preview and production checks. The current local #53 work
compares empty/short/long editor scrollbars with independently measured
reference cells and pointer behavior. It does not close the complete desktop
or native shortcut gates.

## Native Chrome spot checks, 29 October 2026

These checks used Windows native keyboard input in a separate Chrome Incognito
window on the exact PR #47 preview, source `2f55803`. They did not use Playwright
key dispatch. The installed Chrome version was not recorded. Incognito is not
asserted to isolate globally assigned extension shortcuts, so these observations
are a partial matrix entry rather than a clean-profile compatibility result.

| Input               | Observed result                                                                |
| ------------------- | ------------------------------------------------------------------------------ |
| F1                  | PyTurbo Help opened.                                                           |
| F3, then Escape     | Open a File opened, then cancelled.                                            |
| F5                  | The editor zoomed without a browser reload.                                    |
| F6                  | The editor cycled to the front from Help.                                      |
| F10                 | The last-used Run menu opened.                                                 |
| Alt+R               | Run opened.                                                                    |
| Alt+C               | Compile did not open; the owner had identified an extension shortcut conflict. |
| Right with Run open | Compile opened, providing a menu-navigation alternative.                       |
| Ctrl+T              | Chrome opened a new browser tab.                                               |

No F11, Alt+F4, Ctrl+W/N/Tab, native clipboard/IME or fullscreen Keyboard Lock
result is claimed. Browser control stopped when it could no longer reliably
verify the active URL. Native testing paused at that point; no further UI input
was sent. Source and extension settings were not changed.

Playwright Chromium/Firefox/WebKit results remain useful engine checks. They do
not establish native shortcut capture, real Safari/macOS/iOS behavior, Android
behavior or physical hardware-keyboard usability. The owner approved continuing
implementation while real-device gates stay explicitly open.

## Current keyboard evidence

The owner's Safari checklist covered typing, arrows, Run with live input,
Help, Open, zoom, menu navigation and DOS mode on macOS. The exact browser
version was described as current. Windows Chrome 158 and Edge 158 both
accepted the Keyboard Lock API and ran Python in fullscreen during automated
checks. The Firefox and WebKit engines ran Python in fullscreen with their
menu fallback. The latest native Windows session ended before key input
because the active browser URL could not be verified.

## Work needed to close Phase 0

1. Keep the PyTurbo visual baseline passing on the exact release candidate.
2. Complete the [native shortcut matrix](fidelity-status.md#keyboard-capture-matrix),
   recording browser/OS versions, focus, conflicts and fullscreen/Keyboard Lock
   support. Keep unavailable-device results open.
3. Review the evidence against every Phase 0 task and exit criterion before
   closing [issue #1](https://github.com/abhay-yemekar/pyturbo/issues/1) or marking
   the phase complete. A live site and green automated checks alone are
   insufficient.

The broader [implementation status](implementation-status.md) tracks later-phase
features and launch gates. The automated 0.1.0 release PR remains an unpublished
draft; completing Phase 0 does not itself authorize publishing a release.
The [Phase 1 checklist](phase-one-status.md) records the next MVP stage and the
verified student journey and current local scrollbar work without marking
Phase 0 complete.

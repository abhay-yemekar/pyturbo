# Phase 0 checklist

Updated on 2 December 2026. **Phase 0 remains open.** The
[original roadmap](project-plan.md#phase-0-foundations-and-spikes-1-week) and
[accepted decisions](decisions.md) define the current foundation work.

| Foundation task                                  | Status                | Evidence                                                                                                                                                                                             |
| ------------------------------------------------ | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub, licensing, CI and Cloudflare Pages       | Verified              | Required CI, preview deployments, the original editor origin and the isolated runtime origin are operational.                                                                                        |
| Licensed 9×16 font, renderer and integer scaling | Covered by automation | The default 80×25 desktop draws at 720×400. The Run menu regression covers the full canvas at 1×, 2× and 3×.                                                                                         |
| Browser Python, input and interrupts             | Verified              | The real runtime ran on matching Pages previews and production. CI exercises input and interrupt behavior.                                                                                           |
| Browser and OS shortcuts                         | Partial               | Native Windows Chrome and Edge results cover Run, output and several reserved shortcuts. The owner reported a partial macOS Safari pass. Native Firefox and the remaining matrix entries are open. |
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

This October session ended when browser control could no longer verify the
active URL. The December session below covers additional keys.

## Native Chrome and Edge checks, 2 December 2026

The editor had focus on [production](https://pyturbo.pages.dev/) after
[PR #72](https://github.com/abhay-yemekar/pyturbo/pull/72). These checks used
Windows desktop key input on Windows 11 26H2 (build 26300.9974), in Chrome
158.0.8127.88 Incognito and Edge 158.0.4370.45 InPrivate.

| Input      | Normal browser window                                      | PyTurbo DOS mode                                              |
| ---------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| F11        | Toggled browser fullscreen in Chrome and Edge.             | Open.                                                         |
| Alt+F      | Opened PyTurbo's File menu in Chrome and Edge.              | Open.                                                         |
| F10        | Opened a PyTurbo menu in Chrome.                           | Open.                                                         |
| Ctrl+F9    | Ran Python and produced `Hello, world!` in both browsers.  | Covered by browser automation.                                |
| Alt+F5     | Opened and closed the output screen in both browsers.     | Open.                                                         |
| Ctrl+T     | Opened a browser tab in both browsers.                     | Deleted text with the editor's word command in both browsers. |
| Ctrl+Tab   | Switched browser tabs in both browsers.                   | Switched browser tabs and exited DOS mode in both browsers.   |
| Ctrl+N     | Opened a new Chrome window.                                | Neither browser opened a new window.                         |
| Ctrl+W     | Edge opened its leave-site prompt for the test draft.      | The PyTurbo tab stayed open in both browsers.                 |
| Alt+F3     | Opened PyTurbo's Save File dialog when closing in Edge.    | Open.                                                         |

Alt+F4 also closed the blank Chrome window created for the Ctrl+N check.
The DOS mode button entered fullscreen in both browsers and exited it in
Chrome. Separate automated sessions exercised an accepted Keyboard Lock API
request and a Python run in fullscreen on both browsers.

## Firefox and Safari evidence

The headed Playwright Firefox 157.0 build opened production on Windows.
Desktop control ended before any key input because it could not enforce its
URL checks in that browser. Firefox and WebKit automation verified fullscreen
Python and the menu fallback.

The owner's native Safari checklist on macOS covered typing, arrows, Run with
live input, Help, Open, zoom, menu navigation and DOS mode. The owner described
the version as current. The remaining macOS shortcuts, native Firefox,
clipboard and IME still need verification. Safari on iOS and Android are
tracked separately as mobile checks.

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

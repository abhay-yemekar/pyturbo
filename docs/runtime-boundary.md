# Browser execution boundary

This is the locally implemented design for issue #61. The local preview is at
`http://127.0.0.1:4195/`. PR CI and deployment of the matching runtime and
editor remain delivery gates.

On 30 November the build, lint, typecheck, 137 unit tests, and 15 focused browser
checks passed. The browser checks covered adding and removing project files,
clearing removed imports, offline restart, and two corrected test fixtures in
Chromium, Firefox and WebKit. The earlier full local suite had 356 passes and
four fixture failures. The corrected cases passed on rerun. A fresh full run
after both fixture fixes was interrupted. PR CI remains pending.

The local acceptance walkthrough passed in installed Google Chrome
158.0.8127.88 with a disposable profile. Adding a saved helper made it
importable. Removing it raised `ModuleNotFoundError` on the next run while
leaving its saved source available to reopen. Re-adding it restored the import.

## Files and origins

The editor retains saved files, preferences and drafts on its own browser
origin. Python executes in a dedicated worker created by a hidden relay page on
a separate origin. Only a validated MessageChannel crosses to the editor;
SharedArrayBuffer stays between the relay and its worker. This preserves live
input and debugging without transferring shared memory between origins.

The relay accepts its actual parent, an exact allowed editor origin, the
protocol version and a session channel. Production editor origins are
`https://pyturbo.pages.dev` and its Pages preview subdomains. Loopback parents
are accepted only by a loopback runtime. Source, session, message schema, file
paths and sizes are checked. Worker messages cannot request arbitrary editor
URLs, saved files, cookies or browser actions.

Run, Compile, REPL and package installation receive an explicit file map:
current project members plus the current program. Opening/uploading an unrelated
file does not automatically include it. Shared links establish membership from
their declared files. Membership changes or a different entry program restart
the interpreter before the next command, preventing old imported modules from
remaining available after removal. Stop terminates its execution session; the
next command starts Python again. Normal warm runs in the same project reuse
the interpreter with the existing module-refresh behavior.

Limits are 100 files, 5 MiB per file and 32 MiB total. Each runtime asset transfer
is limited to 128 MiB, with at most 32 concurrent downloads. These limits bound
the declared messages; they are not a general CPU/memory quota for Python.

## Downloads and offline use

The editor relays only exact URLs in the pinned Pyodide 314.0.7 SHA-256 manifest.
It omits credentials and referrers, verifies bytes on both cache hits and
downloads, and returns data through the channel. Python cannot write this
editor-origin cache. Unknown URLs do not gain a privileged editor-side fetch.
The manifest records pinned upstream bytes, not an independent upstream
signature or a complete supply-chain audit.

A small runtime-origin service worker caches build-pinned startup HTML,
JavaScript and the two pinned Pyodide bootstrap modules. It verifies every
cached body against build-time hashes before returning it, since Python can
access runtime-origin Cache Storage. It never caches project source. Runtime
code is not served from an unchecked execution-writable cache. Failure to
install offline caching must leave online execution available.

The first interpreter load needs network access. Offline cold restart requires
the app, runtime startup files and interpreter data to have finished caching.
New package installation needs a connection; offline optional-package coverage
remains incomplete. Browser storage restrictions or eviction can remove caches.

## Local build and hosting

Use `pnpm dev` or `pnpm build` followed by `pnpm preview`. Both start the editor
and a loopback runtime on port 4186; an occupied runtime port fails explicitly.
The build produces two static directories using the existing Vite toolchain:

| Output          | Purpose                                           |
| --------------- | ------------------------------------------------- |
| `dist/`         | Editor/PWA, saved workspace, protected data cache |
| `dist-runtime/` | Relay, Python worker and verified startup cache   |

The editor build embeds the runtime host's hashed entry path. A version mismatch
is reported before supplying project files. Build both outputs from the same
revision and deploy the runtime before the matching editor. A cached older
editor can need Save and reload when runtime versions differ.

A PR preview also needs its matching runtime preview origin. For the PyTurbo
Cloudflare editor project, the build reads `CF_PAGES_BRANCH` and uses the same
branch alias on `pyturbo-runtime`. The editor's `main` branch uses
`https://pyturbo-runtime.pages.dev`. `VITE_RUNTIME_ORIGIN` can explicitly pin
a runtime origin for a deployment. Verify that both previews report the same
Git revision before testing.

Cloudflare redirects `/index.html` to `/`. The editor embeds the root URL and
the offline runtime caches it under the same canonical path.

For other hosts, set `VITE_RUNTIME_ORIGIN` to the separate runtime's HTTPS
origin when building the editor. Missing configuration and a same-origin runtime are
rejected. The generated editor `_headers` allows only that runtime frame;
runtime `_headers` allows only the production/preview editor ancestors. Local
preview headers also allow loopback parents. COOP/COEP remain enabled on both.

## Limits of the boundary

This separates the editor's origin/storage from execution; it is not an OS
sandbox or a guarantee that arbitrary programs are safe. Python and packages
can call browser APIs available on the runtime origin, use allowed network
destinations and intentionally persist their own data there. Stop is a
best-effort interrupt followed by termination. It does not undo network calls
or erase data a program deliberately stored. Do not include secrets in shared
projects or execute code you have not inspected.

Engine automation does not certify native Safari/iOS, physical keyboard/IME,
device performance or a production deployment. Record those checks separately.

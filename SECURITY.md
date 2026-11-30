# Security

PyTurbo is under active development. No stable or security-audited release is
claimed. Include the affected commit/version when reporting a problem.

## Reporting

Use the repository's **Security** tab for a private vulnerability report if that
feature is available. If it is unavailable, open an issue requesting a private
reporting channel without revealing the vulnerability. Do not post secrets,
sensitive files, or exploit details affecting other users publicly. The maintainer
is the repository owner, [abhay-yemekar](https://github.com/abhay-yemekar).

Include reproduction steps, browser/OS versions, cross-origin isolation status,
the affected commit, and expected/observed behavior. Use non-sensitive example
files. No response-time guarantee is published.

## Execution and data boundaries

The separate-runtime implementation runs Pyodide in a worker on another browser
origin from the editor's saved workspace. A validated session channel relays
declared commands and events; SharedArrayBuffer remains on the runtime origin.
Only explicit project members and the current program cross this boundary.
See [runtime boundaries and hosting](docs/runtime-boundary.md) for the design,
limits and pending local/hosting acceptance. The deployed version must be checked
separately; this branch is not a deployment certificate.

Python can still use its runtime origin's JavaScript bridge, storage and allowed
network APIs. Imported packages execute code too. This is not an OS sandbox or
a guarantee that arbitrary programs are safe. Inspect programs/packages and do
not include secrets in shared projects.

There is no server execution or account storage. Files/settings use IndexedDB for
the current origin/profile, and programs receive project files in a virtual
filesystem. Browser storage is not a backup. Fresh run globals do not imply a
new process or cryptographic isolation from earlier code. Project membership or
entry changes restart the worker. Same-project warm runs retain interpreter
state outside the refreshed project modules. Stop ends the execution session;
reset creates a fresh runtime session. Neither erases data intentionally written
by Python to runtime-origin storage or undoes its network activity.

Share links contain compressed source in their fragment. Loading opens files
without intentionally running them. Anyone with the full link can read its code;
links may be copied into browser history, messages, or other user-controlled
places. Do not share secrets. The decoder validates schema/paths and limits both
compressed and expanded content.

Shared projects use a temporary application workspace. Run does not automatically
save incoming source, and explicit saves ask before replacing an existing saved
target. This protects the application's save workflow, separately from the
execution-origin boundary.

Live input/debugging require SharedArrayBuffer and COOP/COEP headers. Stop signals
an interrupt and wakes waits, with worker reset as a fallback. Python and package
downloads use the configured runtime/package sources. Relayed runtime assets
are restricted to pinned URLs, omit credentials/referrers and verify SHA-256 on
downloads and cache hits. Runtime startup cache hits also verify build-pinned
hashes. These checks are not independent upstream signature certification.
End-to-end and deployment gates remain in the implementation status.

## Contributor requirements

Never commit credentials, private browser state, personal files, or proprietary
reference assets. Do not weaken headers or checks to hide a runtime failure.
Keep dependencies pinned, investigate security findings, and test accepted and
rejected input paths for security-sensitive changes.

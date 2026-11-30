# PyTurbo’s Manual

Learn to write, save, run, and debug Python in PyTurbo’s Turbo-style desktop.
Start with the first tutorial, or jump to a task below.

[Open PyTurbo](https://pyturbo.pages.dev) ·
[Repository](https://github.com/abhay-yemekar/pyturbo) ·
[Report a problem](https://github.com/abhay-yemekar/pyturbo/issues/new/choose)

## Contents

| Chapter                                                            | What you can do                                                              |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [1. Your first program](getting-started.md)                        | Find your way around, run Hello World, and keep its output visible           |
| [2. Editing and files](editing-and-files.md)                       | Edit, search, save, download, share, and work with several files             |
| [3. Running and debugging](running-and-debugging.md)               | Use input, arguments, syntax checks, breakpoints, watches, and the shell     |
| [4. Menus and shortcuts](menus-and-shortcuts.md)                   | Look up a menu command or keyboard sequence                                  |
| [5. Settings and troubleshooting](settings-and-troubleshooting.md) | Adjust the screen/editor, take screenshots, and recover from common problems |
| [6. Examples to try](examples.md)                                  | Run small programs for loops, input, project imports, plotting, and graphics |

![The PyTurbo desktop](../images/desktop.png)

## Find an answer quickly

- **My program finishes before I can read the output:** [View output or enable Pause after run](getting-started.md#keep-output-visible).
- **I ran it twice:** [Each new run starts with clear output](running-and-debugging.md#run-and-read-the-result).
- **How do I leave the output screen?** Press **Enter** after completion. [Output controls](running-and-debugging.md#run-and-read-the-result).
- **Where are my files?** [Browser workspace and separate backups](editing-and-files.md#where-files-live).
- **An import cannot find my helper:** [Include the file in the current project](editing-and-files.md#multiple-files-and-windows).
- **The screen looks like an old version:** [Update a cached copy safely](settings-and-troubleshooting.md#an-old-version-keeps-appearing).
- **A key does nothing:** [Browser and operating-system shortcuts](settings-and-troubleshooting.md#typing-or-a-shortcut-does-not-work).

## About this edition

This guide describes the current development version. A local or PR preview can
contain changes that have not reached the public site yet; use the matching
branch’s manual when testing a preview. The original [project plan](../project-plan.md)
is a roadmap, not the user manual or a completed-feature checklist.

PyTurbo runs Python in your browser using Pyodide. It borrows the Turbo C++ style
and many key bindings, while running Python rather than C or C++. Enter-only
return from completed output and automatic clearing before a new run are
intentional PyTurbo choices. See [differences and limits](settings-and-troubleshooting.md#differences-and-current-limits).

The manual’s text and screenshots describe PyTurbo. They do not reproduce
Borland’s manual, help text, screenshots, or software. PyTurbo is an independent
project and is not affiliated with Borland or Embarcadero.

**Next:** [Your first program →](getting-started.md)

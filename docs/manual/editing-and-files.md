# 2. Editing and files

[← First program](getting-started.md) · [Manual contents](README.md) ·
[Next: Running and debugging →](running-and-debugging.md)

## Everyday editing

Click a text position to move the caret. Use the arrow keys to move and
**Shift+movement** or a mouse drag to select text. **Insert** switches between
insertion and overwrite. Undo is **Alt+Backspace** or **Ctrl+Z** with the default
CUA keys enabled; redo is **Shift+Alt+Backspace** or **Ctrl+Shift+Z**.

The blue editor's bottom frame shows **line:column**, counted from one. For
example, **10:13** means line 10, column 13. An **\*** near the left corner means
the file has unsaved changes. **F2** saves it and restores the frame at that mark;
the position remains visible as you continue editing.

![PyTurbo's editor at line 10, column 13, with an unsaved-change marker](../images/manual-editor-indicator.png)

The active editor's bottom and right edges have scroll arrows, a shaded track
and a square thumb. Click an arrow to move one column/line, click the track to
move a page, or drag the thumb. Editor scroll controls remain visible when the
file is empty or short. Horizontal scrolling can show blank space beyond a
short line; scrolling alone does not insert spaces or move the text caret.
Typing or caret navigation brings the caret back into view. Clicking beyond a
line's text clamps to its end; typing there appends without padding spaces.

![PyTurbo's active editor with horizontal and vertical scroll arrows and square thumbs](../images/manual-editor-scrollbars.png)

By default, **Tab** inserts spaces to the next four-column tab stop.
**Shift+Tab** unindents. Enter copies the line’s indentation and adds a level
after a colon. Use **Options → Environment → Editor…** to change these options.
Mixing hard tabs and spaces can produce Python indentation errors.

Clipboard commands are in **Edit**. Standard Ctrl+C/X/V shortcuts are enabled
by default. A browser can reserve a shortcut or require clipboard permission;
use the menus when a shortcut is unavailable.

## Move, search, and replace

| Task                           | How                                                        |
| ------------------------------ | ---------------------------------------------------------- |
| Beginning/end of line          | Home / End                                                 |
| Beginning/end of file          | Ctrl+Page Up / Ctrl+Page Down                              |
| Page through the source        | Page Up / Page Down; the next page overlaps by one line    |
| First/last visible editor line | Ctrl+Home / Ctrl+End                                       |
| Find text                      | Search → Find…                                             |
| Replace text                   | Search → Replace…                                          |
| Repeat the last search         | Ctrl+L or Search → Search again                            |
| Move to a line                 | Search → Go to line number…; enter a one-based line number |
| Find a definition              | Search → Locate function…                                  |

Ctrl+Home/End follow the Turbo-style viewport commands. Use Ctrl+Page Up/Down
for file boundaries. Search and replace are literal text operations rather than
regular-expression search.

## New, open, and save

- **File → New** creates another editor window.
- **F3 / File → Open…** opens a file saved in the browser workspace. It is not
  the operating system’s file picker.
- **File → Upload…** imports `.py` files from your computer into open editors.
  Save them to keep them in this workspace. An already-open name asks before
  replacing its source.
- **F2 / File → Save** saves the active editor using its current name.
- **File → Save as…** saves under another relative project name. Names such as
  `helpers.py` or `tools/helpers.py` are valid; Windows drive paths are not.
- **File → Save all** saves the open editor files.
- **File → Download .py** downloads a separate copy of the active program.

A `*` in the editor frame marks unsaved changes. Closing a modified editor asks
whether to save, discard, or cancel. A failed save leaves the source available
and reports an error. Edits made while a save is completing still need saving.

![Save File As with hello.py entered in the Name field](../images/manual-save-as.png)

Enter a project filename in **Name**, then choose OK. This saves in the browser
workspace; use Download .py for a separate file on your computer.

## Where files live

Saved files, preferences, and editor-window positions belong to the current
**origin and browser profile**. For example, the public site, a PR preview,
`127.0.0.1:4175`, another local port, and another browser have separate workspaces.
File → Change dir shows the virtual project directory; it does not browse your
computer’s disk.

Download files you want to keep separately. Browser site-data cleanup, private
browsing, or storage limits can remove or prevent browser saves. PyTurbo does
not currently synchronize files with a GitHub account or a cloud drive.

## Multiple files and windows

Each source file has an editor window. Use **F6** for the next window,
**Alt+0 / Window → List all…** to select one, **F5** to zoom/unzoom, and
**Window → Tile** or **Cascade** to arrange them. **Alt+F3** closes the active
window.

Run the desired main file from its editor. Other project files are available
for Python imports. If Output or Help is active, Run uses the most recently
active editor. See the [two-file example](examples.md#two-file-program).

Saved files and project membership are separate. The active program is always
included when you run it. To import another saved or open source file, choose
**Project → Add item…**, select its name, then choose **Add**. Uploading or
opening a file alone does not include it in another program's execution.

![Adding greetings.py to the current project](../images/manual-project-add.png)

**Project → Include files** shows the current project's files. **Project → Open
project…** starts a project with one chosen saved file. **Delete item** removes
membership while keeping the saved source and open edits. **Close project**
clears membership after any save/discard choices; cancelling keeps the project.
These commands do not browse an arbitrary desktop folder.

![The project contains the included helper and the active main program](../images/manual-project-files.png)

Execution accepts at most 100 included files, 5 MiB per file and 32 MiB total.
Unrelated saved files stay available through File → Open without being supplied
to the running program.

## Share source

Choose **File → Share link…**. The link contains compressed project source in
its URL fragment. Anyone with the link can read that source. Opening a share
loads source into memory without automatically saving or running it.

A **Temporary shared workspace** notice stays above the editor. Run and Compile
use the shared project's files without automatically saving them or adding
unrelated files from your saved workspace. Your saved desktop layout is kept.

![A temporary shared project with its persistent notice](../images/manual-shared-workspace.png)

To keep a shared file, choose **Save** or **Save as…**. If that name already
exists in browser storage, PyTurbo asks **Overwrite file?**; **Cancel** is
selected initially. Cancel or Escape preserves the original and keeps the
shared source open. Save as with a different name keeps both copies. After you
explicitly save a copy, later Save commands in that session update that copy.

![A shared-file overwrite choice with Cancel selected](../images/manual-shared-overwrite.png)

**Save all** resolves all overwrite choices before writing any shared files.
Cancelling a choice leaves the temporary project unsaved. Project → Delete item
removes an item from the temporary project while keeping the saved browser copy.
Close the shared tab and return to your usual PyTurbo tab for your saved workspace.

In the separate-runtime build, Python runs on a different browser origin from
the editor's saved workspace. It receives the current project's files. Programs
and packages still have that runtime origin's browser/network capabilities;
inspect them before running them. This local implementation still needs owner
acceptance and hosting verification before publication.

Do not include private data in programs you share. Large projects can exceed
the share size limit; download their files instead.

## WordStar sequences

These are two-step sequences: press **Ctrl+K**, release it, then press the
second key. You do not have to keep Ctrl held for the second key.

| Sequence          | Action                                                 |
| ----------------- | ------------------------------------------------------ |
| Ctrl+K, B / K     | Mark the beginning / end of a block                    |
| Ctrl+K, C / V / Y | Copy / move / delete that block                        |
| Ctrl+K, I / U     | Indent / unindent selected lines                       |
| Ctrl+K, H         | Hide/show the marked block                             |
| Ctrl+K, 0–9       | Set a bookmark                                         |
| Ctrl+Q, 0–9       | Jump to a bookmark                                     |
| Ctrl+Q, F / A     | Find / replace                                         |
| Ctrl+O, I / T / U | Toggle auto-indent / literal Tab / Backspace Unindents |
| Ctrl+O, F / R     | Toggle Optimal Fill / Cursor Through Tabs              |

The [developer editor notes](../editor-and-storage.md) describe additional
legacy sequences and their limitations. [Editor preferences](settings-and-troubleshooting.md#editor-preferences)
explain how the tab options affect navigation and stored indentation.

Shift+movement and pointer selection can select part of a tab. Copying just
those cells produces spaces; copying a complete tab preserves the tab character.
Cutting or replacing a partial tab changes only the selected cells and expands
the boundary tab as needed. Pure caret movement leaves the file unchanged.

**Next:** [Running and debugging →](running-and-debugging.md)

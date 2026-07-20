# My C# Projects

A static-site generator that turns the C# projects under
`C:\Users\roman\Work\Teach\C#\projects` into one browsable, searchable
website — so you can look through code across all your projects from a
single page instead of opening a VS Code window per project.

Output is a self-contained `dist/` folder (HTML + CSS + JS + copied images,
no server or build step required) that you can copy anywhere — a network
share, a static web host, or just double-click `index.html` locally.

**This folder only holds the C# configuration and generated output.** The
actual generator (assets, tokenizers, HTML shell) is shared with the Python
site and lives in `..\ProjectsInHtmlEngine\` — see that folder's README for
how the tool itself works. Only touch this README/config for anything
specific to the C# site.

## Quick start

In a terminal, from this folder:

```
.\generate.cmd
```

(In Command Prompt, drop the `.\` — just `generate.cmd`. Works from any
directory too, via its full path — PowerShell: `& "C:\Users\roman\Work\Teach\C#\ProjectsInHtml\generate.cmd"`;
Command Prompt: same, without the `&`. Or double-click it in Explorer.
Equivalent to `node ..\..\ProjectsInHtmlEngine\build\generate.js --config config\scan-config.json`.)

Then open `dist\index.html` in a browser. Re-run any time your projects
change (new project, new file, edited code, etc.) — it fully regenerates
`dist/` from the current state of the source folder.

## What it does

- Recursively scans `sourceRoot` (see `config/scan-config.json`).
- Keeps only the file types you care about: `.cs`, `.md` (README only by
  default), `.html`, `.png` (screenshots named `screen*.png`).
- Skips `bin`, `obj`, `.vs`, `.git`, `node_modules`, etc., and all
  build/project files (`.csproj`, `.slnx`, ...) automatically, since only
  whitelisted extensions are included in the first place.
- Renders `.cs`/`.html` with syntax highlighting (VS Code–like colors for
  keywords, strings, comments, numbers, types, method names) and `.md` with
  a small built-in Markdown renderer.
- Copies `.png` screenshots into `dist/images/` and shows them as their own
  page (click to zoom).
- Builds a left-hand tree that mirrors the on-disk folder structure
  (project → subfolders → files).
- Embeds everything as plain JS data (`dist/data/data.js`, loaded via
  `<script src>`, not `fetch`) so the site works the same whether opened
  directly from disk or served over HTTP — no CORS issues either way.

## Features

**Left panel**
- Tree grouped by project, mirroring the folder structure on disk, with
  collapsible sub-folders.
- Live content search: type in the box and the tree filters down to only
  the folders/files whose *code* contains the search text, with a match
  count badge per item. No button/confirm needed — it filters as you type.
  Clicking a matched file opens it and jumps straight to that match.
- **Collapse all** / **Expand all** buttons.

**Main panel**
- Syntax-highlighted code with line numbers.
- **Copy** button to copy the whole file to the clipboard.
- Find-in-page search with match count (`3 / 17`), next/previous buttons,
  and a clear button. Enter/Shift+Enter cycle through matches, Esc clears.
- Images render inline with click-to-zoom (lightbox).
- A welcome/overview page listing every project with file counts.

**Header**
- Light/dark theme toggle (persisted across visits via `localStorage`,
  shared with the Python site since both run in the same browser).

## This folder's layout

```
C#\ProjectsInHtml/
  README.md            this file
  generate.cmd          convenience wrapper - calls the shared engine with this folder's config
  config/
    scan-config.json    what to include/skip for the C# site - edit this, not the engine code
  dist/                 generated output - copy this folder wherever you want to share it
```

The generator itself (`assets/`, `build/generate.js`, the shared
`prototype/` design sandbox) lives in `..\ProjectsInHtmlEngine\`, not here.

## Configuration (`config/scan-config.json`)

| Key                  | Meaning |
|-----------------------|---------|
| `sourceRoot`           | Folder to scan (currently your C# `projects` folder). |
| `outputDir`            | Where to write the generated site, relative to the config file. |
| `siteTitle`            | Shown in the header and browser tab. |
| `primaryExt`           | Extension counted/shown on each project card on the welcome page (`cs`). |
| `includeExtensions`    | Whitelist of file extensions to include. Anything else is skipped automatically. |
| `filenameFilters`      | Per-extension filename whitelist (wildcard patterns). E.g. `"md": ["README.md"]` means only files literally named `README.md` are included, even though `.md` is in `includeExtensions`. An extension with no entry here isn't filtered by name. |
| `skipFolderNames`      | Folder names skipped anywhere in the tree (`bin`, `obj`, `.vs`, ...). |
| `skipProjects`         | Top-level project folder names to exclude entirely. **Add a project name here to drop a not-yet-finished/test project from the site without deleting anything on disk.** |
| `skipPaths`            | Specific relative paths (folder or file) to exclude, for excluding a single sub-project or stray file. |
| `maxFileSizeBytes`     | Files larger than this are skipped (protects against accidentally huge/generated files). |

Example: to stop `ConsoleApp1` from ever showing up in the site, add
`"ConsoleApp1"` to `skipProjects` and re-run `generate.cmd`.

## Known limitations

See `..\ProjectsInHtmlEngine\README.md` for the tokenizer's known
heuristics/limitations (shared across languages, not specific to C#).

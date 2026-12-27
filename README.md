# BRAIN Map — A Visual Dashboard for Open Brain

## [Try the Live Demo](https://daneweintraub.github.io/brain-map-for-open-brain/)

Explore a folder of Markdown notes as a map, a timeline or a searchable library. Follow a tag from one project to another, find the notes that cite a source, and read the original text alongside the graph.

## Downloads

> [!IMPORTANT]
> **Windows installer warning**
>
> The setup wizard is unsigned, so Windows can’t verify the publisher. Microsoft Defender SmartScreen may show **“Windows protected your PC”**, or you may see **“Unknown publisher”**. Some PCs block the installer.
>
> **To use BRAIN Map without installing it**, close the warning and [download the portable ZIP](https://github.com/DaneWeintraub/brain-map-for-open-brain/releases/download/v1.0.0/BrainMap-Portable-1.0.0.zip). Keep Windows security protections on.
>
> 1. Right-click the ZIP and choose **Extract All**.
> 2. Open `index.html` in the extracted folder.
> 3. Click **Open a folder** and select your Open Brain wiki or Markdown folder.

| Choose version 1.0.0 | How it works |
| --- | --- |
| **[Windows setup wizard](https://github.com/DaneWeintraub/brain-map-for-open-brain/releases/download/v1.0.0/BrainMap-Setup-1.0.0.exe)** | Recommended for repeated use. Remembers your folder and saves a local copy of the notes for offline viewing. |
| **[Portable ZIP](https://github.com/DaneWeintraub/brain-map-for-open-brain/releases/download/v1.0.0/BrainMap-Portable-1.0.0.zip)** | Runs in your browser without installation. Select your folder again after reloading the tab. |
| [SHA-256 checksums](https://github.com/DaneWeintraub/brain-map-for-open-brain/releases/download/v1.0.0/SHA256SUMS.txt) | Compare the download with `Get-FileHash` in PowerShell. |

Use a current desktop browser such as Firefox, Edge or Chrome. The wizard targets Windows 10 or 11 with .NET Framework 4.8 and a browser associated with HTML files. It runs under your Windows account without an administrator prompt.

## Connect your notes

If you’re using the portable ZIP, skip the wizard. See step 2 for the location of your wiki folder.

1. Run the wizard. Choose **Try the sample wiki** to explore 12 fictional notes, or **Use a local Markdown folder** to browse for your notes.
2. For [Open Brain](https://github.com/NHClimber87/open-brain), select the folder named by `OPENBRAIN_WIKI_DIR`, usually `vault\wiki`. If the Windows environment already defines this variable or `OPENBRAIN_VAULT`, setup can suggest a path. If you use a configuration file, copy just the folder path. Keep credentials private.
3. Choose **Review**, check the folder and count, then **Install and open**. The optional desktop shortcut opens the wizard again. After editing notes, run it and select **Review** and **Save and open** to refresh.
4. Try **All Notes**, search for a word and select **Open in dashboard**. In the map, click a circle to narrow the view. **Reset** returns to the whole library. Use the gear to change spacing, labels or text size.

**Using another system such as SecondBrain?** If it provides local Markdown files or a Markdown export, extract them and select that folder. Refresh the export when the source changes. Compatibility depends on the file format. There is no sign-in, live account sync, database connection, server or requirement to install Open Brain. An account, API, PDF or JSON export alone will not work.

## What appears on the map

- The reader includes UTF-8 `.md` and `.markdown` files in the chosen folder and subfolders. A folder of plain notes works. Use `projects/`, `topics/`, `notes/`, `overviews/`, `chats/` or `troubleshooting/` for categories.
- Basic front matter supports titles, domains, tags, sources and artifacts. Local `[[wiki links]]` and relative Markdown links connect notes. References show names cited in headers. The app does not fetch attachment contents, read chat logs or connect to storage services.
- The timeline uses file modification dates. Exports may reset them. The viewer shows headings, lists and code blocks. It skips active HTML and remote images. Complex YAML and some Markdown features are outside this version.
- Choose a focused library of up to 1,000 notes, 1 MiB per file and 16 MiB combined. The wizard also limits directory scans to 50,000 entries and skips hidden, system and linked entries. Keep cloud files locally available. Both editions skip dot-prefixed entries below the chosen folder and `node_modules`. Choose a smaller folder if a map is slow or crowded.

For example, save this note as `projects/greenhouse.md` alongside a note called `Seed list.md`.

```markdown
---
title: Greenhouse
tags: [garden, spring]
artifacts: [planting-plan]
---
# Greenhouse
Check [[Seed list]] before ordering trays.
```

## Privacy and removal

**Keep your installed folder private.** The wizard stores the app, the selected path in `folder.txt` and an unencrypted snapshot of the notes in `source.js` under `%LOCALAPPDATA%\BrainMapForOpenBrain`. Anyone who can read that folder can read those notes. Never upload, serve or share it. Share the release link instead. To clear the saved path and replace the snapshot, save the sample wiki. Close old tabs after switching libraries.

The portable viewer reads the selected files in the current tab. A browser may describe folder selection as an upload. The app makes no upload, sends no analytics and uses no external scripts. Reload to discard that selection. An installed copy returns to its saved snapshot on reload. Both editions save visual settings in the browser. **Reset visual settings** restores the defaults.

To update, close the dashboard and run the newer setup file or extract a new ZIP into an empty folder. For removal, close the app and delete only its installation or extracted folder and shortcuts. Keep original notes outside the app folder. No background services or registry-based uninstaller are installed.

**Create Desktop Shortcut.cmd** makes a separate Windows Internet shortcut to the saved view in `index.html`. That shortcut does not refresh the snapshot. It uses the Windows default HTML association. Each run creates a new shortcut and a matching icon in `%LOCALAPPDATA%\BrainMapShortcutIcons`. You can remove the matching icon after removing its shortcut. If scripts are restricted, open `index.html` directly.

## Build from source

The static dashboard lives in `docs/`. Open `docs/index.html` from disk. No npm install or build step is required. The hosted version shows sample notes only.

On Windows, use Windows PowerShell 5.1 and the .NET Framework C# compiler. Node.js 22 or newer is needed only for the JavaScript tests. From a clean checkout, run the following in PowerShell.

```powershell
node --test tests/library.test.cjs
.\windows\build.ps1
.\tests\windows.ps1 -Build .\dist
```

The build produces the EXE, ZIP and checksum file in `dist/`. Use `-Output` to choose a fresh output directory for another build. The Windows tests create a disposable folder under the current user's temporary directory and print its location. See the [deployment and shortcut checks](DEPLOYMENT.md) for publishing instructions.

This is an independent companion to Open Brain. All dashboard code and artwork are included under the [MIT License](LICENSE). The Open Brain service is separate.

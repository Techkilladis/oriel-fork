# Oriel UI

User-facing window chrome, navigation, and fullscreen behavior for the Oriel browser.

## Language

**Fullscreen Clock**:
The wall-clock time-of-day indicator displayed inside the browser window when it is in fullscreen and the OS taskbar or menu bar is hidden.
_Avoid_: Timer, stopwatch, focus timer

**Top-Border Loading Bar**:
The 4px progressive loading indicator spanning the topmost edge of the entire window frame during active tab loads.
_Avoid_: Loading line, spinner, card progress

**Differential Update**:
An incremental NSIS update downloaded by `electron-updater` using `.exe.blockmap` HTTP Range requests so only changed blocks are fetched instead of the full installer.
_Avoid_: Full-installer re-download, manual patch

**Update Download Entry**:
A synthetic download entry surfaced in the browser's downloads UI (`downloads.ts` / downloads card / `oriel://downloads`) labeled `Downloading update` that tracks `electron-updater` progress like a normal file download.
_Avoid_: Hidden background fetch, separate progress-only modal

**Commit-Triggered Release**:
The GitHub Actions workflow on `push` to `main` that auto-bumps the patch version in `package.json`, builds `--win nsis --x64` (`Pane-Setup-<ver>-x64.exe`, `.blockmap`, `latest.yml`), and publishes a GitHub Release.
_Avoid_: Manual tag-only release

**Top-Edge Reveal Bar**:
The transient top-of-screen bar that slides down when the pointer reaches the upper screen edge in fullscreen or folded-sidebar mode, providing navigation controls, the address bar, bookmarks access, and window caption buttons.
_Avoid_: Top fold bar, static title bar

**New Tab Dock**:
The bottom-center navigation pill bar on the New Tab page (`Overview`, `Focus`, and `Bookmarks`).
_Avoid_: Footer toolbar, tab strip

**Home Grid**:
The grid of one-click bookmark tiles shown on the New Tab `Overview` below the search field, sourced from the `Home` folder or top-level bookmarks when `Home` is empty.
_Avoid_: Speed dial, quick links bar

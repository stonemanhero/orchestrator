# Orchestrator TUI (Pure Rust)

A fast, lightweight **Terminal UI (TUI) + CLI** project switcher, Docker Compose manager, local dev server runner, IDE/browser launcher, and SSH manager — written in 100% Pure Rust (`ratatui` + `crossterm`).

- **~5–10 MB RAM** — no Electron, no WebKit, no GTK/Vulkan GPU overhead, no background daemon.
- **~45 ms workspace scan** across dozens of projects, Docker stacks, Git remotes, and URLs.
- **100% config-compatible with the desktop branches (`desktop`, `pure-rust`)** — reads and writes the exact same `~/.config/orchestrator/settings.json` and `~/.config/orchestrator/projects.json`, so you can switch between the TUI and desktop builds anytime without losing settings, favorites, notes, or SSH sessions.
- **Full keyboard + mouse support** — navigate with arrows / Vim keys (`j`/`k`), click rows, or scroll with your mouse wheel.
- **External terminals for SSH & Shells** — SSH sessions, Host Terminal, and Docker Container Shells open in a **new external terminal window** using your configured terminal emulator.

---

## Quick Start

### Requirements
- **Rust / Cargo** (stable toolchain)
- Optional tools used on demand: `docker` (with Compose plugin), OpenSSH 8.4+ (or `sshpass`/`expect` for automatic SSH password entry), `nordlayer` CLI (for VPN toggle/status), and your preferred IDE / browser / terminal emulator.

### Build & Run
```bash
# Run directly (auto-builds release binary if needed)
./orchestrator

# Or build manually and run
cargo build --release
./target/release/orchestrator
```

### Install Globally (`orchestrator` command)
```bash
./orchestrator install
```
This compiles the release binary and symlinks `~/.local/bin/orchestrator`, so you can launch `orchestrator` from any terminal directory.

---

## Using the Terminal UI (TUI)

Launch the interactive UI by running:
```bash
orchestrator
```

### 1. Project List Screen
The main screen displays your workspace header, active running projects, search bar, filter tabs, and project table.

| Key | Action |
|---|---|
| `↑` / `↓` or `j` / `k` | Move selection up / down (also supports mouse click & scroll wheel) |
| `PgUp` / `PgDn`, `g` / `G` | Jump 10 rows or jump to top / bottom |
| `Enter` (or double-click row) | Open **Manage Project** view for the selected project |
| `/` | Focus **Search** bar (filters by name, URL, or Git remote; `Enter` confirms, `Esc` clears) |
| `1` / `2` / `3` / `4` or `Tab` | Switch filter: **Favorites**, **All**, **Running**, **Docker** |
| `a` | **Activate** selected project, or **Stop** (with confirmation) if already running |
| `X` | **Stop All** running Docker projects & local servers (with confirmation) |
| `f` | Toggle **Favorite** star (`★`) |
| `i` | Open project in its configured **IDE** |
| `b` | Open project URLs in its configured **Browser** |
| `t` | Open a **Host Terminal** in the project directory (new terminal window) |
| `n` | Open **Project Notes** editor |
| `l` | Toggle the **Live Log Drawer** (`c` clears logs while open) |
| `v` | Toggle **NordLayer VPN** connect / disconnect (or click the VPN badge in the header) |
| `s` | Open **Global Settings** |
| `r` | Manually refresh project scan, VPN, & running container/server status |
| `h` / `?` | Open the built-in **Help & Keyboard Shortcuts** overlay |
| `q` or `Ctrl+C` | Quit Orchestrator |

---

### 2. Manage Project Screen (`Enter` on any project)
Organized into three rounded boxes: **Details**, **SSH** (quick-connect buttons), and **Settings**.

- Press `Esc`, `Backspace`, or `q` to return to the Project List.
- Quick action keys (`a`, `i`, `b`, `t`, `n`, `f`, `v`, `l`, `s`, `r`, `h`/`?`) work directly from Manage view too.
- Quick **SSH buttons**: press `6`–`9` / `0` (or click any SSH button) to launch that SSH session in a new terminal window, or press `S` (or click `[S] + Add`) to add a new SSH session.
- Switch settings tabs with **`1`–`5`** or **`Tab` / `Shift+Tab`**. For Docker projects, **Docker** is the first tab (`1:Docker`) and opens by default.

#### Docker *(first tab for projects with a `docker-compose.yml`)*
Lists every Compose service along with live running status and mapped ports:
- `Enter` or `c` — open an interactive **Container Shell** for the selected service in a new terminal window.
- `w` — run a command (e.g. WP-CLI command) inside the selected service and stream output in the Live Log Drawer.
- `a` — start or stop the Docker Compose stack.

#### Startup & Server
Controls what happens automatically when you press `a` (Activate):
- `↑` / `↓` to select a row, `Space` or `Enter` to toggle `[✓]` / `[ ]`:
  - **Stop other running Docker projects first** *(Docker projects)*
  - **Start Docker Compose stack** *(Docker projects)*
  - **Open project in IDE on Activate**
  - **Open project URLs in Browser on Activate**
- **Server / App Command**: press `Enter` to edit the local dev server command (leave blank to use the auto-detected command).

#### IDE
Override the global default IDE for this project only:
- **Project IDE**: press `←` / `→` to cycle options, or `Enter` to open the scrollable picker popup.
- **Custom IDE Command**: press `Enter` to edit (used when *Custom Command* is selected).

#### Browser & URLs
Configure per-project browser, Chrome/Chromium profile, and project URLs:
- **Project Browser** & **Browser Profile**: press `←` / `→` to cycle, or `Enter` to open the picker.
- **Custom Browser Command**: press `Enter` to edit.
- **URLs**:
  - Press `+` or `u` to add a new URL.
  - Select a configured URL and press `o` or `Enter` to open it in the browser, or `d` to delete it.

#### SSH
Manage and launch saved SSH connections for the project:
- `+` or `N` — open the **Add SSH Session** modal:
  - Fields: **Label**, **SSH Command**, **Password** *(optional — auto-filled via `sshpass` / `expect` if set)*
  - Use `Tab` / `↑` / `↓` to move between fields, `Ctrl+R` to toggle password visibility, `Enter` (on last field) or `Ctrl+S` to save, `Esc` to cancel.
- `Enter` or `c` — **Connect** to the selected SSH session in a **new external terminal window**.
- `T` — **Test** connectivity to the selected SSH host in the background (shows inline `✓` / `✗` result).
- `d` — delete the selected SSH session.

---

### 3. Global Settings (`s`)
All changes save immediately to `~/.config/orchestrator/settings.json`. Switch tabs with **`1`–`3`** or **`Tab`**:

| Tab | Options | Controls |
|---|---|---|
| `[1] Tools` | Default IDE, Custom IDE Command, Default Browser, Custom Browser Command, Terminal Emulator, Custom Terminal Command, NordLayer Gateway | `↑/↓` select, `←/→` cycle, `Enter` open picker or edit |
| `[2] Default Startup` | Default activation toggles for newly discovered projects | `↑/↓` select, `Space` / `Enter` toggle `[✓]` / `[ ]` |
| `[3] Workspace` | Root Projects Directory | `Enter` edit path (automatically re-scans projects on save) |

---

### 4. Project Notes (`n`)
- Type directly inside the multiline Notes modal (`Enter` inserts a newline).
- Press **`Ctrl+S`** to save, or **`Esc`** to cancel.
- Press **`Ctrl+E`** to temporarily suspend the TUI, open the notes in your external **`$VISUAL` / `$EDITOR`** (`nano` / `vim`), and auto-save when you exit the editor.

---

### 5. Live Log Drawer (`l`)
- Press `l` from any screen to show or hide the bottom Live Log pane (auto-opens when activating or stopping a project).
- Streams timestamped `[OUT]`, `[ERR]`, and `[SYS]` lines in real time.
- Press `c` while the drawer is open to clear logs.

---

## Non-Interactive CLI Commands

Alongside the interactive TUI, you can drive Orchestrator directly from scripts or your shell:

```bash
# List projects (optional filters: --fav, --running, --docker)
orchestrator ls
orchestrator ls --fav
orchestrator ls --running
orchestrator ls --docker

# Activate or stop projects (supports partial unique name matching)
orchestrator up my-app
orchestrator stop my-app
orchestrator stop --all

# Quick launchers
orchestrator ide my-app
orchestrator browser my-app
orchestrator term my-app              # Host terminal in new window
orchestrator term my-app php          # Docker container shell in new window
orchestrator ssh my-app               # First saved SSH session in new window
orchestrator ssh my-app production    # Saved SSH session matching "production"

# NordLayer VPN
orchestrator vpn status               # Show NordLayer status
orchestrator vpn start [gateway]      # Connect using configured or provided gateway
orchestrator vpn stop                 # Disconnect (nordlayer d)

# Diagnostics & help
orchestrator status
orchestrator --scan-check
orchestrator --help
```

---

## Configuration Files

Orchestrator stores all configuration in `~/.config/orchestrator/`:
- **`settings.json`** — global workspace root, default IDE, browser, terminal emulator, and default startup flags.
- **`projects.json`** — per-project favorites, notes, URLs, overrides, and SSH sessions.

Extra keys from the desktop app (such as custom UI themes on `desktop`) are preserved untouched whenever the TUI saves settings.

# Midnight Royale for Omarchy

An optional [Omarchy](https://omarchy.org/) bar applet for playing
[Midnight Royale](https://0xnorin.app/midnight-royale/) — an open-source
mature retro five-card-draw terminal game by [0xNorin](https://0xnorin.app).

This is an **Omarchy integration only**, not the game itself. It adds a small
spade glyph (`♠`) to the Omarchy bar so you can choose between:

- **Play over SSH** — connect immediately to `ssh play.0xnorin.app` in your
  configured terminal with zero local installation.
- **Download & Install** — fetch, SHA-256 verify, and install the pinned,
  reviewed Linux binary (`amd64` or `arm64`) into `~/.local/bin` for offline
  play, persistent local saves, and built-in chiptune audio.

> Built for the terminal. At home on Omarchy.

> A mature-themed retro five-card-draw terminal game inspired by classic
> computer games of the 1980s and 1990s. Midnight Royale does not offer
> real-money gambling.

## Screenshot

![Midnight Royale Omarchy bar widget](preview.png)

## Features

- Minimal `♠` glyph in the Omarchy bar with a `Midnight Royale` tooltip.
- **`PLAY OVER SSH`** — launches `ssh play.0xnorin.app` directly in your
  configured terminal (zero local installation, ephemeral remote session,
  OpenSSH host key verification preserved).
- **`DOWNLOAD & INSTALL` / `PLAY (LOCAL)` / `UPDATE TO v2.3.1`** — detects an
  existing local binary (`~/.local/bin/midnight-royale` or `PATH`), shows its
  version, installs the source-pinned Linux release (`amd64` or `arm64`) into
  `~/.local/bin` with SHA-256 verification and `--version` self-check, and
  checks for newer stable releases (display-only, 6-hour throttle).
- Never blocks the shell: detection, install and release checks run as
  short-lived fixed-argv subprocesses with strict timeouts and no shell
  wrapper.

## Requirements

- Omarchy 4 (Quattro shell) or later.
- `ssh` (OpenSSH client) for **Play over SSH**.
- `curl`, `sha256sum`, and `bsdtar` (standard on Arch/Omarchy) or `unzip` for
  **Download & Install**.

## Installation

```bash
omarchy plugin add https://github.com/0xNorin/omarchy-midnight-royale.git --enable
```

Place the widget in the bar section you prefer (right, by default):

```bash
omarchy bar move app.0xnorin.midnight-royale --section right
```

## Usage

Click the `♠` in the bar to open the details panel. Press `Escape` to close it.

- **Not installed locally** — choose between:
  - `PLAY OVER SSH` to launch `ssh play.0xnorin.app` right away (zero local
    install; optional companion audio via browser or `mraudio` — see the
    [SSH Play guide](https://0xnorin.app/docs/midnight-royale/start-here/ssh-play/)).
  - `DOWNLOAD & INSTALL` to download the source-pinned Linux release
    (`amd64` or `arm64`), verify its SHA-256 digest and archive layout, and
    install it into `~/.local/bin/midnight-royale` (requires no elevated
    privileges).
- **Installed locally** — choose between `PLAY (LOCAL)` (offline desktop build
  with persistent local saves and built-in 11-track audio) and
  `PLAY OVER SSH`.
- **Update available** — when an older local binary is installed and a newer
  version is pinned in the plugin, `UPDATE TO v2.3.1` upgrades it locally
  while keeping local saves untouched. When a newer upstream release is
  published beyond the pinned version, the panel displays an informational
  "Update available" hint.
- `WEBSITE` opens <https://0xnorin.app/midnight-royale/> at any time.

### Verified SSH host key fingerprint

On first connection to `play.0xnorin.app`, verify your SSH client shows:

```text
ED25519: SHA256:rhzptoHXUp4e1R77JwxauWNsTjMLG/AbSjBNskxXxcw
```

The plugin never disables OpenSSH host key verification.

## Plugin updating

This plugin and the local game binary update independently.

```bash
omarchy plugin update app.0xnorin.midnight-royale
```

Updating the plugin does **not** touch the local game binary or saved games.

## Removal

```bash
omarchy plugin remove app.0xnorin.midnight-royale
```

Removing the plugin never touches the game or its saved data. To remove a
locally installed binary, delete `~/.local/bin/midnight-royale`.

## Troubleshooting

- **Install fails with a checksum mismatch** — the download was corrupted or
  tampered with; try again. Nothing is installed unless the download matches
  the SHA-256 pinned in the reviewed plugin source and passes `--version`.
- **The widget shows "Not installed locally" after installing** — make sure
  `~/.local/bin/midnight-royale` is executable, or that `midnight-royale` is
  on your `PATH` (for example `/usr/bin/midnight-royale`).
- **"Unable to check for updates"** — the release check needs network access
  to `0xnorin.app`. Local play and `PLAY OVER SSH` still work independently.
- **`PLAY (LOCAL)` or `PLAY OVER SSH` does nothing** — confirm a terminal is
  configured and that `xdg-terminal-exec` resolves it (and that `ssh` is
  installed for SSH play).

## Security

This plugin is deliberately thin. It contains no game binary, no payment
logic, no customer data, and no credentials. Its trust model:

- **Local install is pinned.** The Linux `amd64` and `arm64` artifact URLs,
  version, archive layout and SHA-256 digests are constants in the reviewed
  `Model.js`, not read from any network source.
- **Unsigned release metadata is informational only.**
  `https://0xnorin.app/downloads/stable.json` is read solely to display
  whether a newer version exists; it never supplies an artifact URL or
  checksum and never decides what is installed or trusted.
- **Downloads are restricted** to `0xnorin.app` over HTTPS (`--proto =https`),
  with no redirects followed and a strict size cap.
- **Metadata has strict limits** — a 64 KiB response-size cap plus a timeout
  and full SemVer 2.0.0 validation; oversized, malformed or unavailable
  responses fail closed into "Unable to check for updates".
- **Installation uses a private temporary directory** created with `mktemp -d`
  (mode 0700), cleaned up on both success and failure; no predictable shared
  `/tmp` paths are used.
- **Archive members are validated before extraction** — symlinks, hardlinks,
  devices, FIFOs, path traversal, backslashes and out-of-layout entries are
  all rejected, and only the expected regular `midnight-royale` file is
  extracted, verified with `--version`, and installed.
- **Installation is user-local** — it installs to `~/.local/bin/midnight-royale`,
  requires no elevated privileges, and never modifies system directories.
- **Zero shell wrappers** — every step runs as a fixed argument array
  (including both `midnight-royale` and `ssh play.0xnorin.app`), never pipes
  downloaded content into a shell, and preserves OpenSSH host key verification.

See [SECURITY.md](SECURITY.md).

## Development

Validate the manifest and repository layout:

```bash
omarchy plugin validate <plugin-directory>
```

Lint the QML against the installed shell imports (on an Omarchy machine):

```bash
qmllint -I "$OMARCHY_PATH/shell" BarWidget.qml Panel.qml
```

Run the unit tests for the pure logic (no shell required):

```bash
node test/Model.test.js
```

The logic in `Model.js` is pure and node-testable; the CI workflow runs it on
every push. The authoritative QML validation is the manual test on an Omarchy
machine — generic CI does not validate QML imports.

## License

[MIT](LICENSE) © 2026 0xNorin.

Midnight Royale itself is open-source under the MIT License:
<https://0xnorin.app/midnight-royale/>.

# Changelog

All notable changes to this plugin are documented here. The plugin follows
[Semantic Versioning](https://semver.org/). This version number tracks the
**plugin**, not the game.

## [0.2.3] - 2026-12-23

### Security

- Updated the pinned Midnight Royale `2.3.1` (`linux-amd64` and `linux-arm64`)
  SHA-256 digests to the GitHub Actions-built, SLSA-attested release artifacts
  from public commit `67db499eb74e06b7e146c0fe5e85f63682b0b596`
  (`https://github.com/0xNorin/midnight-royale-poker/releases/tag/v2.3.1`,
  mirrored byte-identically on `https://0xnorin.app/downloads/2.3.1/`).

## [0.2.2] - 2026-12-23

### Fixed

- Qualified all `Color.*` palette references in `Panel.qml` via
  `import qs.Commons as Commons` (`Commons.Color.foreground`,
  `Commons.Color.urgent`, `Commons.Color.accent`) for Qt 6.12 / Omarchy 4.5 &
  4.6+ compatibility.
- Added explicit vertical bar sizing (`root.vertical` / `root.barSize`) in
  `BarWidget.qml` so the widget renders cleanly on left/right vertical bars.

## [0.2.1] - 2026-12-23

### Changed

- Updated the source-pinned Midnight Royale bootstrap release from `2.2.0` to
  `2.3.1` (`linux-amd64` and `linux-arm64`), independently confirmed against
  `https://0xnorin.app/downloads/2.3.1/SHA256SUMS` and the live published zip
  archives.

## [0.2.0] - 2026-12-22

### Added

- **`PLAY OVER SSH` action** — always available in the panel so users can
  choose between playing immediately via `ssh play.0xnorin.app` (zero local
  install, OpenSSH host key verification preserved) or installing locally.
- **`DOWNLOAD & INSTALL` and pinned `UPDATE TO v2.2.0` actions** — let users
  install or upgrade to the source-pinned Midnight Royale `2.2.0` Linux binary
  (`amd64` and `arm64`) in `~/.local/bin` while preserving local saves.
- Linux `arm64` (`aarch64`) pinned bootstrap support alongside `amd64`
  (`x86_64`) via `uname -m`.
- Support for `.zip` release archive inspection and single-file extraction
  without a shell wrapper using either `bsdtar` (default on Arch/Omarchy) or
  `unzip`, plus a staged `--version` self-check before final install.

### Changed

- Updated pinned bootstrap release from Midnight Royale `1.0.9` on
  decommissioned `commerce.0xnorin.app` to Midnight Royale `2.2.0` on
  `0xnorin.app` (`https://0xnorin.app/downloads/2.2.0/...zip`), keeping the
  strict source-pinned trust boundary and display-only `stable.json` check
  (`https://0xnorin.app/downloads/stable.json`).
- Improved local binary detection to check `~/.local/bin/midnight-royale` via
  `test -x` before falling back to `PATH` (still with zero shell usage).
- Updated `README.md`, `SECURITY.md`, `docs/game-updater-contract.md`, and
  `test/Model.test.js` for Midnight Royale's open-source (MIT) releases, SSH
  Play, and `.zip` archive validation.

## [0.1.1] - 2026-09-21

### Security

- Pinned the bootstrap install trust boundary: the first-install artifact URL,
  version and SHA-256 digest are now constants in `Model.js` (Midnight Royale
  1.0.9, Linux amd64), independently confirmed against the production release
  material. The unsigned `stable.json` record is now informational only and no
  longer supplies the artifact URL or checksum.
- Restricted downloads to the official host (`commerce.0xnorin.app`) over
  HTTPS, with no redirects followed and no arbitrary host accepted from remote
  metadata.
- Added a 64 KiB response-size cap (in addition to the timeout) on the release
  metadata fetch; oversized, malformed, unavailable or unexpected responses
  fail closed into "update unavailable".
- Replaced the predictable shared `/tmp` install paths with a unique private
  mode-0700 temporary directory created with `mktemp -d`, cleaned up on both
  success and failure.
- Added archive-entry validation before extraction: symlinks, hardlinks,
  devices, FIFOs, absolute paths, path traversal and out-of-layout entries are
  rejected, and only the expected regular `midnight-royale` file is installed.
- Replaced the shell-wrapped install step with fixed-argv `Process` commands (no
  shell, no interpolation of remote or user-controlled values).
- Throttled the display-only update check to a six-hour freshness window; a
  deliberate Retry still bypasses it.
- Reworded documentation to avoid privilege-elevation wording; installation
  requires no elevated privileges and is entirely user-local.

## [0.1.0] - 2026-09-20

### Added

- Initial Omarchy bar widget (a minimal `♠` glyph) with a details panel.
- Detection of an installed Midnight Royale and its version
  (`midnight-royale --version`).
- One-click install of the official Linux release into `~/.local/bin`.
- Display-only update-availability check against the public release record.
- `Install`, `Play`, `Website`, and `Retry` actions.
- Safe update fallback: no one-click updater; updates are delegated to the
  game's own signed updater.

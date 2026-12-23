# Security Policy

This plugin runs inside the long-lived Omarchy shell process, so it is kept
deliberately small and side-effect-free.

## Trust boundaries

The plugin's installation trust boundary is pinned in the reviewed source:

- The Linux `amd64` and `arm64` bootstrap artifact URLs, version (`2.3.1`),
  exact archive layout, and SHA-256 digests are constants in `Model.js`,
  independently confirmed against the production release material
  (`https://0xnorin.app/downloads/2.3.1/SHA256SUMS` and the published
  archives) when the pin was prepared. Local installation downloads only the
  pinned artifact from `0xnorin.app` and verifies only the pinned digest.
- The unsigned `stable.json` release record
  (`https://0xnorin.app/downloads/stable.json`) is **informational only**: it
  is read solely to display whether a newer version exists and never supplies
  an artifact URL or checksum, and never decides what is installed or trusted.
- Every dynamic text sink in `Panel.qml` renders with `Text.PlainText`, and
  remote version strings must pass strict full SemVer 2.0.0 validation.

## Scope

This plugin is an integration layer. It:

- never contains the Midnight Royale binary, payment logic, customer data,
  or credentials;
- never requests elevated privileges and never adds installation hooks;
- never invokes a shell (`sh -c`), never runs `curl | sh`, and never pipes
  downloaded content into a shell — every detection, download, verification,
  inspection, extraction, self-check, install and launch step uses a fixed
  argument array;
- never interpolates remote or user-controlled values into commands;
- never disables OpenSSH host key verification when launching
  `ssh play.0xnorin.app`;
- never stores tokens, keys, or customer information.

## Install

When the user triggers `DOWNLOAD & INSTALL` (or `UPDATE TO v2.3.1` from an
older local build), the plugin:

1. detects the Linux CPU architecture (`x86_64`/`amd64` or `aarch64`/`arm64`)
   via `uname -m` and selects the corresponding source-pinned artifact,
2. creates a unique, private, mode-0700 temporary directory with `mktemp -d`,
3. downloads the pinned official Linux `.zip` over HTTPS (`--proto =https`, no
   redirects, 20 MB cap), restricted to `0xnorin.app`,
4. verifies its SHA-256 against the digest pinned in `Model.js`,
5. inspects every archive entry (`bsdtar -tvf` or `unzip -Z`) and rejects
   symlinks, hardlinks, devices, FIFOs, absolute paths, path traversal,
   backslashes, and any entry outside the exact pinned release layout,
6. extracts only the expected `midnight-royale` regular file and independently
   verifies via `find -type f` that it is a plain file (never a symlink),
7. stages and self-checks `midnight-royale --version` against the pinned
   version (`2.3.1`), and
8. installs it to `~/.local/bin/midnight-royale` (`install -D -m 755`),
   leaving local saves untouched.

The temporary directory is removed on both success and failure. The checksum
is a cryptographic digest of a pinned artifact; a mismatch aborts the install
completely. Remote metadata cannot replace the URL or digest.

## Network

Network access is strictly limited to:

- **`0xnorin.app` (HTTPS)** — for the pinned artifact download (only when the
  user explicitly clicks `DOWNLOAD & INSTALL` or `UPDATE`) and for the
  display-only `stable.json` update check (strict 5 s timeout, 64 KiB
  response-size cap, throttled to once per six hours unless the user chooses
  `RETRY`; malformed or oversized responses fail closed).
- **`play.0xnorin.app` (SSH, port 22)** — only when the user explicitly clicks
  `PLAY OVER SSH`, which launches the system `ssh` client in the user's
  terminal with normal OpenSSH host key verification. The official ED25519
  host key fingerprint is
  `SHA256:rhzptoHXUp4e1R77JwxauWNsTjMLG/AbSjBNskxXxcw`.

## Reporting a vulnerability

Please report security issues privately to the 0xNorin team via
<https://0xnorin.app/>. Do not open a public issue for a suspected
vulnerability.

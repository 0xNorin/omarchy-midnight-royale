// Pure, Qt-free state and parsing logic for the Midnight Royale bar widget.
// Kept out of the QML so it can be unit-tested under node (see
// .github/workflows/validate.yml and test/Model.test.js) without a shell. The
// QML owns process spawning, network I/O and rendering; everything here is a
// pure function of its arguments.

var APP_ID = "app.0xnorin.midnight-royale"

// Official URLs and SSH endpoint. The plugin opens WEBSITE_URL in a browser
// or launches the system ssh client against SSH_HOST with standard OpenSSH
// host key verification enabled; it never runs an installer script from it.
var WEBSITE_URL = "https://0xnorin.app/midnight-royale/"
var SSH_HOST = "play.0xnorin.app"
var SSH_COMMAND = "ssh play.0xnorin.app"
var SSH_DOCS_URL = "https://0xnorin.app/docs/midnight-royale/start-here/ssh-play/"
var SSH_HOST_FINGERPRINT = "SHA256:rhzptoHXUp4e1R77JwxauWNsTjMLG/AbSjBNskxXxcw"

// ---- Bootstrap install trust boundary (PINNED, reviewed in source) ----
//
// Local installation does not trust any remote, unsigned metadata. The
// artifact URLs, version, archive layouts and SHA-256 digests below are pinned
// in this reviewed source and were independently confirmed against the
// GitHub Actions release build (commit 67db499eb74e06b7e146c0fe5e85f63682b0b596,
// https://github.com/0xNorin/midnight-royale-poker/releases/tag/v2.3.1,
// SLSA build provenance attested) and https://0xnorin.app/downloads/2.3.1/SHA256SUMS.
// Nothing fetched from the network can change these values.
var BOOTSTRAP_VERSION = "2.3.1"
var BOOTSTRAP_EXECUTABLE = "midnight-royale"

// The only host a bootstrap download may target. The pinned URLs below are
// already on this host; this allowlist is an independent, defense-in-depth
// check applied before any download.
var ALLOWED_DOWNLOAD_HOST = "0xnorin.app"

var BOOTSTRAP_ARTIFACTS = {
  amd64: {
    arch: "amd64",
    url: "https://0xnorin.app/downloads/2.3.1/midnight-royale-2.3.1-linux-amd64.zip",
    sha256: "915076aabd41c433d4562d98eb2f519e9df3af5ad21813bdde352aadaffe52bd",
    dir: "midnight-royale-2.3.1-linux-amd64",
    allowedDir: "midnight-royale-2.3.1-linux-amd64/",
    executableMember: "midnight-royale-2.3.1-linux-amd64/midnight-royale",
    allowedFiles: [
      "midnight-royale-2.3.1-linux-amd64/midnight-royale",
      "midnight-royale-2.3.1-linux-amd64/LICENSE",
      "midnight-royale-2.3.1-linux-amd64/README.md",
      "midnight-royale-2.3.1-linux-amd64/THIRD-PARTY-NOTICES.txt"
    ]
  },
  arm64: {
    arch: "arm64",
    url: "https://0xnorin.app/downloads/2.3.1/midnight-royale-2.3.1-linux-arm64.zip",
    sha256: "f9753a5ab2e2dafa849d4a0250a7c608d0ba70e6a39f3bd1f706f7c983e05dfa",
    dir: "midnight-royale-2.3.1-linux-arm64",
    allowedDir: "midnight-royale-2.3.1-linux-arm64/",
    executableMember: "midnight-royale-2.3.1-linux-arm64/midnight-royale",
    allowedFiles: [
      "midnight-royale-2.3.1-linux-arm64/midnight-royale",
      "midnight-royale-2.3.1-linux-arm64/LICENSE",
      "midnight-royale-2.3.1-linux-arm64/README.md",
      "midnight-royale-2.3.1-linux-arm64/THIRD-PARTY-NOTICES.txt"
    ]
  }
}

// Convenience aliases for the default Linux amd64 bootstrap pin.
var BOOTSTRAP_URL = BOOTSTRAP_ARTIFACTS.amd64.url
var BOOTSTRAP_SHA256 = BOOTSTRAP_ARTIFACTS.amd64.sha256
var BOOTSTRAP_ALLOWED_MEMBERS = BOOTSTRAP_ARTIFACTS.amd64.allowedFiles

// The public, unsigned release record the website consumes. This is
// DISPLAY-ONLY update metadata: it is read to show whether a newer version
// exists. It never supplies an artifact URL or a checksum, and it never
// decides what gets installed or trusted.
var UPDATE_METADATA_URL = "https://0xnorin.app/downloads/stable.json"

// Strict size cap for the release metadata response (64 KiB), in addition to
// the timeout. Oversized responses fail closed into "update unavailable".
var METADATA_MAX_BYTES = 65536

// Six-hour freshness window for the display-only update check. Local
// installation/version detection still runs every time the panel opens; the
// network metadata fetch runs at most once per window. A deliberate Retry
// bypasses the window.
var UPDATE_CHECK_WINDOW_MS = 6 * 60 * 60 * 1000

// ---- Status keys ----
var STATUS_CHECKING = "checking"
var STATUS_NOT_INSTALLED = "not-installed"
var STATUS_INSTALLING = "installing"
var STATUS_INSTALLED = "installed"
var STATUS_INSTALLED_UNPARSED = "installed-unparsed"

// ---- Update states (only meaningful once STATUS_INSTALLED) ----
var UPDATE_CURRENT = "current"
var UPDATE_AVAILABLE = "update"
var UPDATE_UNAVAILABLE = "unavailable"

// "Midnight Royale 2.3.1" -> "2.3.1"; null when the shape doesn't match.
// Parses defensively: a malformed or unexpected output is "not parsed",
// never a crash and never a false version.
function parseVersion(output) {
  var text = String(output === undefined || output === null ? "" : output)
  var match = /^\s*Midnight Royale\s+([^\s]+)\s*$/.exec(text)
  if (!match) return null
  var candidate = match[1]
  return validSemver(candidate) ? candidate : null
}

// SemVer 2.0.0 grammar (https://semver.org/). Validates the COMPLETE string:
// major.minor.patch, no leading zeroes, optional dot-separated prerelease and
// build identifiers of [0-9A-Za-z-]. Anchored so any trailing material fails.
var SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/

// True only when the WHOLE string is a valid SemVer 2.0.0 version. HTML/XML
// markup, whitespace, empty or zero-padded identifiers, and any trailing
// material all fail validation (fail closed).
function validSemver(raw) {
  var s = String(raw === undefined || raw === null ? "" : raw)
  if (s === "") return false
  if (/\s/.test(s)) return false
  return SEMVER_RE.test(s)
}

// -1 if a < b, 0 if equal, 1 if a > b. A pre-release sorts before its release.
function compareVersions(a, b) {
  var av = parseSemver(a)
  var bv = parseSemver(b)
  for (var i = 0; i < 3; i++) {
    if (av.nums[i] !== bv.nums[i]) return av.nums[i] < bv.nums[i] ? -1 : 1
  }
  if (av.pre.length === 0 && bv.pre.length === 0) return 0
  if (av.pre.length === 0) return 1
  if (bv.pre.length === 0) return -1
  var n = Math.min(av.pre.length, bv.pre.length)
  for (var j = 0; j < n; j++) {
    if (av.pre[j] === bv.pre[j]) continue
    var an = /^\d+$/.test(av.pre[j])
    var bn = /^\d+$/.test(bv.pre[j])
    if (an && bn) return parseInt(av.pre[j], 10) < parseInt(bv.pre[j], 10) ? -1 : 1
    if (an) return -1
    if (bn) return 1
    return av.pre[j] < bv.pre[j] ? -1 : 1
  }
  return av.pre.length === bv.pre.length ? 0 : (av.pre.length < bv.pre.length ? -1 : 1)
}

function parseSemver(raw) {
  var s = String(raw === undefined || raw === null ? "" : raw)
  var core = s.split("+")[0]
  var corePre = core.split("-")
  var nums = corePre[0].split(".").map(function (p) { return parseInt(p, 10) })
  var pre = corePre.length > 1 ? corePre.slice(1).join("-").split(".") : []
  if (pre.length === 1 && pre[0] === "") pre = []
  return { nums: nums, pre: pre }
}

// Map `uname -m` output to pinned Linux artifact architecture names.
function normalizeLinuxArch(machine) {
  var m = String(machine === undefined || machine === null ? "" : machine).trim().toLowerCase()
  if (m === "x86_64" || m === "amd64") return "amd64"
  if (m === "aarch64" || m === "arm64") return "arm64"
  return null
}

// Look up the reviewed, source-pinned Linux artifact for `uname -m`.
// Never accepts URLs or digests from network metadata.
function getBootstrapArtifact(machine) {
  var arch = normalizeLinuxArch(machine)
  if (arch === null) return null
  return BOOTSTRAP_ARTIFACTS[arch] || null
}

// True when the user has an older local version than the source-pinned release,
// so the plugin can safely offer a pinned local upgrade without trusting remote
// metadata for any URL or checksum.
function canInstallPinnedUpdate(installedVersion) {
  if (!validSemver(installedVersion)) return false
  return compareVersions(installedVersion, BOOTSTRAP_VERSION) < 0
}

// Parse the public stable release record defensively, DISPLAY-ONLY. Returns
// { version } for a valid, published, stable record, or null for anything
// malformed, withdrawn, wrong-app or wrong-channel. An oversized response
// (beyond METADATA_MAX_BYTES) is rejected before parsing. Artifact URLs and
// checksums are deliberately NOT read from this unsigned record.
function parseStableJson(text) {
  var s = String(text === undefined || text === null ? "" : text)
  if (!s) return null
  if (s.length > METADATA_MAX_BYTES) return null
  var data = null
  try { data = JSON.parse(s) } catch (e) { return null }
  if (!data || typeof data !== "object") return null
  if (data.app_id !== "midnight-royale") return null
  if (data.channel !== "stable") return null
  if (data.status !== "published") return null
  if (typeof data.version !== "string" || !validSemver(data.version)) return null
  return { version: data.version }
}

// First 64-hex digest out of a `sha256sum` line ("<hash>  <file>"), or null.
function parseSha256Sum(output) {
  var s = String(output === undefined || output === null ? "" : output).trim()
  var match = /^([0-9a-fA-F]{64})\b/.exec(s)
  return match ? match[1].toLowerCase() : null
}

// True only when the `sha256sum` output matches the expected 64-hex digest.
// The digest is compared exactly; a mismatch must abort the install.
function verifyChecksum(sumOutput, expectedSha256) {
  var actual = parseSha256Sum(sumOutput)
  if (actual === null) return false
  var expected = String(expectedSha256 === undefined || expectedSha256 === null ? "" : expectedSha256).toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(expected)) return false
  return actual === expected
}

// True only for an HTTPS URL whose host (ignoring an optional port) is exactly
// the allowlisted download host. Rejects http://, userinfo, ports on other
// hosts, and anything not matching the expected shape.
function isAllowedHost(url) {
  var s = String(url === undefined || url === null ? "" : url)
  var m = /^https:\/\/([A-Za-z0-9.-]+)(?::\d+)?(?:\/|$)/.exec(s)
  if (!m) return false
  return m[1] === ALLOWED_DOWNLOAD_HOST
}

// Validate a parsed archive member list against the exact pinned release
// layout for `arch` ("amd64" or "arm64"). Only the pinned top-level directory
// ('d', at most once) and the pinned regular files ('-', no duplicates) are
// permitted; the expected executable must appear exactly once.
function validateArchiveEntries(entries, arch) {
  var artifact = getBootstrapArtifact(arch || "amd64")
  if (!artifact) {
    return { ok: false, reason: "unsupported architecture" }
  }
  var seen = {}
  var foundExecutable = false
  for (var i = 0; i < entries.length; i++) {
    var entry = entries[i]
    var type = entry.type
    var name = entry.name
    if (isUnsafeArchivePath(name)) {
      return { ok: false, reason: "unsafe archive entry path: " + name }
    }
    if (type === "d") {
      if (name !== artifact.allowedDir) {
        return { ok: false, reason: "unexpected directory entry: " + name }
      }
      if (seen[name]) {
        return { ok: false, reason: "duplicate archive entry: " + name }
      }
      seen[name] = true
      continue
    }
    if (type !== "-") {
      return { ok: false, reason: "non-regular archive entry (type '" + type + "')" }
    }
    if (artifact.allowedFiles.indexOf(name) === -1) {
      return { ok: false, reason: "archive entry outside allowed release layout: " + name }
    }
    if (seen[name]) {
      return { ok: false, reason: "duplicate archive entry: " + name }
    }
    seen[name] = true
    if (name === artifact.executableMember) foundExecutable = true
  }
  if (!foundExecutable) {
    return { ok: false, reason: "expected executable '" + artifact.executableMember + "' missing from archive" }
  }
  return { ok: true, reason: "" }
}

// Validate the verbose listing (`bsdtar -tvf` or GNU `tar -tvf`) of a pinned
// bootstrap archive BEFORE extraction. Returns { ok, reason }.
function validateTarList(listing, arch) {
  var text = String(listing === undefined || listing === null ? "" : listing)
  var lines = text.split("\n")
  var entries = []
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(/\s+$/, "")
    if (line === "") continue
    var type = line[0]
    // Reject non-regular/non-dir types immediately even before path matching
    // (covers symlinks 'l', hardlinks 'h', devices 'b'/'c', FIFOs 'p', ...).
    if (type !== "-" && type !== "d") {
      return { ok: false, reason: "non-regular archive entry (type '" + type + "')" }
    }
    // Support both GNU tar ("YYYY-MM-DD HH:MM") and bsdtar ("Mon DD HH:MM|YYYY").
    var m = /^\S+\s+\S+\s+\d+\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?\s+(.+)$/.exec(line)
    if (!m) {
      m = /^\S+\s+\d+\s+\S+\s+\S+\s+\d+\s+[A-Z][a-z]{2}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4})\s+(.+)$/.exec(line)
    }
    if (!m) {
      return { ok: false, reason: "unparseable archive entry" }
    }
    entries.push({ type: type, name: m[1] })
  }
  return validateArchiveEntries(entries, arch)
}

// Validate the `unzip -Z` (zipinfo) listing of a pinned bootstrap .zip archive
// BEFORE extraction. Returns { ok, reason }.
function validateZipInfoList(listing, arch) {
  var text = String(listing === undefined || listing === null ? "" : listing)
  var lines = text.split("\n")
  var entries = []
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].replace(/\r$/, "").replace(/\s+$/, "")
    if (line === "") continue
    if (/^Archive:\s+/.test(line)) continue
    if (/^Zip file size:\s+\d+\s+bytes,\s+number of entries:\s+\d+$/.test(line)) continue
    if (/^\d+\s+files?,\s+\d+\s+bytes\s+uncompressed,/.test(line)) continue
    var m = /^([\-dlcbps][rwxstST-]{9})\s+\d+\.\d+\s+\S+\s+\d+\s+\S+\s+\S+\s+\d{2}-[A-Z][a-z]{2}-\d{2}\s+\d{2}:\d{2}\s+(.+)$/.exec(line)
    if (!m) {
      return { ok: false, reason: "unparseable zipinfo entry" }
    }
    var type = m[1][0]
    if (type !== "-" && type !== "d") {
      return { ok: false, reason: "non-regular archive entry (type '" + type + "')" }
    }
    entries.push({ type: type, name: m[2] })
  }
  return validateArchiveEntries(entries, arch)
}

// A single archive member name is unsafe if it is empty, absolute, a Windows
// drive path, contains a ".." segment or a backslash, or contains a NUL byte.
function isUnsafeArchivePath(name) {
  var s = String(name === undefined || name === null ? "" : name)
  if (s === "") return true
  if (s[0] === "/") return true
  if (/^[A-Za-z]:/.test(s)) return true
  if (s.indexOf("\\") !== -1) return true
  if (s.indexOf("\u0000") !== -1) return true
  var parts = s.split("/")
  for (var i = 0; i < parts.length; i++) {
    if (parts[i] === "..") return true
  }
  return false
}

// True when a display-only update check should run now: always when forced
// (manual Retry), and otherwise only when the previous check is at least
// UPDATE_CHECK_WINDOW_MS old (or never happened).
function isUpdateCheckDue(forced, lastCheckEpochMs, nowEpochMs) {
  if (forced) return true
  var last = Number(lastCheckEpochMs)
  var now = Number(nowEpochMs)
  if (!isFinite(last) || !isFinite(now) || last <= 0) return true
  return (now - last) >= UPDATE_CHECK_WINDOW_MS
}

// ---- Display strings (pure; QML binds these) ----

function statusTitle(statusKey, installedVersion, isUpdating) {
  switch (statusKey) {
    case STATUS_NOT_INSTALLED: return "Not installed locally"
    case STATUS_INSTALLING: return isUpdating ? "Updating Midnight Royale\u2026" : "Installing Midnight Royale\u2026"
    case STATUS_INSTALLED_UNPARSED: return "Installed locally"
    case STATUS_CHECKING: return "Checking Midnight Royale\u2026"
    default: return "Installed locally \u00b7 v" + installedVersion
  }
}

function statusSubtitle(statusKey, updateState, latestVersion) {
  if (statusKey === STATUS_CHECKING || statusKey === STATUS_INSTALLING) return ""
  if (statusKey === STATUS_NOT_INSTALLED) return "Play now over SSH or install for offline play"
  if (statusKey === STATUS_INSTALLED_UNPARSED) return "Version unavailable"
  if (updateState === UPDATE_AVAILABLE) return "Update available \u00b7 v" + latestVersion
  if (updateState === UPDATE_UNAVAILABLE) return "Unable to check for updates"
  return "Up to date"
}

if (typeof module !== "undefined") {
  module.exports = {
    APP_ID: APP_ID,
    WEBSITE_URL: WEBSITE_URL,
    SSH_HOST: SSH_HOST,
    SSH_COMMAND: SSH_COMMAND,
    SSH_DOCS_URL: SSH_DOCS_URL,
    SSH_HOST_FINGERPRINT: SSH_HOST_FINGERPRINT,
    UPDATE_METADATA_URL: UPDATE_METADATA_URL,
    BOOTSTRAP_VERSION: BOOTSTRAP_VERSION,
    BOOTSTRAP_ARTIFACTS: BOOTSTRAP_ARTIFACTS,
    BOOTSTRAP_URL: BOOTSTRAP_URL,
    BOOTSTRAP_SHA256: BOOTSTRAP_SHA256,
    ALLOWED_DOWNLOAD_HOST: ALLOWED_DOWNLOAD_HOST,
    BOOTSTRAP_ALLOWED_MEMBERS: BOOTSTRAP_ALLOWED_MEMBERS,
    BOOTSTRAP_EXECUTABLE: BOOTSTRAP_EXECUTABLE,
    METADATA_MAX_BYTES: METADATA_MAX_BYTES,
    UPDATE_CHECK_WINDOW_MS: UPDATE_CHECK_WINDOW_MS,
    STATUS_CHECKING: STATUS_CHECKING,
    STATUS_NOT_INSTALLED: STATUS_NOT_INSTALLED,
    STATUS_INSTALLING: STATUS_INSTALLING,
    STATUS_INSTALLED: STATUS_INSTALLED,
    STATUS_INSTALLED_UNPARSED: STATUS_INSTALLED_UNPARSED,
    UPDATE_CURRENT: UPDATE_CURRENT,
    UPDATE_AVAILABLE: UPDATE_AVAILABLE,
    UPDATE_UNAVAILABLE: UPDATE_UNAVAILABLE,
    parseVersion: parseVersion,
    validSemver: validSemver,
    compareVersions: compareVersions,
    normalizeLinuxArch: normalizeLinuxArch,
    getBootstrapArtifact: getBootstrapArtifact,
    canInstallPinnedUpdate: canInstallPinnedUpdate,
    parseStableJson: parseStableJson,
    parseSha256Sum: parseSha256Sum,
    verifyChecksum: verifyChecksum,
    isAllowedHost: isAllowedHost,
    validateTarList: validateTarList,
    validateZipInfoList: validateZipInfoList,
    isUpdateCheckDue: isUpdateCheckDue,
    statusTitle: statusTitle,
    statusSubtitle: statusSubtitle
  }
}

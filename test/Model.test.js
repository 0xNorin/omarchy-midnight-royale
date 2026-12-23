// Deterministic unit tests for Model.js (pure, Qt-free logic).
// Runs under plain node: `node test/Model.test.js`. No shell, no network, and
// no downloaded content is executed — every fixture is a local string.
"use strict";

const assert = require("assert");
const M = require("../Model.js");

// ---- Fixtures: `bsdtar -tvf` & GNU `tar -tvf` listings ----

const TAR_VALID_BSDTAR_AMD64 = [
  "drwxr-xr-x  0 0      0           0 Dec 23 15:49 midnight-royale-2.3.1-linux-amd64/",
  "-rw-r--r--  0 0      0        1474 Dec 23 15:49 midnight-royale-2.3.1-linux-amd64/LICENSE",
  "-rwxr-xr-x  0 0      0    15528199 Dec 23 15:49 midnight-royale-2.3.1-linux-amd64/midnight-royale",
  "-rw-r--r--  0 0      0      295695 Dec 23 15:49 midnight-royale-2.3.1-linux-amd64/THIRD-PARTY-NOTICES.txt",
  "-rwxr-xr-x  0 0      0        2129 Dec 23 15:49 midnight-royale-2.3.1-linux-amd64/README.md",
].join("\n");

const TAR_VALID_GNU_ARM64 = [
  "drwxr-xr-x 0/0               0 2026-12-23 15:49 midnight-royale-2.3.1-linux-arm64/",
  "-rw-r--r-- 0/0            1474 2026-12-23 15:49 midnight-royale-2.3.1-linux-arm64/LICENSE",
  "-rwxr-xr-x 0/0        14811399 2026-12-23 15:49 midnight-royale-2.3.1-linux-arm64/midnight-royale",
  "-rw-r--r-- 0/0          295695 2026-12-23 15:49 midnight-royale-2.3.1-linux-arm64/THIRD-PARTY-NOTICES.txt",
  "-rwxr-xr-x 0/0            2129 2026-12-23 15:49 midnight-royale-2.3.1-linux-arm64/README.md",
].join("\n");

const TAR_TRAVERSAL =
  "-rw-r--r-- 0/0               0 2026-12-23 15:49 ../../etc/passwd\n";

const TAR_ABSOLUTE =
  "-rw-r--r-- 0/0               0 2026-12-23 15:49 /tmp/evil\n";

const TAR_SYMLINK =
  "-rwxr-xr-x 0/0        15528199 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/midnight-royale\n" +
  "lrwxrwxrwx 0/0               0 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/README.md -> /etc/passwd\n";

const TAR_HARDLINK =
  "-rwxr-xr-x 0/0        15528199 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/midnight-royale\n" +
  "hrw-r--r-- 0/0               0 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/README.md link to other\n";

const TAR_FIFO =
  "-rwxr-xr-x 0/0        15528199 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/midnight-royale\n" +
  "prw-r--r-- 0/0               0 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/fifo\n";

const TAR_UNEXPECTED =
  "-rwxr-xr-x 0/0        15528199 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/midnight-royale\n" +
  "-rwxr-xr-x 0/0            1000 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/evil.sh\n";

const TAR_UNEXPECTED_DIR =
  "drwxr-xr-x 0/0               0 2026-12-23 15:49 evil-dir/\n" +
  "-rwxr-xr-x 0/0        15528199 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/midnight-royale\n";

// ---- Fixtures: `unzip -Z` (zipinfo) listings ----

const ZIPINFO_VALID_AMD64 = [
  "Archive:  /tmp/tmp.test/archive.zip",
  "Zip file size: 9759929 bytes, number of entries: 5",
  "drwxrwxrwx  3.0 unx        0 bx stor 26-Dec-23 15:49 midnight-royale-2.3.1-linux-amd64/",
  "-rw-r--r--  3.0 unx     1474 tx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-amd64/LICENSE",
  "-rwxrwxrwx  3.0 unx 15528199 bx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-amd64/midnight-royale",
  "-rw-r--r--  3.0 unx   295695 tx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-amd64/THIRD-PARTY-NOTICES.txt",
  "-rwxr-xr-x  3.0 unx     2129 tx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-amd64/README.md",
  "5 files, 15827497 bytes uncompressed, 9758819 bytes compressed:  38.3%",
].join("\n");

const ZIPINFO_VALID_ARM64 = [
  "Archive:  /tmp/tmp.test/archive.zip",
  "Zip file size: 9366253 bytes, number of entries: 5",
  "drwxrwxrwx  3.0 unx        0 bx stor 26-Dec-23 15:49 midnight-royale-2.3.1-linux-arm64/",
  "-rw-r--r--  3.0 unx     1474 tx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-arm64/LICENSE",
  "-rwxrwxrwx  3.0 unx 14811399 bx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-arm64/midnight-royale",
  "-rw-r--r--  3.0 unx   295695 tx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-arm64/THIRD-PARTY-NOTICES.txt",
  "-rwxr-xr-x  3.0 unx     2129 tx defN 26-Dec-23 15:49 midnight-royale-2.3.1-linux-arm64/README.md",
  "5 files, 15110697 bytes uncompressed, 9365143 bytes compressed:  38.0%",
].join("\n");

const ZIPINFO_SYMLINK = [
  "Archive:  /tmp/tmp.test/sym.zip",
  "Zip file size: 207 bytes, number of entries: 1",
  "lrwxrwxrwx  2.0 unx       11 b- stor 80-Jan-01 00:00 midnight-royale-2.3.1-linux-amd64/midnight-royale",
  "1 file, 11 bytes uncompressed, 11 bytes compressed:  0.0%",
].join("\n");

const ZIPINFO_TRAVERSAL = [
  "Archive:  /tmp/tmp.test/bad.zip",
  "Zip file size: 120 bytes, number of entries: 1",
  "-rw-r--r--  2.0 unx        3 b- stor 80-Jan-01 00:00 ../escape",
  "1 file, 3 bytes uncompressed, 3 bytes compressed:  0.0%",
].join("\n");

const ZIPINFO_BACKSLASH = [
  "Archive:  /tmp/tmp.test/bad.zip",
  "Zip file size: 120 bytes, number of entries: 1",
  "-rw-r--r--  2.0 unx        3 b- stor 80-Jan-01 00:00 midnight-royale-2.3.1-linux-amd64\\..\\evil",
  "1 file, 3 bytes uncompressed, 3 bytes compressed:  0.0%",
].join("\n");

// ---- Fixtures: stable.json payloads ----

const STABLE_VALID = JSON.stringify({
  app_id: "midnight-royale",
  channel: "stable",
  status: "published",
  version: "2.3.1",
  artifacts: [
    {
      platform: "linux",
      architecture: "amd64",
      download_url: "https://evil.example.com/pwn.zip",
      sha256: "f".repeat(64),
    },
  ],
});

// ---- Helpers ----

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  process.stdout.write("ok - " + name + "\n");
}

// ---- Tests ----

test("official endpoints and SSH constants", () => {
  assert.strictEqual(M.WEBSITE_URL, "https://0xnorin.app/midnight-royale/");
  assert.strictEqual(M.UPDATE_METADATA_URL, "https://0xnorin.app/downloads/stable.json");
  assert.strictEqual(M.ALLOWED_DOWNLOAD_HOST, "0xnorin.app");
  assert.strictEqual(M.SSH_HOST, "play.0xnorin.app");
  assert.strictEqual(M.SSH_COMMAND, "ssh play.0xnorin.app");
  assert.strictEqual(M.SSH_HOST_FINGERPRINT, "SHA256:rhzptoHXUp4e1R77JwxauWNsTjMLG/AbSjBNskxXxcw");
});

test("parseVersion", () => {
  assert.strictEqual(M.parseVersion("Midnight Royale 2.2.0"), "2.2.0");
  assert.strictEqual(M.parseVersion("Midnight Royale 2.2.0\n"), "2.2.0");
  assert.strictEqual(M.parseVersion("nonsense"), null);
});

test("compareVersions", () => {
  assert.strictEqual(M.compareVersions("2.1.1", "2.2.0"), -1);
  assert.strictEqual(M.compareVersions("2.2.0", "2.1.1"), 1);
  assert.strictEqual(M.compareVersions("2.2.0", "2.2.0"), 0);
  assert.strictEqual(M.compareVersions("2.2.0-rc.1", "2.2.0"), -1);
});

test("normalizeLinuxArch and getBootstrapArtifact", () => {
  assert.strictEqual(M.normalizeLinuxArch("x86_64\n"), "amd64");
  assert.strictEqual(M.normalizeLinuxArch("amd64"), "amd64");
  assert.strictEqual(M.normalizeLinuxArch("aarch64"), "arm64");
  assert.strictEqual(M.normalizeLinuxArch("arm64"), "arm64");
  assert.strictEqual(M.normalizeLinuxArch("armv7l"), null);
  assert.strictEqual(M.normalizeLinuxArch(""), null);

  const amd64 = M.getBootstrapArtifact("x86_64");
  assert.ok(amd64 !== null);
  assert.strictEqual(amd64.url, "https://0xnorin.app/downloads/2.3.1/midnight-royale-2.3.1-linux-amd64.zip");
  assert.strictEqual(amd64.sha256, "915076aabd41c433d4562d98eb2f519e9df3af5ad21813bdde352aadaffe52bd");

  const arm64 = M.getBootstrapArtifact("aarch64");
  assert.ok(arm64 !== null);
  assert.strictEqual(arm64.url, "https://0xnorin.app/downloads/2.3.1/midnight-royale-2.3.1-linux-arm64.zip");
  assert.strictEqual(arm64.sha256, "f9753a5ab2e2dafa849d4a0250a7c608d0ba70e6a39f3bd1f706f7c983e05dfa");

  assert.strictEqual(M.getBootstrapArtifact("riscv64"), null);
});

test("canInstallPinnedUpdate", () => {
  assert.strictEqual(M.canInstallPinnedUpdate("1.0.9"), true);
  assert.strictEqual(M.canInstallPinnedUpdate("2.1.1"), true);
  assert.strictEqual(M.canInstallPinnedUpdate("2.2.0"), true);
  assert.strictEqual(M.canInstallPinnedUpdate("2.3.0"), true);
  assert.strictEqual(M.canInstallPinnedUpdate("2.3.1-rc.1"), true);
  assert.strictEqual(M.canInstallPinnedUpdate("2.3.1"), false);
  assert.strictEqual(M.canInstallPinnedUpdate("2.4.0"), false);
  assert.strictEqual(M.canInstallPinnedUpdate("not-semver"), false);
});

test("parseSha256Sum", () => {
  assert.strictEqual(M.parseSha256Sum("a".repeat(64) + "  /tmp/x.zip"), "a".repeat(64));
  assert.strictEqual(M.parseSha256Sum("A".repeat(64) + "  x"), "a".repeat(64));
  assert.strictEqual(M.parseSha256Sum("nonsense"), null);
});

// Finding 1: pinned bootstrap URL / SHA-256 cannot be replaced by stable.json.
test("pinned bootstrap URL cannot be replaced by stable.json", () => {
  assert.strictEqual(
    M.BOOTSTRAP_URL,
    "https://0xnorin.app/downloads/2.3.1/midnight-royale-2.3.1-linux-amd64.zip"
  );
  // parseStableJson must surface a version only — no url/sha keys at all.
  const meta = M.parseStableJson(STABLE_VALID);
  assert.ok(meta !== null);
  assert.strictEqual(meta.version, "2.3.1");
  assert.ok(!("linuxAmd64" in meta));
  assert.ok(!("linuxArm64" in meta));
  assert.ok(!("download_url" in meta));
  assert.ok(!("sha256" in meta));
});

test("pinned SHA-256 cannot be replaced by stable.json", () => {
  assert.strictEqual(
    M.BOOTSTRAP_SHA256,
    "915076aabd41c433d4562d98eb2f519e9df3af5ad21813bdde352aadaffe52bd"
  );
  assert.strictEqual(M.BOOTSTRAP_VERSION, "2.3.1");
  assert.strictEqual(M.BOOTSTRAP_EXECUTABLE, "midnight-royale");
});

// Finding 1: non-approved download hosts are rejected.
test("non-approved download hosts are rejected", () => {
  assert.strictEqual(M.isAllowedHost(M.BOOTSTRAP_ARTIFACTS.amd64.url), true);
  assert.strictEqual(M.isAllowedHost(M.BOOTSTRAP_ARTIFACTS.arm64.url), true);
  assert.strictEqual(M.isAllowedHost("https://0xnorin.app/other"), true);
  assert.strictEqual(M.isAllowedHost("https://evil.example.com/pwn.zip"), false);
  assert.strictEqual(M.isAllowedHost("http://0xnorin.app/x"), false);
  assert.strictEqual(M.isAllowedHost("https://0xnorin.app.evil.com/x"), false);
  assert.strictEqual(M.isAllowedHost("https://user@0xnorin.app/x"), false);
  assert.strictEqual(M.isAllowedHost("ftp://0xnorin.app/x"), false);
  assert.strictEqual(M.isAllowedHost("not a url"), false);
});

// Finding 3: malformed stable.json fails closed.
test("malformed stable.json", () => {
  assert.strictEqual(M.parseStableJson("not json"), null);
  assert.strictEqual(M.parseStableJson("{}"), null);
  assert.strictEqual(M.parseStableJson("null"), null);
  assert.strictEqual(
    M.parseStableJson(JSON.stringify({ app_id: "midnight-royale", channel: "stable", status: "published" })),
    null
  );
  assert.strictEqual(
    M.parseStableJson(JSON.stringify({ app_id: "midnight-royale", channel: "stable", status: "published", version: "banana" })),
    null
  );
  assert.strictEqual(
    M.parseStableJson(JSON.stringify({ app_id: "other-app", channel: "stable", status: "published", version: "2.2.0" })),
    null
  );
});

// Finding 3: oversized metadata fails closed (64 KiB cap).
test("oversized metadata is rejected", () => {
  assert.strictEqual(M.METADATA_MAX_BYTES, 65536);
  const small = JSON.stringify({ app_id: "midnight-royale", channel: "stable", status: "published", version: "2.2.0", pad: "" });
  assert.ok(M.parseStableJson(small) !== null);
  const over = "x".repeat(M.METADATA_MAX_BYTES + 1);
  assert.strictEqual(M.parseStableJson(over), null);
  const bigValid = JSON.stringify({ app_id: "midnight-royale", channel: "stable", status: "published", version: "2.2.0", pad: "x".repeat(M.METADATA_MAX_BYTES) });
  assert.strictEqual(M.parseStableJson(bigValid), null);
});

// Finding 2: archive entry validation (bsdtar / GNU tar + zipinfo).
test("tar archive path traversal rejection", () => {
  assert.strictEqual(M.validateTarList(TAR_TRAVERSAL, "amd64").ok, false);
});

test("tar absolute archive path rejection", () => {
  assert.strictEqual(M.validateTarList(TAR_ABSOLUTE, "amd64").ok, false);
});

test("tar symlink rejection", () => {
  assert.strictEqual(M.validateTarList(TAR_SYMLINK, "amd64").ok, false);
});

test("tar hardlink rejection", () => {
  assert.strictEqual(M.validateTarList(TAR_HARDLINK, "amd64").ok, false);
});

test("tar unexpected (special) archive member rejection", () => {
  assert.strictEqual(M.validateTarList(TAR_FIFO, "amd64").ok, false);
});

test("tar unexpected (out-of-layout) archive member rejection", () => {
  assert.strictEqual(M.validateTarList(TAR_UNEXPECTED, "amd64").ok, false);
  assert.strictEqual(M.validateTarList(TAR_UNEXPECTED_DIR, "amd64").ok, false);
});

test("tar valid expected archive acceptance (bsdtar amd64 + GNU tar arm64)", () => {
  const v1 = M.validateTarList(TAR_VALID_BSDTAR_AMD64, "amd64");
  assert.strictEqual(v1.ok, true, v1.reason);
  const v2 = M.validateTarList(TAR_VALID_GNU_ARM64, "arm64");
  assert.strictEqual(v2.ok, true, v2.reason);
  // Cross-architecture layout mismatch must fail closed.
  assert.strictEqual(M.validateTarList(TAR_VALID_BSDTAR_AMD64, "arm64").ok, false);
});

test("tar missing executable rejection", () => {
  const noExe = "-rwxr-xr-x 0/0 2129 2026-12-23 15:49 midnight-royale-2.3.1-linux-amd64/README.md\n";
  assert.strictEqual(M.validateTarList(noExe, "amd64").ok, false);
});

test("zipinfo valid expected archive acceptance (amd64 + arm64)", () => {
  const v1 = M.validateZipInfoList(ZIPINFO_VALID_AMD64, "amd64");
  assert.strictEqual(v1.ok, true, v1.reason);
  const v2 = M.validateZipInfoList(ZIPINFO_VALID_ARM64, "arm64");
  assert.strictEqual(v2.ok, true, v2.reason);
  assert.strictEqual(M.validateZipInfoList(ZIPINFO_VALID_AMD64, "arm64").ok, false);
});

test("zipinfo rejects symlink, traversal, backslash, and garbage", () => {
  assert.strictEqual(M.validateZipInfoList(ZIPINFO_SYMLINK, "amd64").ok, false);
  assert.strictEqual(M.validateZipInfoList(ZIPINFO_TRAVERSAL, "amd64").ok, false);
  assert.strictEqual(M.validateZipInfoList(ZIPINFO_BACKSLASH, "amd64").ok, false);
  assert.strictEqual(M.validateZipInfoList("unexpected garbage line", "amd64").ok, false);
});

// Finding 4: checksum mismatch aborts.
test("checksum mismatch abort", () => {
  assert.strictEqual(M.verifyChecksum(M.BOOTSTRAP_SHA256 + "  archive.zip", M.BOOTSTRAP_SHA256), true);
  assert.strictEqual(M.verifyChecksum("b".repeat(64) + "  archive.zip", M.BOOTSTRAP_SHA256), false);
  assert.strictEqual(M.verifyChecksum("nonsense", M.BOOTSTRAP_SHA256), false);
  assert.strictEqual(M.verifyChecksum(M.BOOTSTRAP_SHA256 + "  archive.zip", "not-a-digest"), false);
});

// Finding 5: update-check six-hour throttle.
test("update-check six-hour throttle", () => {
  const WINDOW = 6 * 60 * 60 * 1000;
  const now = 1_800_000_000_000;
  assert.strictEqual(M.isUpdateCheckDue(false, now - WINDOW / 2, now), false);
  assert.strictEqual(M.isUpdateCheckDue(false, now - WINDOW, now), true);
  assert.strictEqual(M.isUpdateCheckDue(false, now - WINDOW - 1, now), true);
  assert.strictEqual(M.isUpdateCheckDue(false, 0, now), true);
});

test("explicit manual refresh bypasses throttle", () => {
  const now = 1_800_000_000_000;
  assert.strictEqual(M.isUpdateCheckDue(true, now - 1000, now), true);
  assert.strictEqual(M.isUpdateCheckDue(true, 0, now), true);
});

// ---- Display strings ----

test("statusTitle and statusSubtitle reflect SSH vs local states", () => {
  assert.strictEqual(M.statusTitle(M.STATUS_NOT_INSTALLED, "", false), "Not installed locally");
  assert.strictEqual(M.statusSubtitle(M.STATUS_NOT_INSTALLED, M.UPDATE_UNAVAILABLE, ""), "Play now over SSH or install for offline play");
  assert.strictEqual(M.statusTitle(M.STATUS_INSTALLING, "", false), "Installing Midnight Royale\u2026");
  assert.strictEqual(M.statusTitle(M.STATUS_INSTALLING, "", true), "Updating Midnight Royale\u2026");
  assert.strictEqual(M.statusTitle(M.STATUS_INSTALLED, "2.2.0", false), "Installed locally \u00b7 v2.2.0");
  assert.strictEqual(M.statusSubtitle(M.STATUS_INSTALLED, M.UPDATE_AVAILABLE, "2.3.0"), "Update available \u00b7 v2.3.0");
  assert.strictEqual(M.statusSubtitle(M.STATUS_INSTALLED, M.UPDATE_CURRENT, "2.2.0"), "Up to date");
});

// ---- Full SemVer 2.0.0 validation (finding: markup-like version suffixes) ----

test("valid full SemVer: normal releases", () => {
  for (const v of ["1.0.9", "2.2.0", "0.0.0", "10.20.30"]) {
    assert.strictEqual(M.validSemver(v), true, v);
  }
});

test("valid full SemVer: prerelease", () => {
  for (const v of ["2.2.0-rc.1", "2.2.0-alpha", "2.2.0-alpha.1", "1.0.0-x.7.z.92", "1.0.0-0.3.7"]) {
    assert.strictEqual(M.validSemver(v), true, v);
  }
});

test("valid full SemVer: build metadata", () => {
  for (const v of ["2.2.0+build.42", "1.0.0+20130313144700", "1.0.0+exp.sha.5114f85"]) {
    assert.strictEqual(M.validSemver(v), true, v);
  }
});

test("valid full SemVer: prerelease + build metadata", () => {
  assert.strictEqual(M.validSemver("2.2.0-rc.1+build.42"), true);
  assert.strictEqual(M.validSemver("1.0.0-alpha+001"), true);
});

test("invalid full SemVer: malformed numeric core", () => {
  for (const v of ["1.0", "1", "1.0.0.1", "1..0", ".1.0", "1.0."]) {
    assert.strictEqual(M.validSemver(v), false, JSON.stringify(v));
  }
});

test("invalid full SemVer: leading zeroes", () => {
  for (const v of ["01.0.0", "1.01.0", "1.0.01", "1.0.0-01"]) {
    assert.strictEqual(M.validSemver(v), false, JSON.stringify(v));
  }
});

test("invalid full SemVer: empty prerelease/build identifiers", () => {
  for (const v of ["1.0.0-", "1.0.0+", "1.0.0-rc..1", "1.0.0+build..1"]) {
    assert.strictEqual(M.validSemver(v), false, JSON.stringify(v));
  }
});

test("invalid full SemVer: whitespace / newlines", () => {
  for (const v of ["2.2.0 ", " 2.2.0", "2.2.0\n", "2.2.0\r\n", "2.2.0\t", "2.2.0 extra"]) {
    assert.strictEqual(M.validSemver(v), false, JSON.stringify(v));
  }
});

test("invalid full SemVer: HTML/XML/markup and quotes", () => {
  for (const v of ["1.0.0<script>", "1.0.0-<b>x</b>", "1.0.0+<img>", '1.0.0"><b>x</b>', "2.2.1-<b>owned</b>", "1.0.0-rc.1+<img src=x>"]) {
    assert.strictEqual(M.validSemver(v), false, JSON.stringify(v));
  }
});

test("parseStableJson rejects markup-like version payloads", () => {
  const a = JSON.stringify({ app_id: "midnight-royale", channel: "stable", status: "published", version: "2.2.1-<b>owned</b>" });
  assert.strictEqual(M.parseStableJson(a), null);
  const b = JSON.stringify({ app_id: "midnight-royale", channel: "stable", status: "published", version: "2.2.1+<img>" });
  assert.strictEqual(M.parseStableJson(b), null);
  const c = JSON.stringify({ app_id: "midnight-royale", channel: "stable", status: "published", version: '2.2.1"><b>x</b>' });
  assert.strictEqual(M.parseStableJson(c), null);
});

test("version comparison still works for valid prerelease/build", () => {
  assert.strictEqual(M.compareVersions("2.1.1", "2.2.0"), -1);
  assert.strictEqual(M.compareVersions("2.2.0-rc.1", "2.2.0"), -1);
  assert.strictEqual(M.compareVersions("2.2.0+build", "2.2.0"), 0);
  assert.strictEqual(M.compareVersions("2.2.0-rc.1+build.42", "2.2.0"), -1);
});

console.log("\nAll " + passed + " Model.js tests passed.");

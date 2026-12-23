import QtQuick
import Quickshell
import Quickshell.Io
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// Details panel for the Midnight Royale bar widget. Lets the user choose
// between playing immediately over SSH (`ssh play.0xnorin.app`, zero local
// installation, OpenSSH host key checks preserved) or downloading, verifying
// (SHA-256 against the source-pinned release), and installing the official
// Linux binary into ~/.local/bin for offline play and persistent local saves.
// Installation requires no elevated privileges, uses fixed-argv Process calls
// (no shell), and never touches system directories.
Panel {
  id: root
  moduleName: "app.0xnorin.midnight-royale"
  ipcTarget: "app.0xnorin.midnight-royale"
  manageIpc: false

  property var anchorItem: null
  property var hostWidget: null
  readonly property var barIdentity: hostWidget || root

  // ---- Status ----
  property string statusKey: Model.STATUS_CHECKING
  property string updateState: Model.UPDATE_UNAVAILABLE
  property string installedVersion: ""
  property string installedBinaryPath: ""
  property string latestVersion: ""
  property string installError: ""
  property bool isUpdating: false

  // ---- Update-check throttle (per shell session, in-memory) ----
  property real _lastUpdateCheckEpochMs: 0
  property bool _pendingForceUpdate: false

  // ---- Install pipeline state ----
  property string _homeDir: ""
  property string _installTmpdir: ""
  property string _installArch: ""
  property string _archiveTool: ""
  property var _installArtifact: null

  readonly property color contentForeground: bar ? bar.foreground : Commons.Color.foreground
  readonly property string contentFontFamily: bar ? bar.fontFamily : Style.font.family

  readonly property string titleText: Model.statusTitle(statusKey, installedVersion, isUpdating)
  readonly property string subtitleText: Model.statusSubtitle(statusKey, updateState, latestVersion)

  readonly property bool notInstalled: statusKey === Model.STATUS_NOT_INSTALLED
  readonly property bool installing: statusKey === Model.STATUS_INSTALLING
  readonly property bool anyInstalled: statusKey === Model.STATUS_INSTALLED || statusKey === Model.STATUS_INSTALLED_UNPARSED
  readonly property bool canPinnedUpdate: statusKey === Model.STATUS_INSTALLED && Model.canInstallPinnedUpdate(installedVersion)
  readonly property bool showRetry: statusKey === Model.STATUS_INSTALLED && updateState === Model.UPDATE_UNAVAILABLE

  function open() {
    if (!installing) refresh(false)
    root.controller.show()
  }

  function close() { root.controller.hide() }

  function toggle() { root.opened ? root.close() : root.open() }

  function switchPanel(direction) {
    if (root.bar && typeof root.bar.switchPanelFrom === "function")
      return root.bar.switchPanelFrom(root.barIdentity, direction)
    return false
  }

  // Re-run local detection, then (unless fresh) the display-only update check.
  // Called on open (force=false), Retry (force=true) and after a successful
  // install. Prefers ~/.local/bin/midnight-royale via `test -x`, falling back
  // to `which midnight-royale` (no shell invoked).
  function refresh(force) {
    statusKey = Model.STATUS_CHECKING
    installedVersion = ""
    installedBinaryPath = ""
    installError = ""
    isUpdating = false
    _pendingForceUpdate = !!force
    if (_homeDir !== "") {
      localBinProcess.command = ["test", "-x", _homeDir + "/.local/bin/" + Model.BOOTSTRAP_EXECUTABLE]
      localBinProcess.running = true
    } else {
      whichProcess.command = ["which", Model.BOOTSTRAP_EXECUTABLE]
      whichProcess.running = true
    }
  }

  // ---- Actions ----

  // Launch the local offline game binary in the user's configured terminal.
  // Fixed argv vector — no shell, no interpolation. Verified against xdg-terminal-exec 4.0.4.
  function playLocal() {
    var bin = installedBinaryPath !== "" ? installedBinaryPath : Model.BOOTSTRAP_EXECUTABLE
    Quickshell.execDetached(["uwsm-app", "--", "xdg-terminal-exec", "--app-id=app.0xnorin.midnight-royale", "--title=Midnight Royale", "--", bin])
    root.close()
  }

  // Play immediately over SSH without installing anything locally.
  // Fixed argv vector — no shell, no interpolation, OpenSSH host key checks preserved.
  function playSsh() {
    Quickshell.execDetached(["uwsm-app", "--", "xdg-terminal-exec", "--app-id=app.0xnorin.midnight-royale", "--title=Midnight Royale (SSH)", "--", "ssh", Model.SSH_HOST])
    root.close()
  }

  function openWebsite() { Qt.openUrlExternally(Model.WEBSITE_URL) }

  // Install or upgrade to the pinned, reviewed Linux release in ~/.local/bin.
  // The artifact URL, archive layout and SHA-256 come strictly from Model.js
  // constants, never from remote metadata. Every step runs as a fixed argv
  // Process — no shell, no interpolation of remote or user-controlled values.
  function installOrUpdate(updating) {
    installError = ""
    isUpdating = !!updating
    statusKey = Model.STATUS_INSTALLING
    if (_homeDir === "") {
      _installFail("Could not determine the home directory.")
      return
    }
    _installTmpdir = ""
    _installArch = ""
    _archiveTool = ""
    _installArtifact = null
    installArchProcess.command = ["uname", "-m"]
    installArchProcess.running = true
  }

  function _installFail(message) {
    installError = message
    if (isUpdating && installedVersion !== "") {
      statusKey = Model.STATUS_INSTALLED
    } else if (isUpdating) {
      statusKey = Model.STATUS_INSTALLED_UNPARSED
    } else {
      statusKey = Model.STATUS_NOT_INSTALLED
    }
    isUpdating = false
    _cleanupInstallTmp()
  }

  function _cleanupInstallTmp() {
    if (_installTmpdir !== "") {
      installCleanupProcess.command = ["rm", "-rf", "--", _installTmpdir]
      installCleanupProcess.running = true
      _installTmpdir = ""
    }
  }

  // Capture $HOME once for the session so the install destination can be built
  // without shell expansion.
  Component.onCompleted: homeProcess.running = true

  Process {
    id: homeProcess
    command: ["printenv", "HOME"]
    running: false
    stdout: StdioCollector { id: homeStdout; waitForEnd: true; onStreamFinished: root._homeDir = String(text || "").trim() }
    stderr: StdioCollector { id: homeStderr; waitForEnd: true }
  }

  // ---- Detection step 1a: check ~/.local/bin/midnight-royale ----
  Process {
    id: localBinProcess
    command: []
    running: false
    stdout: StdioCollector { id: localBinStdout; waitForEnd: true }
    stderr: StdioCollector { id: localBinStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode === 0) {
        var localPath = root._homeDir + "/.local/bin/" + Model.BOOTSTRAP_EXECUTABLE
        installedBinaryPath = localPath
        versionProcess.command = [localPath, "--version"]
        versionProcess.running = true
        return
      }
      whichProcess.command = ["which", Model.BOOTSTRAP_EXECUTABLE]
      whichProcess.running = true
    }
  }

  // ---- Detection step 1b: fallback to PATH via `which midnight-royale` ----
  property string _whichStdout: ""

  Process {
    id: whichProcess
    command: []
    running: false
    stdout: StdioCollector { id: whichStdout; waitForEnd: true; onStreamFinished: root._whichStdout = text }
    stderr: StdioCollector { id: whichStderr; waitForEnd: true }
    onExited: function(exitCode) {
      var bin = String(root._whichStdout || whichStdout.text || "").trim()
      if (exitCode !== 0 || bin === "" || bin[0] !== "/") {
        statusKey = Model.STATUS_NOT_INSTALLED
        return
      }
      installedBinaryPath = bin
      versionProcess.command = [bin, "--version"]
      versionProcess.running = true
    }
  }

  // ---- Detection step 2: midnight-royale --version ----
  property string _versionStdout: ""

  Process {
    id: versionProcess
    command: []
    running: false
    stdout: StdioCollector { id: versionStdout; waitForEnd: true; onStreamFinished: root._versionStdout = text }
    stderr: StdioCollector { id: versionStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        // Binary exists, but --version failed: installed, version unknown.
        statusKey = Model.STATUS_INSTALLED_UNPARSED
        return
      }
      var parsed = Model.parseVersion(String(root._versionStdout || versionStdout.text || ""))
      if (parsed === null) {
        statusKey = Model.STATUS_INSTALLED_UNPARSED
        return
      }
      installedVersion = parsed
      statusKey = Model.STATUS_INSTALLED
      var forced = _pendingForceUpdate
      _pendingForceUpdate = false
      if (Model.isUpdateCheckDue(forced, _lastUpdateCheckEpochMs, Date.now())) {
        _lastUpdateCheckEpochMs = Date.now()
        checkUpdates()
      }
    }
  }

  // ---- Update check: public stable release record (display-only) ----
  property string _updateOutput: ""

  function checkUpdates() {
    updateState = Model.UPDATE_UNAVAILABLE
    updateProcess.command = ["curl", "-fsS", "--proto", "=https", "--max-time", "5", "--max-filesize", String(Model.METADATA_MAX_BYTES), Model.UPDATE_METADATA_URL]
    updateProcess.running = true
  }

  Process {
    id: updateProcess
    command: []
    running: false
    stdout: StdioCollector { id: updateStdout; waitForEnd: true; onStreamFinished: root._updateOutput = text }
    stderr: StdioCollector { id: updateStderr; waitForEnd: true }
    onExited: function(exitCode) {
      // Any failure lands here as "unavailable" — never a crash, never a
      // false update notification, never a block on launching the game.
      if (exitCode !== 0) {
        updateState = Model.UPDATE_UNAVAILABLE
        return
      }
      var meta = Model.parseStableJson(String(root._updateOutput || updateStdout.text || ""))
      if (meta === null) {
        updateState = Model.UPDATE_UNAVAILABLE
        return
      }
      latestVersion = meta.version
      updateState = Model.compareVersions(installedVersion, meta.version) < 0
        ? Model.UPDATE_AVAILABLE
        : Model.UPDATE_CURRENT
    }
  }

  // ---- Install pipeline (100% fixed argv, zero shell) ----
  // uname -m -> probe bsdtar/unzip -> mktemp -d -> curl (HTTPS, no redirects)
  // -> sha256sum -> list & validate archive -> extract single executable
  // -> find regular file check -> self-check --version -> install to ~/.local/bin.

  Process {
    id: installArchProcess
    command: []
    running: false
    stdout: StdioCollector { id: installArchStdout; waitForEnd: true }
    stderr: StdioCollector { id: installArchStderr; waitForEnd: true }
    onExited: function(exitCode) {
      var arch = exitCode === 0 ? Model.normalizeLinuxArch(String(installArchStdout.text || "")) : null
      var artifact = arch !== null ? Model.getBootstrapArtifact(arch) : null
      if (artifact === null) {
        root._installFail("Unsupported Linux architecture.")
        return
      }
      if (!Model.isAllowedHost(artifact.url)) {
        root._installFail("Bootstrap URL is not on an allowed host.")
        return
      }
      root._installArch = arch
      root._installArtifact = artifact
      installToolBsdtarProcess.command = ["which", "bsdtar"]
      installToolBsdtarProcess.running = true
    }
  }

  Process {
    id: installToolBsdtarProcess
    command: []
    running: false
    stdout: StdioCollector { id: installToolBsdtarStdout; waitForEnd: true }
    stderr: StdioCollector { id: installToolBsdtarStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode === 0) {
        root._archiveTool = "bsdtar"
        installMktempProcess.command = ["mktemp", "-d"]
        installMktempProcess.running = true
        return
      }
      installToolUnzipProcess.command = ["which", "unzip"]
      installToolUnzipProcess.running = true
    }
  }

  Process {
    id: installToolUnzipProcess
    command: []
    running: false
    stdout: StdioCollector { id: installToolUnzipStdout; waitForEnd: true }
    stderr: StdioCollector { id: installToolUnzipStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail("Install requires bsdtar or unzip.")
        return
      }
      root._archiveTool = "unzip"
      installMktempProcess.command = ["mktemp", "-d"]
      installMktempProcess.running = true
    }
  }

  Process {
    id: installMktempProcess
    command: []
    running: false
    stdout: StdioCollector { id: installMktempStdout; waitForEnd: true }
    stderr: StdioCollector { id: installMktempStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail("Could not create a temporary directory.")
        return
      }
      var dir = String(installMktempStdout.text || "").trim()
      // mktemp -d returns an absolute, unique path; require it before use.
      if (dir === "" || dir[0] !== "/") {
        root._installFail("Invalid temporary directory.")
        return
      }
      root._installTmpdir = dir
      installDownloadProcess.command = ["curl", "-fsS", "--proto", "=https", "--max-time", "180", "--max-filesize", "20000000", "-o", dir + "/archive.zip", root._installArtifact.url]
      installDownloadProcess.running = true
    }
  }

  Process {
    id: installDownloadProcess
    command: []
    running: false
    stdout: StdioCollector { id: installDownloadStdout; waitForEnd: true }
    stderr: StdioCollector { id: installDownloadStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail("Download failed.")
        return
      }
      installVerifyProcess.command = ["sha256sum", root._installTmpdir + "/archive.zip"]
      installVerifyProcess.running = true
    }
  }

  Process {
    id: installVerifyProcess
    command: []
    running: false
    stdout: StdioCollector { id: installVerifyStdout; waitForEnd: true }
    stderr: StdioCollector { id: installVerifyStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail("Could not verify the download.")
        return
      }
      if (!Model.verifyChecksum(String(installVerifyStdout.text || ""), root._installArtifact.sha256)) {
        root._installFail("Checksum mismatch; install aborted.")
        return
      }
      if (root._archiveTool === "bsdtar") {
        installListProcess.command = ["bsdtar", "-tvf", root._installTmpdir + "/archive.zip"]
      } else {
        installListProcess.command = ["unzip", "-Z", root._installTmpdir + "/archive.zip"]
      }
      installListProcess.running = true
    }
  }

  Process {
    id: installListProcess
    command: []
    running: false
    stdout: StdioCollector { id: installListStdout; waitForEnd: true }
    stderr: StdioCollector { id: installListStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail("Could not inspect the archive.")
        return
      }
      var listing = String(installListStdout.text || "")
      var verdict = root._archiveTool === "bsdtar"
        ? Model.validateTarList(listing, root._installArch)
        : Model.validateZipInfoList(listing, root._installArch)
      if (!verdict.ok) {
        root._installFail("Unsafe archive: " + verdict.reason)
        return
      }
      if (root._archiveTool === "bsdtar") {
        installExtractProcess.command = ["bsdtar", "--no-same-owner", "--no-same-permissions", "-xf", root._installTmpdir + "/archive.zip", "-C", root._installTmpdir, root._installArtifact.executableMember]
      } else {
        installExtractProcess.command = ["unzip", "-q", "-j", "-o", root._installTmpdir + "/archive.zip", root._installArtifact.executableMember, "-d", root._installTmpdir]
      }
      installExtractProcess.running = true
    }
  }

  Process {
    id: installExtractProcess
    command: []
    running: false
    stdout: StdioCollector { id: installExtractStdout; waitForEnd: true }
    stderr: StdioCollector { id: installExtractStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail("Extraction failed.")
        return
      }
      var searchDir = root._archiveTool === "bsdtar"
        ? (root._installTmpdir + "/" + root._installArtifact.dir)
        : root._installTmpdir
      installCheckProcess.command = ["find", searchDir, "-maxdepth", "1", "-type", "f", "-name", Model.BOOTSTRAP_EXECUTABLE, "-print"]
      installCheckProcess.running = true
    }
  }

  Process {
    id: installCheckProcess
    command: []
    running: false
    stdout: StdioCollector { id: installCheckStdout; waitForEnd: true }
    stderr: StdioCollector { id: installCheckStderr; waitForEnd: true }
    onExited: function(exitCode) {
      var expected = root._archiveTool === "bsdtar"
        ? (root._installTmpdir + "/" + root._installArtifact.executableMember)
        : (root._installTmpdir + "/" + Model.BOOTSTRAP_EXECUTABLE)
      var found = String(installCheckStdout.text || "").trim()
      // `find -type f` matches only a regular file (never a symlink), so this
      // independently confirms the extracted source exists and is a plain file.
      if (exitCode !== 0 || found !== expected) {
        root._installFail("Extracted executable is not the expected regular file.")
        return
      }
      installStageProcess.command = ["install", "-m", "755", expected, root._installTmpdir + "/verify-bin"]
      installStageProcess.running = true
    }
  }

  Process {
    id: installStageProcess
    command: []
    running: false
    stdout: StdioCollector { id: installStageStdout; waitForEnd: true }
    stderr: StdioCollector { id: installStageStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail("Could not stage binary for verification.")
        return
      }
      installSelfCheckProcess.command = [root._installTmpdir + "/verify-bin", "--version"]
      installSelfCheckProcess.running = true
    }
  }

  Process {
    id: installSelfCheckProcess
    command: []
    running: false
    stdout: StdioCollector { id: installSelfCheckStdout; waitForEnd: true }
    stderr: StdioCollector { id: installSelfCheckStderr; waitForEnd: true }
    onExited: function(exitCode) {
      var parsed = exitCode === 0 ? Model.parseVersion(String(installSelfCheckStdout.text || "")) : null
      if (parsed !== Model.BOOTSTRAP_VERSION) {
        root._installFail("Staged binary failed version self-check.")
        return
      }
      installInstallProcess.command = ["install", "-D", "-m", "755", root._installTmpdir + "/verify-bin", root._homeDir + "/.local/bin/" + Model.BOOTSTRAP_EXECUTABLE]
      installInstallProcess.running = true
    }
  }

  Process {
    id: installInstallProcess
    command: []
    running: false
    stdout: StdioCollector { id: installInstallStdout; waitForEnd: true }
    stderr: StdioCollector { id: installInstallStderr; waitForEnd: true }
    onExited: function(exitCode) {
      if (exitCode !== 0) {
        root._installFail(root.isUpdating ? "Update failed." : "Install failed.")
        return
      }
      // The pinned release was just installed; record it as current until the
      // next scheduled display-only check.
      updateState = Model.UPDATE_CURRENT
      latestVersion = Model.BOOTSTRAP_VERSION
      _cleanupInstallTmp()
      // Re-detect so the panel flips cleanly to the installed state.
      root.refresh(false)
    }
  }

  Process {
    id: installCleanupProcess
    command: []
    running: false
    // No collectors: `rm -rf` produces no output. The path being removed is
    // always a unique directory created by `mktemp -d` earlier in this
    // pipeline, never a predictable shared path.
  }

  // ---- Rendering ----

  KeyboardPanel {
    id: panel
    anchorItem: root.anchorItem
    owner: root.barIdentity
    bar: root.bar
    open: root.opened
    centerOnBar: true
    focusTarget: keyCatcher
    contentWidth: panel.fittedContentWidth(Style.space(320))
    contentHeight: panel.fittedContentHeight(content.implicitHeight)

    PanelKeyCatcher {
      id: keyCatcher
      anchors.fill: parent
      onCloseRequested: root.close()
      onTabRequested: function(direction) { root.switchPanel(direction) }

      Column {
        id: content
        width: parent.width
        spacing: Style.space(8)

        Text {
          width: parent.width
          text: "\u2660 MIDNIGHT ROYALE"
          color: root.contentForeground
          font.family: root.contentFontFamily
          font.pixelSize: Style.font.subtitle
          font.bold: true
          font.letterSpacing: 1
          textFormat: Text.PlainText
        }

        Text {
          width: parent.width
          text: "Retro five-card draw after dark"
          textFormat: Text.PlainText
          color: Qt.darker(root.contentForeground, 1.5)
          font.family: root.contentFontFamily
          font.pixelSize: Style.font.bodySmall
          wrapMode: Text.WordWrap
        }

        Text {
          width: parent.width
          topPadding: Style.space(6)
          text: root.titleText
          textFormat: Text.PlainText
          color: root.contentForeground
          font.family: root.contentFontFamily
          font.pixelSize: Style.font.body
          font.bold: true
          wrapMode: Text.WordWrap
        }

        Text {
          width: parent.width
          visible: root.subtitleText !== ""
          text: root.subtitleText
          textFormat: Text.PlainText
          color: Qt.darker(root.contentForeground, 1.3)
          font.family: root.contentFontFamily
          font.pixelSize: Style.font.bodySmall
          wrapMode: Text.WordWrap
        }

        Text {
          width: parent.width
          visible: root.installError !== "" && !root.installing
          text: root.installError
          textFormat: Text.PlainText
          color: Commons.Color.urgent
          font.family: root.contentFontFamily
          font.pixelSize: Style.font.bodySmall
          wrapMode: Text.WordWrap
        }

        component ActionButton: Button {
          width: content.width
          leftAlign: true
          bordered: true
          foreground: root.contentForeground
          accent: Commons.Color.accent
          fontFamily: root.contentFontFamily
        }

        ActionButton {
          visible: root.anyInstalled
          text: "PLAY (LOCAL)"
          tooltipText: "Launch the local offline Midnight Royale binary"
          onClicked: root.playLocal()
        }

        ActionButton {
          text: "PLAY OVER SSH"
          tooltipText: "Play instantly via " + Model.SSH_COMMAND + " (no local install)"
          onClicked: root.playSsh()
        }

        ActionButton {
          visible: root.notInstalled
          text: "DOWNLOAD & INSTALL"
          tooltipText: "Download and install v" + Model.BOOTSTRAP_VERSION + " locally to ~/.local/bin for offline play & saves"
          onClicked: root.installOrUpdate(false)
        }

        ActionButton {
          visible: root.canPinnedUpdate
          text: "UPDATE TO v" + Model.BOOTSTRAP_VERSION
          tooltipText: "Install pinned Midnight Royale v" + Model.BOOTSTRAP_VERSION + " locally (saves are kept)"
          onClicked: root.installOrUpdate(true)
        }

        ActionButton {
          visible: root.showRetry
          text: "RETRY"
          tooltipText: "Check for updates again"
          onClicked: root.refresh(true)
        }

        ActionButton {
          text: "WEBSITE"
          tooltipText: "Open the Midnight Royale website"
          onClicked: root.openWebsite()
        }
      }
    }
  }
}

// @effect-diagnostics nodeBuiltinImport:off - Runs the generated launch script in a real shell.
import * as NodeChildProcess from "node:child_process";

import { assert, describe, it } from "@effect/vitest";

import { SshCommandError } from "./errors.ts";
import { buildRemoteLaunchScript } from "./tunnel.ts";
import {
  buildWindowsRemoteLaunchScript,
  isWindowsRemoteShellError,
  WINDOWS_POSIX_SHELL_SENTINEL,
} from "./windowsRemote.ts";

describe("windowsRemote", () => {
  it("recognizes Windows POSIX shell sentinel and cmd/PowerShell errors", () => {
    const makeError = (stderr: string, exitCode = 125) =>
      new SshCommandError({
        message: "SSH command failed",
        command: ["ssh", "win-home"],
        exitCode,
        stdout: "",
        stderr,
      });

    assert.isTrue(isWindowsRemoteShellError(makeError(`${WINDOWS_POSIX_SHELL_SENTINEL}\n`, 125)));
    assert.isTrue(
      isWindowsRemoteShellError(
        makeError("'sh' is not recognized as an internal or external command", 1),
      ),
    );
    assert.isTrue(
      isWindowsRemoteShellError(makeError("'sh' 不是内部或外部命令，也不是可运行的程序", 1)),
    );
    assert.isFalse(isWindowsRemoteShellError(makeError("Permission denied (publickey).", 255)));
    assert.isFalse(isWindowsRemoteShellError(makeError(`${WINDOWS_POSIX_SHELL_SENTINEL}\n`, 0)));
  });

  it("rejects Windows POSIX shells immediately in buildRemoteLaunchScript", () => {
    const script = buildRemoteLaunchScript({ archiveVersion: "0.1.14-nightly.20261129.9003" });
    const result = NodeChildProcess.spawnSync("/bin/sh", ["-s", "--", "deadbeef"], {
      input: script,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", OS: "Windows_NT" },
      timeout: 5_000,
    });
    assert.equal(result.status, 125);
    assert.include(result.stderr, WINDOWS_POSIX_SHELL_SENTINEL);
  });

  it("launches detached via Win32_Process.Create with Start-Process fallback", () => {
    const script = buildWindowsRemoteLaunchScript({
      stateKey: "1108fdfa75a5d760",
      launcherId: null,
      runner: { archiveVersion: "0.1.14-nightly.20261129.9003" },
      defaultRemotePort: 3773,
      remotePortScanWindow: 200,
      readyTimeoutMs: 60_000,
      reuseReadyTimeoutMs: 2_000,
      readyProbeTimeoutMs: 1_000,
      archiveChecksumsSeconds: 30,
      archiveDownloadSeconds: 180,
      archiveLockWaitSeconds: 60,
      launchLockWaitSeconds: 60,
      updateMarkerFile: "desktop-update-in-progress.json",
      updateTtlMs: 300_000,
      runtimeRecordWaitSeconds: 10,
    });
    assert.include(script, "Invoke-CimMethod -ClassName Win32_Process -MethodName Create");
    assert.include(script, "Win32_ProcessStartup");
    assert.include(script, "Start-Process -FilePath $t3Exe");
  });
});

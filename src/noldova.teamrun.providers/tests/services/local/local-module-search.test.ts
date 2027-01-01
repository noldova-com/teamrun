/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { text } from "node:stream/consumers";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";

import { LocalShell } from "../../../src/services/local/local-shell.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class LocalModuleSearchTests {
  @TestMethod
  public async waitsForPowerShellToSaveOnlyWhenTheSearchWasSlowAsync(): Promise<void> {
    if (process.platform !== "win32")
      return;
    using directory = new TemporaryDirectory();
    const told = `${LocalShell.moduleSearch.replace("Start-Sleep -Seconds 15", "'waits'")}; [string][Diagnostics.Process]::GetCurrentProcess().PriorityClass`;

    const [quick, slow] = await Promise.all(["-ge 3600", "-ge 0"].map(t => told.replace("-ge 2", t)).map(t => LocalModuleSearchTests.runAsync(t, directory.path)));

    Assert.areEqual("Idle", quick);
    Assert.areEqual("waits Idle", slow);
  }

  private static async runAsync(command: string, folder: string): Promise<string> {
    const kept = Object.entries(process.env).filter(([name]) => name.toLowerCase() !== "psmodulepath");
    const started = LocalShell.commandOf(command, "win32");
    const shell = spawn(started.executable, [...started.arguments], { cwd: tmpdir(), env: { ...Object.fromEntries(kept), PSModulePath: folder }, windowsHide: true });
    shell.stdin.end();
    const [output, errors] = await Promise.all([text(shell.stdout), text(shell.stderr), once(shell, "close")]);
    return `${output}${errors}`.trim().replaceAll(/\s+/gu, " ");
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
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

    const [quick, slow] = await LocalModuleSearchTests.settleAsync(["-ge 3600", "-ge 0"]
      .map(t => LocalModuleSearchTests.runAsync(told.replace("-ge 2", t), directory.path)));

    Assert.areEqual("Idle", quick);
    Assert.areEqual("waits Idle", slow);
  }

  private static async runAsync(command: string, folder: string): Promise<string> {
    const kept = Object.entries(process.env).filter(([name]) => name.toLowerCase() !== "psmodulepath");
    const started = LocalShell.commandOf(command, "win32");
    const shell = spawn(started.executable, [...started.arguments], { cwd: tmpdir(), env: { ...Object.fromEntries(kept), PSModulePath: folder }, windowsHide: true });
    const failures: Error[] = [];
    const ended = new Promise<string>((resolve, reject) => shell.once("error", t => failures.push(t))
      .once("close", () => failures.length === 0 ? resolve(String.empty) : reject(failures[0])));
    shell.stdin.end();
    const outputs = await LocalModuleSearchTests.settleAsync([ended, text(shell.stdout), text(shell.stderr)]);
    return outputs.join(String.empty).trim().replaceAll(/\s+/gu, " ");
  }

  private static async settleAsync(work: readonly Promise<string>[]): Promise<readonly string[]> {
    await Promise.allSettled(work);
    return Promise.all(work);
  }
}

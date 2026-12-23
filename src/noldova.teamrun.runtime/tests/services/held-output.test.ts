/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataDirectory, OwnershipLock, ProcessSupervisor, ShellDatabase, ShellMigrations } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CommandRunner, ProcessCommand } from "@noldova/teamrun.providers";
import { RuntimeProcessStarter } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingOutput } from "../fixtures/recording-output.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";
import { TemporaryDirectory } from "../fixtures/temporary-directory.fixture.js";

@TestClass
export class HeldOutputTests {
  private static readonly LENGTH: number = 3_000_000;

  @TestMethod
  @TestData(0, false)
  @TestData(0, true)
  @TestData(3, false)
  @TestData(3, true)
  public async givesAProgramsWholeResultOnceItEndsWhileAProgramItLeftHoldsItsOutputAsync(code: number, isDetached: boolean): Promise<void> {
    using directory = new TemporaryDirectory();
    using shellFolder = new TemporaryDirectory();
    using lock = OwnershipLock.acquire(new DataDirectory(shellFolder.path));
    using shell = await ShellDatabase.openAsync(lock, ShellMigrations.all, new Date(), new RecordingOutput());
    using database = new MemoryModuleDatabase();
    const supervisor = ProcessSupervisor.create(shell, process.platform, process.env, new RecordingOutput());
    const context = new RecordingPartContext(directory.path, database, directory.path);
    context.startProcess = request => supervisor.startAsync("teamrun", request);
    const script = `const { spawn } = require("node:child_process");
      const holder = spawn(process.execPath, ["-e", "setTimeout(() => undefined, 90000)"], { detached: ${String(isDetached)},
        stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
      holder.unref();
      holder.once("spawn", () => {
        process.exitCode = ${String(code)};
        process.stdout.write(holder.pid + " " + "x".repeat(${String(HeldOutputTests.LENGTH)}) + " END");
      });`;
    try {
      const result = await new CommandRunner(new RuntimeProcessStarter(context, directory.path, process.platform), 2 * HeldOutputTests.LENGTH)
        .run(new ProcessCommand(process.execPath, ["-e", script]), process.env, null);
      const [holder, body, end] = result.stdout.split(" ");
      const wasHeld = HeldOutputTests.end(Number(holder));

      Assert.areEqual(JSON.stringify([code, HeldOutputTests.LENGTH, "END"]), JSON.stringify([result.exitCode, body?.length, end]));
      Assert.isTrue(code !== 0 || wasHeld || process.platform === "win32", "The program left behind had ended before the result came.");
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  private static end(processId: number): boolean {
    try {
      return process.kill(processId);
    }
    catch {
      return false;
    }
  }
}

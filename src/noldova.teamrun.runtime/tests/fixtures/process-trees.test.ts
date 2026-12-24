/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProcessRequest, ProcessSupervisor, ProgramNotFoundException } from "@noldova/desktop.runtime";

import { OpenShellDatabase } from "./open-shell-database.fixture.js";
import { ProcessTrees } from "./process-trees.fixture.js";
import { RecordingOutput } from "./recording-output.fixture.js";
import { TemporaryDirectory } from "./temporary-directory.fixture.js";

@TestClass
export class ProcessTreesTests {
  @TestMethod
  public async givesTheIdsACommandWroteAndGoesOnUntilItsProcessesEnded(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    const supervisor = ProcessTreesTests.supervisorOf(shell);
    const file = join(directory.path, "tree.pids");
    try {
      const trees = new ProcessTrees(supervisor);
      const program = await trees.startAsync(ProcessTreesTests.requestOf(directory, process.execPath,
        `require("node:fs").writeFileSync(${JSON.stringify(file)}, [process.pid, process.pid, process.pid].join(" ")); setTimeout(() => undefined, 60000);`));

      const pids = await trees.startedAsync(file);
      const wasRunning = pids.every(t => ProcessTrees.isRunning(t));
      const ending = ProcessTrees.endedAsync(pids);
      await supervisor.stopAllAsync();

      Assert.areEqual(JSON.stringify([program.processId, program.processId, program.processId]), JSON.stringify(pids));
      Assert.isTrue(wasRunning);
      Assert.areEqual(0, (await ending).length);
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async failsAtOnceWithTheExitCodeAndTheErrorsOfACommandThatEndedBeforeItWroteItsIds(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    const supervisor = ProcessTreesTests.supervisorOf(shell);
    const file = join(directory.path, "tree.pids");
    writeFileSync(file, "1");
    try {
      const trees = new ProcessTrees(supervisor);
      const program = await trees.startAsync(ProcessTreesTests.requestOf(directory, process.execPath, "console.error('no room'); process.exitCode = 3;"));

      const error = await Assert.throwsAsync(() => trees.startedAsync(file), Error);

      Assert.areEqual(`The process tree did not write ${file}. The program ended with ${JSON.stringify(await program.exited)}. Its errors: no room`, error.message);
      Assert.isTrue(error.message.includes("3"), error.message);
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async failsAtOnceWhenTheCommandCannotStartAndWaitsForTheNextOneThatDoes(): Promise<void> {
    using directory = new TemporaryDirectory();
    await using shell = await OpenShellDatabase.openAsync();
    const supervisor = ProcessTreesTests.supervisorOf(shell);
    const file = join(directory.path, "tree.pids");
    try {
      const trees = new ProcessTrees(supervisor);
      await Assert.throwsAsync(() => trees.startAsync(ProcessTreesTests.requestOf(directory, "teamrun-missing-program", String.empty)), ProgramNotFoundException);

      const error = await Assert.throwsAsync(() => trees.startedAsync(file), Error);

      Assert.isTrue(error.message.startsWith(`The process tree did not write ${file}. The program could not start: `), error.message);

      const script = `require("node:fs").writeFileSync(${JSON.stringify(file)}, [process.pid, process.pid, process.pid].join(" ")); setTimeout(() => undefined, 60000);`;
      const program = await trees.startAsync(ProcessTreesTests.requestOf(directory, process.execPath, script));

      Assert.areEqual(JSON.stringify([program.processId, program.processId, program.processId]), JSON.stringify(await trees.startedAsync(file)));
    }
    finally {
      await supervisor.stopAllAsync();
    }
  }

  @TestMethod
  public async namesTheProcessesThatStillRunWhenTheEndOfAFailedRunCutsTheWaitOff(): Promise<void> {
    const url = new URL("./process-trees.fixture.js", import.meta.url).href;
    const script = `import { ProcessTrees } from ${JSON.stringify(url)};
      void ProcessTrees.endedAsync([process.pid]);
      process.exit(1);`;
    const run = spawn(process.execPath, ["--input-type=module", "-e", script], { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let errors = String.empty;
    run.stderr.setEncoding("utf8").on("data", (text: string) => errors += text);

    const [code] = await once(run, "close");

    Assert.areEqual(1, code);
    Assert.areEqual(`A test still waited: The processes ${String(run.pid)} still ran.\n`, errors);
  }

  private static supervisorOf(shell: OpenShellDatabase): ProcessSupervisor {
    return ProcessSupervisor.create(shell.database, process.platform, process.env, new RecordingOutput());
  }

  private static requestOf(directory: TemporaryDirectory, program: string, script: string): ProcessRequest {
    return new ProcessRequest(program, ["-e", script], directory.path);
  }
}

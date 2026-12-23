/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { once } from "node:events";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CommandRunner, LeftGit, LeftProcess, NodeProcessStarter, ProcessCommand, ProcessTerminator, Resources } from "@noldova/teamrun.providers";

import { ListingCommandRunner } from "../../fixtures/listing-command-runner.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class LeftGitTests {
  private static readonly LAUNCHED: number = Date.parse("Tue Dec 22 10:00:00 2026");
  private static readonly LEFT: LeftProcess = new LeftProcess(500, LeftGitTests.LAUNCHED, LeftGitTests.LAUNCHED + 60_000);

  @TestMethod
  @TestData("linux")
  @TestData("darwin")
  public async asksOnlyTheGitProgramsOfTheExitedProcesssGroupToStopAndKillsNone(platform: string): Promise<void> {
    const runner = new ListingCommandRunner([[
      "    1     1 Tue Dec 22 09:00:00 2026 /sbin/init",
      "  501   500 Tue Dec 22 10:00:10 2026 git",
      "  502   500 Tue Dec 22 10:00:11 2026 /Library/Developer Tools/usr/libexec/git-core/git-remote-http",
      "  503   500 Tue Dec 22 10:00:12 2026 node",
      "  504   500 Tue Dec 22 10:00:12 2026 /opt/git/bin/gitk",
      "  505   505 Tue Dec 22 10:00:12 2026 git",
      ""
    ].join("\n")]);
    const asked: string[] = [];

    await new LeftGit(platform, runner, { PATH: "/bin" }, 1234, (processId, signal) => asked.push(`${processId} ${signal}`)).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual("501 SIGTERM,502 SIGTERM", asked.join(","));
    Assert.areEqual("1234", runner.timeouts.join(","));
    Assert.areEqual("ps -A -o pid=,pgid=,lstart=,comm=", runner.commands.map(t => [t.executable, ...t.arguments].join(" ")).join(","));
  }

  @TestMethod
  @TestData("  500   500 Tue Dec 22 10:00:10 2026 codex\n  501   500 Tue Dec 22 10:00:11 2026 git\n")
  @TestData("  501   500 Tue Dec 22 10:05:00 2026 git\n")
  @TestData("  501   500 Tue Dec 22 09:00:00 2026 git\n")
  @TestData("")
  @TestData(null)
  public async asksNothingWhenTheGroupMayBeALaterProcesssOrCantBeListed(listing: string | null): Promise<void> {
    const asked: number[] = [];

    await new LeftGit("linux", new ListingCommandRunner([listing]), {}, 1000, processId => asked.push(processId)).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual(0, asked.length);
  }

  @TestMethod
  public async asksTheNextGitWhenOneHasGone(): Promise<void> {
    const asked: number[] = [];
    const runner = new ListingCommandRunner(["  501   500 Tue Dec 22 10:00:10 2026 git\n  502   500 Tue Dec 22 10:00:10 2026 git\n"]);

    await new LeftGit("linux", runner, {}, 1000, processId => {
      asked.push(processId);
      if (processId === 501)
        throw new Error("The process has gone.");
    }).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual("501,502", asked.join(","));
  }

  @TestMethod
  public async listsNothingOnWindows(): Promise<void> {
    const runner = new ListingCommandRunner([""]);

    await new LeftGit("win32", runner, {}, 1000).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual(0, runner.calls);
  }

  @TestMethod
  public async endsARealGitWhoseStarterHasExited(): Promise<void> {
    if (process.platform === "win32")
      return;
    using directory = new TemporaryDirectory();
    const runner = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));
    const launched = Date.now();
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform)).start(new ProcessCommand("/bin/sh", ["-c",
      'mkfifo "$0" && { git hash-object --stdin <>"$0" >/dev/null 2>&1 & echo $!; read -r end; }', directory.resolve("held")]).inOwnGroup(), process.env, null);
    let written = "";
    starter.stdout.on("data", (chunk: Buffer) => { written += chunk.toString(); });
    try {
      await Wait.until(() => written.endsWith("\n"), "The git did not start.");
      const git = Number(written);
      const listing = new ProcessCommand("ps", ["-o", "comm=", "-p", String(git)]);
      await Wait.untilAsync(async () => /git\s*$/.test((await runner.run(listing, process.env, 5000)).stdout), "The process did not become git.");
      const exited = once(starter, "exit");
      starter.stdin.end();
      await exited;
      const ranOn = LeftGitTests.runs(git);

      await new LeftGit(process.platform, runner, process.env, Resources.processListTimeout)
        .askToStopAsync(new LeftProcess(Number(starter.pid), launched, Date.now()));
      await Wait.until(() => !LeftGitTests.runs(git), "The git still ran.");

      Assert.isTrue(ranOn);
    }
    finally {
      if (LeftGitTests.runs(-Number(starter.pid)))
        process.kill(-Number(starter.pid), "SIGKILL");
    }
  }

  private static runs(processId: number): boolean {
    try {
      process.kill(processId, 0);
      return true;
    }
    catch {
      return false;
    }
  }
}

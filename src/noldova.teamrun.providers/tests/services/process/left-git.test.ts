/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CommandResult, CommandRunner, LeftGit, LeftProcess, NodeProcessStarter, ProcessCommand, ProcessTerminator,
  Resources } from "@noldova/teamrun.providers";

import { ListingCommandRunner } from "../../fixtures/listing-command-runner.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";

@TestClass
export class LeftGitTests {
  private static readonly LAUNCHED: number = Date.parse("Tue Dec 22 10:00:00 2026");
  private static readonly GIT: string = "  501   500 Tue Dec 22 10:00:10 2026 git\n";
  private static readonly NEXT_GIT: string = "  502   500 Tue Dec 22 10:00:11 2026 git-remote-https\n";
  private static readonly GONE: CommandResult = new CommandResult(1, null, "", "", false);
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
    ].join("\n"), "  501   500 Tue Dec 22 10:00:10 2026 git\n",
    "  502   500 Tue Dec 22 10:00:11 2026 /Library/Developer Tools/usr/libexec/git-core/git-remote-http\n"]);
    const asked: string[] = [];

    await new LeftGit(platform, runner, { PATH: "/bin" }, 1234, null, (processId, signal) => asked.push(`${processId} ${signal}`))
      .askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual("501 SIGTERM,502 SIGTERM", asked.join(","));
    Assert.areEqual("1234,1234,1234", runner.timeouts.join(","));
    Assert.areEqual("ps -A -o pid=,pgid=,lstart=,comm=,ps -o pid=,pgid=,lstart=,comm= -p 501,ps -o pid=,pgid=,lstart=,comm= -p 502",
      runner.commands.map(t => [t.executable, ...t.arguments].join(" ")).join(","));
  }

  @TestMethod
  @TestData("  500   500 Tue Dec 22 10:00:10 2026 codex\n  501   500 Tue Dec 22 10:00:11 2026 git\n")
  @TestData("  501   500 Tue Dec 22 10:05:00 2026 git\n")
  @TestData("  501   500 Tue Dec 22 09:00:00 2026 git\n")
  public async asksNothingWhenTheGroupMayBeALaterProcesss(listing: string): Promise<void> {
    const asked: number[] = [];

    await new LeftGit("linux", new ListingCommandRunner([listing]), {}, 1000, null, processId => asked.push(processId)).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual(0, asked.length);
  }

  @TestMethod
  public async listsNothingAndLogsNothingWhileAnUpdateIsPreparedSinceTheHostEndsTheGroup(): Promise<void> {
    const asked: number[] = [];
    const log = new RecordingLog();
    const runner = new ListingCommandRunner([LeftGitTests.GIT]);
    runner.paused = true;

    await new LeftGit("linux", runner, {}, 1000, log, processId => asked.push(processId)).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual("0,0,0", [asked.length, runner.calls, log.lines.length].join());
  }

  @TestMethod
  public async asksTheNextGitWhenOneHasGone(): Promise<void> {
    const asked: number[] = [];
    const runner = new ListingCommandRunner([LeftGitTests.GIT + LeftGitTests.NEXT_GIT, LeftGitTests.GIT, LeftGitTests.NEXT_GIT]);

    await new LeftGit("linux", runner, {}, 1000, null, processId => {
      asked.push(processId);
      if (processId === 501)
        throw new Error("The process has gone.");
    }).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual("501,502", asked.join(","));
  }

  @TestMethod
  @TestData("  501   900 Tue Dec 22 10:00:10 2026 git\n")
  @TestData("  501   500 Tue Dec 22 10:00:50 2026 git\n")
  @TestData("  501   500 Tue Dec 22 10:00:10 2026 node\n")
  public async passesOverAProcessWhoseIdALaterOneHasNow(now: string): Promise<void> {
    const asked: string[] = [];
    const log = new RecordingLog();
    const both = LeftGitTests.GIT + LeftGitTests.NEXT_GIT;
    const later = now.replace("501", "502");

    await new LeftGit("linux", new ListingCommandRunner([both, now, LeftGitTests.NEXT_GIT]), {}, 1000, log, id => asked.push(`first ${id}`))
      .askToStopAsync(LeftGitTests.LEFT);
    await new LeftGit("linux", new ListingCommandRunner([both, LeftGitTests.GIT, later]), {}, 1000, log, id => asked.push(`second ${id}`))
      .askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual("first 502,second 501", asked.join(","));
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async passesOverAGitThatHasGoneWithoutALogLineAndNamesOneItCouldntCheck(): Promise<void> {
    const asked: number[] = [];
    const log = new RecordingLog();
    const third = "  503   500 Tue Dec 22 10:00:12 2026 git\n";
    const listing = LeftGitTests.GIT + LeftGitTests.NEXT_GIT + third;

    await new LeftGit("linux", new ListingCommandRunner([listing, LeftGitTests.GONE, null, new CommandResult(null, "SIGTERM", third, "", true)]), {}, 1000, log,
      processId => asked.push(processId)).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual(0, asked.length);
    Assert.areEqual([502, 503].map(t => Resources.formatLeftGitNotChecked(String(t))).join("|"), log.lines.join("|"));
  }

  @TestMethod
  @TestData("failed")
  @TestData("timed out")
  @TestData("exit code")
  @TestData("cut")
  @TestData("half a line")
  @TestData("nothing")
  public async triesAListingThatIsntWholeOnceMoreThenAsksNothingAndSaysSo(kind: string): Promise<void> {
    const part = LeftGitTests.partOf(kind);
    const asked: string[] = [];
    const log = new RecordingLog();

    await new LeftGit("linux", new ListingCommandRunner([part, part, LeftGitTests.GIT]), {}, 1000, log, id => asked.push(`twice ${id}`))
      .askToStopAsync(LeftGitTests.LEFT);
    const lines = log.lines.join("|");
    await new LeftGit("linux", new ListingCommandRunner([part, LeftGitTests.GIT]), {}, 1000, log, id => asked.push(`once ${id}`))
      .askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual("once 501", asked.join(","));
    Assert.areEqual(Resources.leftGitNotListed, lines);
    Assert.areEqual(1, log.lines.length);
  }

  @TestMethod
  public async asksNothingWithoutALogToWriteAFailedListingTo(): Promise<void> {
    const asked: number[] = [];

    await new LeftGit("linux", new ListingCommandRunner([null]), {}, 1000, null, id => asked.push(id)).askToStopAsync(LeftGitTests.LEFT);
    await new LeftGit("linux", new ListingCommandRunner([LeftGitTests.GIT, null]), {}, 1000, null, id => asked.push(id)).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual(0, asked.length);
  }

  @TestMethod
  public async listsNothingOnWindows(): Promise<void> {
    const runner = new ListingCommandRunner([""]);

    await new LeftGit("win32", runner, {}, 1000).askToStopAsync(LeftGitTests.LEFT);

    Assert.areEqual(0, runner.calls);
  }

  @TestMethod
  public async asksThroughTheSystemWhenGivenNoOtherWay(): Promise<void> {
    const git = spawn(process.execPath, ["-e", "setTimeout(() => undefined, 60000)"], { stdio: "ignore", windowsHide: true });
    try {
      await once(git, "spawn");
      const exited = once(git, "exit");
      const listing = `  ${String(git.pid)}   500 Tue Dec 22 10:00:10 2026 git\n`;

      await new LeftGit("linux", new ListingCommandRunner([listing]), {}, 1000).askToStopAsync(LeftGitTests.LEFT);
      const [code, signal] = await exited;

      Assert.areEqual(JSON.stringify(process.platform === "win32" ? [1, null] : [null, "SIGTERM"]), JSON.stringify([code, signal]));
    }
    finally {
      git.kill("SIGKILL");
    }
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
    let hasEnded = false;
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
      hasEnded = true;

      Assert.isTrue(ranOn);
    }
    finally {
      if (!hasEnded && LeftGitTests.runs(-Number(starter.pid)))
        process.kill(-Number(starter.pid), "SIGKILL");
    }
  }

  private static partOf(kind: string): CommandResult | null {
    switch (kind) {
      case "failed":
        return null;
      case "timed out":
        return new CommandResult(0, null, LeftGitTests.GIT, "", true);
      case "exit code":
        return new CommandResult(1, null, LeftGitTests.GIT, "", false);
      case "cut":
        return new CommandResult(0, null, LeftGitTests.GIT, "", false, true);
      case "half a line":
        return new CommandResult(0, null, `${LeftGitTests.GIT}  502   500 Tue Dec 22 10:00:11 2026 git`, "", false);
      default:
        return new CommandResult(0, null, "", "", false);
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

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

import { ProcessEntry } from "@noldova/context.processes";
import { Assert, Category, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { type ITimer, NodeTimer, TimeoutException } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { CommandRunner, type IPowershellSession, LeftProcess, ListedProcess, NodeProcessStarter, PowershellSession, ProcessCommand, ProcessTerminator, ProcessTree, Resources } from "@noldova/teamrun.providers";

import { FailingContextProcessTree } from "../../fixtures/failing-context-process-tree.fixture.js";
import { FakeTaskTree, type FakeTaskTreeMode } from "../../fixtures/fake-task-tree.fixture.js";
import { HeldDelayTimer } from "../../fixtures/held-delay-timer.fixture.js";
import { ListingCommandRunner } from "../../fixtures/listing-command-runner.fixture.js";
import { ListingPowershellSession } from "../../fixtures/listing-powershell-session.fixture.js";
import { RecordedDelayTimer } from "../../fixtures/recorded-delay-timer.fixture.js";
import { RecordingLog } from "../../fixtures/recording-log.fixture.js";
import { SessionCommandRunner } from "../../fixtures/session-command-runner.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";
import { TestProgram } from "../../fixtures/test-program.fixture.js";
import { Wait } from "../../fixtures/wait.fixture.js";
import { WatchedTaskTree } from "../../fixtures/watched-task-tree.fixture.js";

@TestClass
export class ProcessTreeTests {
  private static readonly DAYS: readonly string[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  private static readonly MONTHS: readonly string[] = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  private static readonly GONE: number = 2_147_483_644;
  private static readonly ANCESTOR: number = 999;
  private static readonly CONTEXT_LIMIT: number = 10_000;
  private static readonly WARM_UP: number = 45_000;

  @Category("ProcessListing")
  @TestMethod
  public async endsATreeWhoseParentStartsItsNextProcessWhenOneEndsAndLeavesNoneOfItRunning(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const program = WatchedTaskTree.start(path, 1, "sequence");
    try {
      await program.untilAsync(() => FakeTaskTree.read(path).length === 2, "The task tree did not get both processes.");
      const [root, child] = FakeTaskTree.read(path) as [number, number];

      const ended = await ProcessTreeTests.tree(process.platform, new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform))))
        .endTree(root, Date.now(), process.pid);
      await Wait.reachAsync(() => !ProcessTreeTests.runs(root), "The root process still ran.");
      await Wait.reachAsync(() => !ProcessTreeTests.runs(child), "The child process still ran.");
      await Wait.delay(300);

      Assert.isTrue(ended);
      Assert.areEqual(JSON.stringify([root, child]), JSON.stringify(FakeTaskTree.read(path)));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @TestMethod
  @TestData("linux")
  @TestData("win32")
  public async refusesAProcessThatIsNoLongerTheOneTeamRunLearnedOfAndEndsNothing(platform: string): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const [task] = await ProcessTreeTests.start(path, "follow") as [number];
    const ancestor = process.pid;
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const cases = [
      { listing: [[ancestor, 1, start], [task, ancestor, start + 30_000]], startedBy: start + 10_000 },
      { listing: [[ancestor, 1, start], [ProcessTreeTests.GONE, ancestor, start + 20_000], [task, ProcessTreeTests.GONE, start + 10_000]], startedBy: start + 30_000 },
      { listing: [[ancestor, 1, start], [task, ProcessTreeTests.GONE, start + 10_000]], startedBy: start + 30_000 },
      { listing: [[ancestor, 1, start], [ProcessTreeTests.GONE, task, start + 10_000], [task, ProcessTreeTests.GONE, start + 10_000]], startedBy: start + 30_000 }
    ];

    try {
      const results: [boolean, number][] = [];
      for (const each of cases) {
        const runner = new ListingCommandRunner([ProcessTreeTests.listing(platform, each.listing)]);
        results.push([await ProcessTreeTests.tree(platform, runner).endTree(task, each.startedBy, ancestor), runner.calls]);
      }
      await Wait.delay(200);

      Assert.areEqual(JSON.stringify(cases.map(() => [false, 1])), JSON.stringify(results));
      Assert.isTrue(ProcessTreeTests.runs(task));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @TestMethod
  public async endsTheTreeOnWindowsInRoundsParentsFirstAndNotThroughAParentIdAnotherProcessHoldsNow(): Promise<void> {
    const start = Date.now() - 60_000;
    const [root, child, stale, late, impostorChild] = [1001, 1002, 1003, 1004, 1005];
    const first = [[ProcessTreeTests.ANCESTOR, 1, start], [root, ProcessTreeTests.ANCESTOR, start + 10_000], [child, root, start + 20_000], [stale, child, start + 15_000]];
    const next = [[ProcessTreeTests.ANCESTOR, 1, start], [root, ProcessTreeTests.ANCESTOR, start + 50_000], [impostorChild, root, start + 55_000], [late, child, start + 30_000]];
    const gone = [[ProcessTreeTests.ANCESTOR, 1, start], [root, ProcessTreeTests.ANCESTOR, start + 50_000], [impostorChild, root, start + 55_000]];
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("win32", first), ProcessTreeTests.listing("win32", next), ProcessTreeTests.listing("win32", gone)]);

    const ended = await ProcessTreeTests.tree("win32", runner).endTree(root, Date.now(), ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(3, runner.calls);
    Assert.isTrue(runner.commands.every(t => t.executable === "powershell.exe"));
    const deadline = `$deadline = [DateTime]::UtcNow.AddMilliseconds(${String(Resources.processExitWait)}); `;
    const started = Resources.powershellStartedScript;
    Assert.areEqual(JSON.stringify([`${started}$ids = @(${String(root)}, ${String(child)}); ` +
      `$starts = @(${String(start + 10_000)}, ${String(start + 20_000)}); ${deadline}`,
      `${started}$ids = @(${String(late)}); $starts = @(${String(start + 30_000)}); ${deadline}`]),
      JSON.stringify(runner.commands.slice(1).map(t => t.arguments.at(-1)!.slice(0, t.arguments.at(-1)!.indexOf("for (")))));
  }

  @Category("ProcessListing")
  @TestMethod
  @TestData("linux")
  @TestData("win32")
  public async endsATreeItStartedButNotAProcessThatStartedLaterIsGoneOrHasNoId(platform: string): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const program = WatchedTaskTree.start(path, 1, "sequence");
    try {
      await program.untilAsync(() => FakeTaskTree.read(path).length === 2, "The task tree did not get its process and that one's child.");
      const [root = 0, child = 0] = FakeTaskTree.read(path);
      const tree = ProcessTreeTests.contextTree(platform, null);

      const refused = [await tree.endOwnTree(root, Date.now() - 60_000), await tree.endOwnTree(ProcessTreeTests.GONE, Date.now()), await tree.endOwnTree(0, Date.now())];
      const kept = FakeTaskTree.runs(root);
      const ended = await tree.endOwnTree(root, Date.now());
      await Wait.reachAsync(() => !FakeTaskTree.runs(root) && !FakeTaskTree.runs(child), "The tree still ran.");

      Assert.areEqual(JSON.stringify([[false, false, false], true, true]), JSON.stringify([refused, kept, ended]));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }


  @TestMethod
  public async stopsEndingTheTreeOnWindowsWhenARoundCannotRun(): Promise<void> {
    const start = Date.now() - 60_000;
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [1001, ProcessTreeTests.ANCESTOR, start + 10_000]]), null]);

    const ended = await ProcessTreeTests.tree("win32", runner).endTree(1001, Date.now(), ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(2, runner.calls);
  }

  @Category("ProcessListing")
  @TestMethod
  public async endsOnWindowsOnlyAProcessThatStartedWhenTheListingSaid(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const [replaced, child] = await ProcessTreeTests.start(path, "stay", "stay") as [number, number];
    try {
      const real = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));
      const starts = await ProcessTreeTests.startsOf(real);
      const childStart = starts.get(child) ?? Date.now();
      const runner = new ListingCommandRunner([ProcessTreeTests.listing("win32",
        [[process.pid, 1, 0], [replaced, process.pid, childStart - 60_000], [child, replaced, childStart]])], real);

      const ended = await ProcessTreeTests.tree("win32", runner).endTree(replaced, Date.now(), process.pid);
      if (process.platform === "win32")
        await Wait.reachAsync(() => !ProcessTreeTests.runs(child), "The child process still ran.");
      await Wait.delay(200);

      Assert.isTrue(ended);
      Assert.isTrue(ProcessTreeTests.runs(replaced));
      Assert.areEqual(process.platform !== "win32", ProcessTreeTests.runs(child));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @Category("ProcessListing")
  @TestMethod
  public async writesOnWindowsTheProcessItLeftRunningForAnotherStartAndTheStartItRead(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const task = (await ProcessTreeTests.start(path, "stay"))[0] ?? ProcessTreeTests.GONE;
    try {
      const real = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));
      const taskStart = (await ProcessTreeTests.startsOf(real)).get(task) ?? Date.now();
      const runner = new ListingCommandRunner([ProcessTreeTests.listing("win32", [[process.pid, 1, 0], [task, process.pid, taskStart - 5_000]])], real);
      const log = new RecordingLog();

      const ended = await new ProcessTree("win32", runner, process.env, Resources.processListTimeout, new NodeTimer(), 100, undefined, null, undefined, log)
        .endTree(task, Date.now(), process.pid);

      Assert.isTrue(ended);
      Assert.isTrue(ProcessTreeTests.runs(task));
      Assert.areEqual(process.platform === "win32", log.lines.includes(Resources.formatTreeKillSkipped(task, `started at ${String(taskStart)}`)));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @TestMethod
  public async holdsTheTreeStillOutsideWindowsUntilNoNewProcessShowsAndHoldsItAgainToKillWhatOutlivesTheGrace(): Promise<void> {
    const [root, child, late, gone] = [2001, 2002, 2003, ProcessTreeTests.GONE];
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const first = [[ProcessTreeTests.ANCESTOR, 1, start], [root, ProcessTreeTests.ANCESTOR, start + 10_000], [child, root, start + 20_000]];
    const grown = [...first, [gone, child, start + 30_000]];
    const after = [...first, [gone, child, start + 40_000], [late, child, start + 45_000]];
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("linux", first), ProcessTreeTests.listing("linux", grown),
      ProcessTreeTests.listing("linux", grown), ProcessTreeTests.listing("linux", after)]);
    const signals = ProcessTreeTests.signals([root, child, late]);

    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill).endTree(root, Date.now(), ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(5, runner.calls);
    Assert.isTrue(runner.commands.every(t => t.executable === "ps"));
    Assert.areEqual(JSON.stringify([
      `${String(root)} SIGSTOP`, `${String(child)} SIGSTOP`, `${String(root)} SIGTERM`, `${String(child)} SIGTERM`, `${String(root)} SIGCONT`, `${String(child)} SIGCONT`,
      `${String(root)} SIGSTOP`, `${String(child)} SIGSTOP`, `${String(late)} SIGSTOP`, `${String(root)} SIGKILL`, `${String(child)} SIGKILL`, `${String(late)} SIGKILL`
    ]), JSON.stringify(signals.sent));
  }

  @Category("ProcessListing")
  @TestMethod
  public async endsTheGraceOnceTheTreeIsGone(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const program = WatchedTaskTree.start(path, 2);
    await program.untilAsync(() => FakeTaskTree.read(path).length === 2, "The task tree did not get both processes.");
    const [root, child] = FakeTaskTree.read(path) as [number, number];
    const runner = new ListingCommandRunner([], new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform))));
    const delays: number[] = [];
    const real = new NodeTimer();
    const timer: ITimer = {
      now: () => real.now(),
      delayAsync: (milliseconds, signal) => {
        delays.push(milliseconds);
        return real.delayAsync(milliseconds, signal);
      }
    };
    const grace = 60_000;
    const tree = new ProcessTree(process.platform, runner, process.env, Resources.processListTimeout, timer, grace);

    const ended = await tree.endTree(root, Date.now(), process.pid);
    const last = runner.outputs.at(-1) ?? "";
    const left = [root, child].filter(t => ProcessTreeTests.runs(t))
      .map(t => `${String(t)} ${last.split("\n").some(line => line.trim().split(" ")[0] === String(t)) ? "listed" : "not listed"}`);

    const rounds = runner.commands.map(t => t.arguments.at(-1) ?? "").filter(t => t.startsWith("$ids = "));
    Assert.isTrue(ended);
    Assert.areEqual("[]", JSON.stringify(left));
    Assert.isTrue(rounds.length < Resources.processTreeFreezeRounds, JSON.stringify(rounds));
    Assert.isTrue(delays.reduce((total, delay) => total + delay, 0) < grace, JSON.stringify(delays.length));
    Assert.isTrue(runner.timeouts.length > 0 && runner.timeouts.every(t => t === Resources.processListTimeout), JSON.stringify(runner.timeouts));
  }

  @TestMethod
  public async stopsListingATreeThatKeepsGrowingAndSignalsNothingThatHadAlreadyEnded(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const listings = Array.from({ length: 12 }, (_, index) => ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start],
      [ProcessTreeTests.GONE, ProcessTreeTests.ANCESTOR, start + 10_000],
      ...Array.from({ length: index }, (_, t) => [ProcessTreeTests.GONE - 1 - t, ProcessTreeTests.GONE, start + 20_000])]));
    const runner = new ListingCommandRunner(listings);
    const signals = ProcessTreeTests.signals([]);

    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill).endTree(ProcessTreeTests.GONE, Date.now(), ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(12, runner.calls);
    Assert.areEqual(0, signals.sent.length);
  }

  @TestMethod
  public async signalsThroughProcessKillByDefaultAndSkipsAProcessThatHasEnded(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("linux",
      [[ProcessTreeTests.ANCESTOR, 1, start], [ProcessTreeTests.GONE, ProcessTreeTests.ANCESTOR, start + 10_000]])]);

    const ended = await ProcessTreeTests.tree("linux", runner).endTree(ProcessTreeTests.GONE, Date.now(), ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(3, runner.calls);
  }

  @TestMethod
  public async endsWhatItHeldWhenTheProcessesCanNoLongerBeListed(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const root = 2001;
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start], [root, ProcessTreeTests.ANCESTOR, start + 10_000]]), null]);
    const signals = ProcessTreeTests.signals([root]);

    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill).endTree(root, Date.now(), ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(3, runner.calls);
    Assert.areEqual(JSON.stringify([`${String(root)} SIGSTOP`, `${String(root)} SIGTERM`, `${String(root)} SIGCONT`]), JSON.stringify(signals.sent));
  }

  @Category("ProcessListing")
  @TestMethod
  public async endsEveryProcessUnderARunningProcessButThatProcessItself(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const program = WatchedTaskTree.start(path, 3);
    try {
      await program.untilAsync(() => FakeTaskTree.read(path).length === 3, "The task tree did not get its three processes.");
      const [root = 0, child = 0, grandchild = 0] = FakeTaskTree.read(path);

      await ProcessTreeTests.contextTree("linux", null).endDescendants(root);
      await Wait.reachAsync(() => !FakeTaskTree.runs(child) && !FakeTaskTree.runs(grandchild), "A descendant still ran.");

      Assert.isTrue(FakeTaskTree.runs(root));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @Category("ProcessListing")
  @TestMethod
  public async endsNothingUnderAProcessThatIsNotRunning(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const program = WatchedTaskTree.start(path, 2);
    try {
      await program.untilAsync(() => FakeTaskTree.read(path).length === 2, "The task tree did not get both processes.");
      const [root = 0, child = 0] = FakeTaskTree.read(path);
      const log = new RecordingLog();

      await ProcessTreeTests.contextTree("linux", log).endDescendants(ProcessTreeTests.GONE);
      await ProcessTreeTests.contextTree("linux", log).endDescendants(0);

      Assert.areEqual(JSON.stringify([true, true, 0]), JSON.stringify([FakeTaskTree.runs(root), FakeTaskTree.runs(child), log.lines.length]));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @TestMethod
  public async notesOnWindowsWhatRunsUnderAProcessAndEndsWhatIsLeftOfItOnceTheProcessHasExited(): Promise<void> {
    const start = Date.now() - 60_000;
    const [root, child, older, grandchild, late, reused] = [1001, 1002, 1003, 1004, 1005, 1006];
    const remaining = [[ProcessTreeTests.ANCESTOR, 1, start - 60_000], [older, root, start - 10_000]];
    const runner = new ListingCommandRunner([
      ProcessTreeTests.listing("win32", [...remaining, [root, ProcessTreeTests.ANCESTOR, start], [child, root, start + 10_000],
        [grandchild, child, start + 20_000], [reused, child, start + 20_000]]),
      ProcessTreeTests.listing("win32", [...remaining, [grandchild, child, start + 20_000], [late, child, start + 25_000], [reused, 1, start + 50_000]]),
      ProcessTreeTests.listing("win32", [...remaining, [reused, 1, start + 50_000]]),
      ProcessTreeTests.listing("win32", [...remaining, [late, child, start + 25_000]])]);
    const tree = ProcessTreeTests.tree("win32", runner);

    await tree.endDescendants(root);
    const noted = runner.calls;
    await tree.endLeftovers(root, start, start + 30_000);
    const ended = runner.calls;
    await tree.endLeftovers(root, start, start + 30_000);

    const script = runner.commands[2]?.arguments.at(-1);
    Assert.isDefined(script);
    Assert.areEqual("1,3,4", [noted, ended, runner.calls].join());
    Assert.isTrue(script.startsWith(`${Resources.powershellStartedScript}$ids = @(${String(grandchild)}, ${String(late)}); ` +
      `$starts = @(${String(start + 20_000)}, ${String(start + 25_000)}); `), script);
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async notesNothingOnWindowsUnderAProcessThatIsNotListedOrWhenItCannotList(listed: boolean): Promise<void> {
    const start = Date.now() - 60_000;
    const left = ProcessTreeTests.listing("win32", [[1003, 1002, start]]);
    const runner = new ListingCommandRunner([listed ? ProcessTreeTests.listing("win32", [[1002, 1001, start], [1003, 1002, start]]) : null, left]);
    const tree = ProcessTreeTests.tree("win32", runner);

    await tree.endDescendants(1001);
    await tree.endLeftovers(1001, start, start + 30_000);

    Assert.areEqual(2, runner.calls);
  }

  @TestMethod
  @TestData("linux", 100)
  @TestData("win32", 0)
  public async logsAReadOrAnEndThroughContextThatFailsAndReadsNoProcessWithoutAnId(platform: string, grace: number): Promise<void> {
    const log = new RecordingLog();
    const context = new FailingContextProcessTree(1001);
    const tree = new ProcessTree(platform, new ListingCommandRunner([null]), process.env, 10_000, new NodeTimer(), 100, undefined, null, undefined, log, context);

    const ended = [await tree.endOwnTree(1001, Date.now()), await tree.endOwnTree(1002, Date.now()), await tree.endOwnTree(0, Date.now())];
    const windows = platform === "win32";
    for (const processId of windows ? [] : [1001, 1002, 0])
      await tree.endDescendants(processId);

    Assert.areEqual(JSON.stringify([false, false, false]), JSON.stringify(ended));
    Assert.areEqual(JSON.stringify(windows ? [1001, 1002] : [1001, 1002, 1001, 1002]), JSON.stringify(context.reads));
    Assert.areEqual(JSON.stringify([`tree 1002 ${String(grace)} 10000`, ...windows ? [] : [`descendants 1002 ${String(grace)} 10000`]]), JSON.stringify(context.ends));
    Assert.areEqual(JSON.stringify([Resources.formatTreeEndFailed(1001, "ProcessesException"), Resources.formatTreeEndFailed(1002, "ProcessTreeEndException"),
      ...windows ? [] : [Resources.formatTreeEndFailed(1001, "ProcessesException"), Resources.formatTreeEndFailed(1002, "ProcessTreeEndException")]]),
      JSON.stringify(log.lines));
  }


  @TestMethod
  public async killsWhatAnExitedProcessLeftInItsGroupOutsideWindowsWhenItMayHaveStartedSinceThatProcessThoughPsTellsItUpToTwoSecondsEarlyEvenAfterItExited()
    : Promise<void> {
    const [root, early, later, earlier, stranger] = [2001, 2002, 2003, 2004, 2005];
    const second = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const launched = second + 500;
    const groups = [[ProcessTreeTests.ANCESTOR, ProcessTreeTests.ANCESTOR, second - 60_000], [early, root, second - 1000], [later, root, second + 5000], [earlier, root, second - 2000],
      [stranger, ProcessTreeTests.ANCESTOR, second + 5000]];
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("linux", groups)]);
    const signals = ProcessTreeTests.signals([early, later, earlier, stranger]);

    await ProcessTreeTests.tree("linux", runner, signals.kill).endLeftovers(root, launched, second + 1000);

    const [listing] = runner.commands;
    Assert.isDefined(listing);
    Assert.areEqual(JSON.stringify(["-A", "-o", "pid=,pgid=,lstart="]), JSON.stringify(listing.arguments));
    Assert.areEqual(JSON.stringify([`${String(early)} SIGKILL`, `${String(later)} SIGKILL`]), JSON.stringify(signals.sent));
  }

  @TestMethod
  public async waitsOutsideWindowsAtMostTheGraceUntilWhatItKilledInTheGroupOfAnExitedProcessHasEnded(): Promise<void> {
    const [root, left] = [2001, 2002];
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("linux", [[left, root, start + 10_000]])]);
    const timer = new HeldDelayTimer();
    const sent: string[] = [];
    const tree = new ProcessTree("linux", runner, process.env, Resources.processListTimeout, timer, 100, (processId, signal) => {
      sent.push(`${String(processId)} ${String(signal)}`);
    });

    await tree.endLeftovers(root, start, start + 30_000);

    Assert.areEqual(JSON.stringify([`${String(left)} SIGKILL`, `${String(left)} 0`]), JSON.stringify(sent));
    Assert.areEqual(JSON.stringify([100]), JSON.stringify(timer.requested));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async killsNothingOutsideWindowsWhileTheExitedProcessIsListedAgainOrWhenTheGroupsCannotBeListed(listed: boolean): Promise<void> {
    const [root, left] = [2001, 2002];
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const runner = new ListingCommandRunner([listed ? ProcessTreeTests.listing("linux", [[root, root, start + 10_000], [left, root, start + 20_000]]) : null]);
    const signals = ProcessTreeTests.signals([root, left]);

    await ProcessTreeTests.tree("linux", runner, signals.kill).endLeftovers(root, start, start + 30_000);

    Assert.areEqual(1, runner.calls);
    Assert.areEqual(0, signals.sent.length);
  }

  @TestMethod
  public async endsWhatSeveralExitedProcessesLeftOutsideWindowsWithOneListingAndSparesAGroupWhoseIdAnotherProgramTookSinceAsync(): Promise<void> {
    const [first, reused, listed] = [2001, 2002, 2003];
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("linux", [[2011, first, start + 5000], [2012, first, start + 40_000],
      [2021, reused, start + 40_000], [listed, listed, start + 40_000], [2031, listed, start + 5000]])]);
    const signals = ProcessTreeTests.signals([2011, 2012, 2021, listed, 2031]);

    await ProcessTreeTests.tree("linux", runner, signals.kill).endAllLeftoversAsync([first, reused, listed].map(t => new LeftProcess(t, start, start + 10_000)));

    Assert.areEqual(1, runner.calls);
    Assert.areEqual(JSON.stringify(["2011 SIGKILL", "2012 SIGKILL"]), JSON.stringify(signals.sent));
  }

  @TestMethod
  public async endsWhatSeveralExitedProcessesLeftOnWindowsWithOneListingAndSparesWhatStartedUnderAnIdAnotherProgramTookSinceAsync(): Promise<void> {
    const start = Date.now() - 60_000;
    const spared = [[1021, 1002, start + 40_000]];
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("win32", [...spared, [1011, 1001, start + 5000], [1022, 1002, start + 6000]]),
      ProcessTreeTests.listing("win32", spared)]);

    await ProcessTreeTests.tree("win32", runner).endAllLeftoversAsync([1001, 1002].map(t => new LeftProcess(t, start, start + 10_000)));

    Assert.areEqual(2, runner.calls);
    Assert.isTrue(runner.commands[1]?.arguments.at(-1)?.includes("$ids = @(1011, 1022); ") === true);
  }

  @TestMethod
  public async endsOnWindowsWhatAnExitedProcessLeftUnderItsIdThatStartedSinceItAndNoLaterThanItsExitWithWhatThoseStartedSince(): Promise<void> {
    const launched = Date.now() - 60_000;
    const [root, left, older, reused, grandchild] = [1001, 1002, 1003, 1004, 1005];
    const remaining = [[ProcessTreeTests.ANCESTOR, 1, launched - 60_000], [older, root, launched - 10_000], [reused, root, launched + 30_000]];
    const runner = new ListingCommandRunner([
      ProcessTreeTests.listing("win32", [...remaining, [left, root, launched + 10_000], [grandchild, left, launched + 40_000]]),
      ProcessTreeTests.listing("win32", remaining)]);

    await ProcessTreeTests.tree("win32", runner).endLeftovers(root, launched, launched + 20_000);

    const script = runner.commands[1]?.arguments.at(-1);
    Assert.isDefined(script);
    Assert.areEqual(2, runner.calls);
    Assert.areEqual(`${Resources.powershellStartedScript}$ids = @(${String(left)}, ${String(grandchild)}); ` +
      `$starts = @(${String(launched + 10_000)}, ${String(launched + 40_000)}); ` +
      `$deadline = [DateTime]::UtcNow.AddMilliseconds(${String(Resources.processExitWait)}); `, script.slice(0, script.indexOf("for (")));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async endsNothingOnWindowsWhenOnlyProcessesStartedAfterTheExitAreListedUnderItsIdOrWhenItCannotList(listed: boolean): Promise<void> {
    const exited = Date.now() - 60_000;
    const runner = new ListingCommandRunner([listed ? ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, exited - 60_000], [1002, 1001, exited + 1]]) : null]);

    await ProcessTreeTests.tree("win32", runner).endLeftovers(1001, exited - 10_000, exited);

    Assert.areEqual(1, runner.calls);
  }

  @TestMethod
  @TestData("linux")
  @TestData("darwin")
  @TestData("win32")
  public async refusesAndEndsNothingWhenItCannotListTheProcesses(platform: string): Promise<void> {
    const runner = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));

    Assert.isFalse(await new ProcessTree(platform, runner, { PATH: "" }, 10_000, new NodeTimer(), 100).endTree(process.pid, Date.now(), process.ppid));
  }

  @Category("ProcessListing")
  @TestMethod
  public async refusesAProcessThatHasEnded(): Promise<void> {
    const tree = ProcessTreeTests.tree(process.platform, new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform))));

    Assert.isFalse(await tree.endTree(ProcessTreeTests.GONE, Date.now(), process.pid));
  }

  @Category("ProcessListing")
  @TestMethod
  public runsUnderATimeLimitForTwoListingsAndTheStopGraceWhenItListsTheProcesses(): void {
    const budget = process.env["NOLDOVA_TEST_BUDGET"];

    Assert.isTrue(Number(budget) >= 2 * Resources.processListTimeout + Resources.stopGrace, String(budget));
  }

  @TestMethod
  public runsUnderTheUsualTimeLimitWhenItListsNoProcesses(): void {
    Assert.areEqual("30000", process.env["NOLDOVA_TEST_BUDGET"]);
  }

  @TestMethod
  public async endsATreeOnWindowsThroughItsSessionRatherThanANewPowershellForEachListing(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [task, child] = [ProcessTreeTests.GONE - 2, ProcessTreeTests.GONE - 1];
    const session = new ListingPowershellSession([ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000],
      [child, task, start + 20_000]]), ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start]])]);
    const runner = new ListingCommandRunner([null]);

    const ended = await new ProcessTree("win32", runner, process.env, 10_000, new NodeTimer(), 100, undefined, session).endTree(task, start + 30_000, ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(0, runner.calls);
    Assert.areEqual(JSON.stringify([[Resources.powershellProcessListScript, 5_000],
      [Resources.formatProcessEndScript([task, child], [start + 10_000, start + 20_000]), 5_000]]), JSON.stringify(session.calls));
  }

  @TestMethod
  public async endsAProcessOnWindowsAgainInTheNextRoundWhenTheListingStillShowsItAfterItsEnd(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [task, child] = [ProcessTreeTests.GONE - 2, ProcessTreeTests.GONE - 1];
    const session = new ListingPowershellSession([
      ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000], [child, task, start + 20_000]]),
      ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000]]),
      ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start]])]);

    const ended = await new ProcessTree("win32", new ListingCommandRunner([null]), process.env, 10_000, new NodeTimer(), 100, undefined, session)
      .endTree(task, start + 30_000, ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(JSON.stringify([Resources.powershellProcessListScript, Resources.formatProcessEndScript([task, child], [start + 10_000, start + 20_000]),
      Resources.formatProcessEndScript([task], [start + 10_000])]), JSON.stringify(session.calls.map(t => t[0])));
  }

  @TestMethod
  public async endsAWindowsTreeInItsLastRoundAndReportsItEndedWhenEveryListingStillShowsAProcess(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const task = ProcessTreeTests.GONE - 1;
    const session = new ListingPowershellSession([
      ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000]])]);
    const log = new RecordingLog();

    const ended = await new ProcessTree("win32", new ListingCommandRunner([null]), process.env, 10_000, new RecordedDelayTimer(), 100, undefined, session,
      undefined, log).endTree(task, start + 30_000, ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(JSON.stringify([Resources.powershellProcessListScript, ...Array.from({ length: Resources.processTreeFreezeRounds },
      () => Resources.formatProcessEndScript([task], [start + 10_000]))]), JSON.stringify(session.calls.map(t => t[0])));
    Assert.areEqual(JSON.stringify([Resources.formatTreeLeftListed([new ListedProcess(task, start + 10_000)]), Resources.formatTreeEndTimes(0,
      Array.from({ length: Resources.processTreeFreezeRounds + 1 }, () => Resources.formatTreeListing(Resources.keptPowershellSource, 0, Resources.formatListingPhases(undefined, null, null))))]),
    JSON.stringify(log.lines));
  }

  @TestMethod
  @TestData(true, "Error")
  @TestData(false, "string")
  public async writesTheRoundWhoseScriptFailsOnWindowsToItsLogAndEndsNoFurtherRound(throwsError: boolean, failure: string): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const task = ProcessTreeTests.GONE - 1;
    const session = new ListingPowershellSession([
      ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000]]), null]);
    const runner = new ListingCommandRunner([null], null, throwsError ? new Error("The end failed.") : "The end failed.");
    const log = new RecordingLog();

    const ended = await new ProcessTree("win32", runner, process.env, 10_000, new RecordedDelayTimer(), 100, undefined, session, undefined, log)
      .endTree(task, start + 30_000, ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(JSON.stringify([Resources.powershellProcessListScript, Resources.formatProcessEndScript([task], [start + 10_000])]),
      JSON.stringify(session.calls.map(t => t[0])));
    Assert.areEqual(1, runner.calls);
    Assert.areEqual(JSON.stringify([Resources.formatTreeListingFailed(Resources.keptPowershellSource, 0, "Error"),
      Resources.formatTreeListingFailed(Resources.newPowershellSource, 0, failure), Resources.formatTreeEndRoundFailed(1, failure),
      Resources.formatTreeEndTimes(0, [Resources.formatTreeListing(Resources.keptPowershellSource, 0, Resources.formatListingPhases(undefined, null, null))])]), JSON.stringify(log.lines));
  }

  @TestMethod
  @TestData(Resources.processTreeSlowEnd / 2, false)
  @TestData(Resources.processTreeSlowEnd / 2 + 1, true)
  public async writesEachListingsSourceTimeAndPhasesOnlyWhenAWindowsEndRunsPastItsBound(each: number, logged: boolean): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const task = ProcessTreeTests.GONE - 1;
    const timer = new ManualTimer();
    const listings = new ListingPowershellSession([
      `${ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000]])}${Resources.processSessionPrefix} 10\r\n${Resources.processQueriedPrefix} 40\r\n`,
      `${ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start]])}${Resources.processSessionPrefix} 12\r\n${Resources.processQueriedPrefix} 30\r\n`]);
    const session: IPowershellSession = {
      run: (script, timeout) => {
        timer.jump(each);
        return listings.run(script, timeout);
      }
    };
    const log = new RecordingLog();

    const ended = await new ProcessTree("win32", new ListingCommandRunner([null]), process.env, 10_000, timer, 100, undefined, session, undefined, log)
      .endTree(task, start + 30_000, ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(JSON.stringify(logged ? [Resources.formatTreeEndTimes(2 * each, [`${Resources.keptPowershellSource} ${String(each)} ms (CIM session in 10 ms, query in 30 ms)`,
      `${Resources.keptPowershellSource} ${String(each)} ms (CIM session in 12 ms, query in 18 ms)`])] : []), JSON.stringify(log.lines));
  }

  @TestMethod
  public async writesEachProcessTheEndScriptLeftRunningToItsLog(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const task = ProcessTreeTests.GONE - 1;
    const listing = ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start]]);
    const session = new ListingPowershellSession([
      ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000]]),
      `${Resources.processSkippedPrefix} ${String(task)} started at ${String(start + 10_002)}\r\n${Resources.processSkippedPrefix} 77 UnauthorizedAccessException \r\n${listing}`]);
    const log = new RecordingLog();

    const ended = await new ProcessTree("win32", new ListingCommandRunner([null]), process.env, 10_000, new RecordedDelayTimer(), 100, undefined, session,
      undefined, log).endTree(task, start + 30_000, ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    Assert.areEqual(JSON.stringify([Resources.formatTreeKillSkipped(task, `started at ${String(start + 10_002)}`),
      Resources.formatTreeKillSkipped(77, "UnauthorizedAccessException")]), JSON.stringify(log.lines));
  }

  @TestMethod
  public waitsForEachProcessTheEndScriptEndsToExitWithinTheScriptsDeadline(): void {
    const script = Resources.formatProcessEndScript([1001], [5_000]);

    Assert.areEqual(`$ids = @(1001); $starts = @(5000); $deadline = [DateTime]::UtcNow.AddMilliseconds(${String(Resources.processExitWait)}); ` +
      "for ($i = 0; $i -lt $ids.Count; $i++) { try { $p = [System.Diagnostics.Process]::GetProcessById($ids[$i]) } catch { continue }; " +
      "try { $null = $p.Handle; $started = ([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds(); " +
      "if ([Math]::Abs($started - $starts[$i]) -le 1) { $p.Kill(); " +
      "$null = $p.WaitForExit([int][Math]::Max(0, ($deadline - [DateTime]::UtcNow).TotalMilliseconds)) } " +
      "elseif (-not $p.HasExited) { 'skipped {0} started at {1}' -f $ids[$i], $started } } " +
      "catch { $failure = $_.Exception.GetType().Name; $exited = $false; try { $exited = $p.HasExited } catch { }; " +
      "if (-not $exited) { 'skipped {0} {1}' -f $ids[$i], $failure } } }; $watch = ",
      script.slice(0, script.indexOf("$watch = ") + 9));
  }

  @TestMethod
  @TestData("win32", 1, 1, true)
  @TestData("linux", 0, 1, false)
  public async listsThroughItsSessionOnlyOnWindowsThenThroughANewPowershellAndEndsNothingWhenBothFail(platform: string, sessionCalls: number,
    runnerCalls: number, logged: boolean): Promise<void> {
    const session = new ListingPowershellSession([null]);
    const runner = new ListingCommandRunner([null]);
    const log = new RecordingLog();

    const ended = await new ProcessTree(platform, runner, process.env, 10_000, new RecordedDelayTimer(), 100, undefined, session, undefined, log)
      .endTree(process.pid, Date.now(), process.ppid);

    Assert.isFalse(ended);
    Assert.areEqual(JSON.stringify([sessionCalls, runnerCalls]), JSON.stringify([session.calls.length, runner.calls]));
    Assert.areEqual(JSON.stringify(logged ? [Resources.formatTreeListingFailed(Resources.keptPowershellSource, 0, "Error"),
      Resources.formatTreeListingFailed(Resources.newPowershellSource, 0, "Error")] : []), JSON.stringify(log.lines));
  }

  @TestMethod
  @TestData("win32", "", "PowerShell not started")
  @TestData("win32", "started 900\r\n", "PowerShell started in 900 ms, no CIM session")
  @TestData("win32", "started 900\r\nsession 30\r\n", "PowerShell started in 900 ms, CIM session in 30 ms, query unfinished")
  @TestData("win32", "started 900\r\nsession 30\r\nqueried 70\r\n", "PowerShell started in 900 ms, CIM session in 30 ms, query in 40 ms")
  @TestData("linux", "", null)
  public async writesANewPowershellsListingThatTimedOutToItsLogWithThePhasesItReachedOnlyOnWindows(platform: string, output: string,
    phases: string | null): Promise<void> {
    const log = new RecordingLog();

    const ended = await new ProcessTree(platform, new ListingCommandRunner([output], null, undefined, true), process.env, 10_000, new RecordedDelayTimer(), 100,
      undefined, null, undefined, log).endTree(process.pid, Date.now(), process.ppid);

    Assert.isFalse(ended);
    Assert.areEqual(JSON.stringify(Object.isNull(phases) ? [] : [`A process listing on Windows through a new PowerShell failed after 0 ms (timed out; ${phases}).`]),
      JSON.stringify(log.lines));
  }

  @Category("ProcessListing")
  @TestMethod
  public async timesThePowershellStartTheCimSessionAndTheQueryOfAListingThroughANewPowershellOnWindows(): Promise<void> {
    const timer = new ManualTimer();
    const session: IPowershellSession = {
      run: () => {
        timer.jump(Resources.processTreeSlowEnd + 1);

        return Promise.reject(new Error("The session failed."));
      }
    };
    const runner = new ListingCommandRunner([], new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform))));
    const log = new RecordingLog();

    const ended = await new ProcessTree(process.platform, runner, process.env, Resources.processListTimeout, timer, 100, undefined, session, undefined, log)
      .endTree(process.pid, Date.now(), ProcessTreeTests.GONE);

    Assert.isFalse(ended);
    Assert.areEqual(process.platform === Resources.windowsPlatform,
      log.lines.some(t => /a new PowerShell \d+ ms \(PowerShell started in \d+ ms, CIM session in \d+ ms, query in \d+ ms\)/.test(t)
        || /through a new PowerShell failed after \d+ ms \(timed out; PowerShell (not started|started in \d+ ms, (no CIM session|CIM session in \d+ ms, query unfinished))\)/.test(t)),
      log.lines.join(" "));
  }

  @TestMethod
  public async endsATreeOnWindowsThroughNewPowershellsForTheRestOfTheStopOnceItsSessionFailsTheFirstListing(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [task, child] = [ProcessTreeTests.GONE - 2, ProcessTreeTests.GONE - 1];
    const session = new ListingPowershellSession([null]);
    const runner = new ListingCommandRunner([ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start], [task, ProcessTreeTests.ANCESTOR, start + 10_000],
      [child, task, start + 20_000]]), ProcessTreeTests.listing("win32", [[ProcessTreeTests.ANCESTOR, 1, start]])]);

    const ended = await new ProcessTree("win32", runner, process.env, 10_000, new NodeTimer(), 100, undefined, session).endTree(task, start + 30_000, ProcessTreeTests.ANCESTOR);

    Assert.isTrue(ended);
    const scripts = [Resources.powershellProcessListScript, Resources.formatProcessEndScript([task, child], [start + 10_000, start + 20_000])];
    Assert.areEqual(JSON.stringify([[scripts[0], 5_000]]), JSON.stringify(session.calls));
    Assert.areEqual(JSON.stringify(scripts.map(t => [Resources.powershellExecutable, ...Resources.powershellCommandArguments, Resources.powershellStartedScript + t])),
      JSON.stringify(runner.commands.map(t => [t.executable, ...t.arguments])));
    Assert.areEqual(JSON.stringify([5_000, 10_000]), JSON.stringify(runner.timeouts));
  }

  @Category("ProcessListing")
  @TestMethod
  public async endsARunningProcessWhoseSessionFailsEveryScript(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const root = (await ProcessTreeTests.start(path, "stay"))[0] ?? ProcessTreeTests.GONE;
    try {
      const session = new ListingPowershellSession([null]);
      const real = new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)));

      const ended = await new ProcessTree(process.platform, real, process.env, Resources.processListTimeout, new NodeTimer(), 100, undefined, session)
        .endTree(root, Date.now(), process.pid);
      await Wait.reachAsync(() => !ProcessTreeTests.runs(root), "The process still ran.");

      Assert.isTrue(ended);
      Assert.areEqual(process.platform === Resources.windowsPlatform, session.calls.length > 0);
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @Category("ProcessListing")
  @TestMethod
  public async endsARunningProcessWellInsideTheListingTimeWhenItsSessionNeverAnswers(): Promise<void> {
    using directory = new TemporaryDirectory();
    const path = directory.resolve("tree.txt");
    const root = (await ProcessTreeTests.start(path, "stay"))[0] ?? ProcessTreeTests.GONE;
    try {
      const silent = new PowershellSession(process.execPath, ["-e", "process.stdin.resume()"], process.env, Resources.powershellSessionIdle);
      const asked: [number, boolean][] = [];
      const session: IPowershellSession = {
        run: (script, timeout) => silent.run(script, timeout).catch((error: unknown) => {
          asked.push([timeout, error instanceof TimeoutException]);
          throw error;
        })
      };
      const windows = process.platform === Resources.windowsPlatform;
      const warm = new PowershellSession(Resources.powershellExecutable, Resources.powershellSessionArguments, process.env, Resources.powershellSessionIdle);
      if (windows)
        await warm.run("$null", ProcessTreeTests.WARM_UP);
      const runner = new ListingCommandRunner([],
        new SessionCommandRunner(warm, new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform)))));
      const log = new RecordingLog();

      const ended = await new ProcessTree(process.platform, runner, process.env, Resources.processListTimeout, new NodeTimer(), 100, undefined, session,
        undefined, log).endTree(root, Date.now(), process.pid);
      await Wait.reachAsync(() => !ProcessTreeTests.runs(root), () => `The process still ran; the tree's log: ${log.lines.join(" ")}`);

      Assert.isTrue(ended);
      Assert.areEqual(windows, log.lines.some(t => t.includes(Resources.keptPowershellSource)));
      Assert.areEqual(JSON.stringify(windows ? [[Resources.powershellSessionAnswerLimit, true]] : []), JSON.stringify(asked));
      Assert.isTrue(runner.timeouts.length > 0);
      Assert.areEqual(JSON.stringify(runner.timeouts.map((_timeout, index) => windows && index === 0
        ? Resources.processListTimeout - Resources.powershellSessionAnswerLimit : Resources.processListTimeout)), JSON.stringify(runner.timeouts));
    }
    finally {
      FakeTaskTree.endAll(path);
    }
  }

  @TestMethod
  @TestData(false)
  @TestData(true)
  public async endsWhatAStopLeftRunningOutsideTheProcessUnderItsThreadsRootWithItsTreeEvenAfterAListingShowsOnlyAnotherRootsOrphan(
    foreignFirst: boolean): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [server, outer, sandbox, inner, command, sibling, reused, newcomer, foreign] = [3001, 3002, 3003, 3004, 3005, 3006, 3007, 3008, 3011];
    const [before, after] = ProcessTreeTests.orphanListings(start);
    const runner = new ListingCommandRunner([before!, ...foreignFirst ? [ProcessTreeTests.foreignOrphanListing(start)] : [], after!, after!, ""]);
    const signals = ProcessTreeTests.signals([server, inner, command, sibling, reused, newcomer, 3009, foreign]);
    const stops: number[] = [];

    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill, { 3002: "own", 3009: "other" }).endOrphaned(server, () => true, ["own"],
      () => { stops.push(runner.calls); return Promise.resolve(); });

    Assert.areEqual(JSON.stringify([inner, command]), JSON.stringify(ended));
    Assert.areEqual(JSON.stringify([1]), JSON.stringify(stops));
    Assert.areEqual(JSON.stringify([`${String(inner)} SIGSTOP`, `${String(command)} SIGSTOP`, `${String(inner)} SIGTERM`, `${String(command)} SIGTERM`,
      `${String(inner)} SIGCONT`, `${String(command)} SIGCONT`]), JSON.stringify(signals.sent));
    Assert.isFalse([outer, sandbox, sibling, reused, newcomer, 3009, foreign].some(t => signals.sent.some(u => u.startsWith(`${String(t)} `))));
  }

  @TestMethod
  public async listsThroughContextWhileAnUpdateRefusesEveryProgramSoWhatASubAgentLeftStillEnds(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [before, after] = ProcessTreeTests.orphanListings(start);
    const context = new FailingContextProcessTree(0);
    context.listings = [before!, after!, after!, ""].map(t => ProcessTreeTests.entries(t));
    const runner = new ListingCommandRunner([null]);
    runner.paused = true;
    const signals = ProcessTreeTests.signals([3001, 3004, 3005, 3006]);
    const tree = new ProcessTree("linux", runner, process.env, Resources.processListTimeout, new NodeTimer(), 100, signals.kill, null,
      path => path.includes("/3002/") ? "CODEX_THREAD_ID=own" : "", null, context);

    const ended = await tree.endOrphaned(3001, () => true, ["own"], () => Promise.resolve());

    Assert.areEqual(JSON.stringify([3004, 3005]), JSON.stringify(ended));
    Assert.areEqual(0, runner.calls);
  }

  @TestMethod
  @Category("ProcessListing")
  public async endsARealProgramThatAnExitedOneLeftInItsGroupWhileAnUpdateRefusesEveryProgram(): Promise<void> {
    const runner = new ListingCommandRunner([null]);
    runner.paused = true;
    const launched = Date.now();
    const left = "const child = require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => undefined, 60000)'], { stdio: 'ignore' });"
      + "require('node:fs').writeSync(1, String(child.pid)); process.exit(0);";
    const leader = spawn(process.execPath, ["-e", left], { detached: true, windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    const closed = once(leader, "close");
    const [output] = await once(leader.stdout, "data");
    const program = TestProgram.idOf(String(output));
    await closed;
    try {
      await new ProcessTree("linux", runner, process.env, Resources.processListTimeout, new NodeTimer(), 1000)
        .endAllLeftoversAsync([new LeftProcess(Number(leader.pid), launched, Date.now())]);

      await Wait.until(() => process.platform === "win32" || !FakeTaskTree.runs(program), "The left program still runs.");
      Assert.areEqual(0, runner.calls);
    }
    finally {
      TestProgram.end(program, "SIGKILL");
    }
  }

  @TestMethod
  public async keepsListingUnderTwoRootsAfterTheFirstChildIsGoneAndEndsWhatEachLeft(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [before] = ProcessTreeTests.orphanListings(start);
    const kept = [[ProcessTreeTests.ANCESTOR, 1, start], [3001, ProcessTreeTests.ANCESTOR, start + 10_000], [3004, 1, start + 40_000], [3005, 3004, start + 50_000],
      [3006, 3001, start + 15_000], [3007, 3001, start + 16_000]];
    const first = ProcessTreeTests.listing("linux", [...kept, [3009, 3001, start + 17_000], [3010, 3009, start + 18_000], [3011, 3010, start + 19_000]]);
    const both = ProcessTreeTests.listing("linux", [...kept, [3011, 1, start + 19_000]]);
    const runner = new ListingCommandRunner([before!, first, both, both, ""]);
    const signals = ProcessTreeTests.signals([3001, 3004, 3005, 3006, 3007, 3011]);

    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill, { 3002: "one", 3009: "two" }).endOrphaned(3001, () => true, ["one", "two"], () => Promise.resolve());

    Assert.areEqual(JSON.stringify([3004, 3005, 3011]), JSON.stringify([...ended].sort()));
    Assert.areEqual(5, runner.calls);
    Assert.isFalse(signals.sent.some(t => t.startsWith("3006 ") || t.startsWith("3007 ")));
  }

  @TestMethod
  public async sparesARootOfAnotherThreadThatEndsInTheWaitAndKeepsWaitingForItsOwn(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [before] = ProcessTreeTests.orphanListings(start);
    const foreignGone = ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start], [3001, ProcessTreeTests.ANCESTOR, start + 10_000],
      [3002, 3001, start + 20_000], [3003, 3002, start + 30_000], [3004, 3003, start + 40_000], [3005, 3004, start + 50_000], [3006, 3001, start + 15_000], [3011, 1, start + 19_000]]);
    const ownGone = ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start], [3001, ProcessTreeTests.ANCESTOR, start + 10_000],
      [3004, 1, start + 40_000], [3005, 3004, start + 50_000], [3006, 3001, start + 15_000], [3011, 1, start + 19_000]]);
    const runner = new ListingCommandRunner([before!, foreignGone, ownGone, ownGone, ""]);
    const signals = ProcessTreeTests.signals([3001, 3004, 3005, 3006, 3011]);

    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill, { 3002: "own", 3009: "other" }).endOrphaned(3001, () => true, ["own"], () => Promise.resolve());

    Assert.areEqual(JSON.stringify([3004, 3005]), JSON.stringify(ended));
    Assert.areEqual(5, runner.calls);
    Assert.isFalse(signals.sent.some(t => t.startsWith("3011 ")));
  }

  @TestMethod
  public async onlyRunsTheStopWhenAChildsEnvironmentCannotBeRead(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [before] = ProcessTreeTests.orphanListings(start);
    const gone = ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start], [ProcessTreeTests.GONE, ProcessTreeTests.ANCESTOR, start + 10_000],
      [ProcessTreeTests.GONE - 1, ProcessTreeTests.GONE, start + 20_000]]);
    const runner = new ListingCommandRunner([gone, before!]);
    const signals = ProcessTreeTests.signals([]);
    let stops = 0;

    const tree = new ProcessTree("linux", runner, process.env, Resources.processListTimeout, new NodeTimer(), 100, signals.kill);
    const ended = await tree.endOrphaned(ProcessTreeTests.GONE, () => true, ["own"], () => { stops++; return Promise.resolve(); });

    Assert.areEqual(0, ended.length);
    Assert.areEqual(JSON.stringify([1, 1]), JSON.stringify([stops, runner.calls]));
    Assert.areEqual(0, signals.sent.length);
  }

  @TestMethod
  public async keepsWaitingForItsRootWhenAListingFailsAfterTheStop(): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [before, after] = ProcessTreeTests.orphanListings(start);
    const runner = new ListingCommandRunner([before!, null, after!, after!, ""]);
    const signals = ProcessTreeTests.signals([3001, 3004, 3005, 3006, 3007, 3008, 3009, 3011]);

    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill, { 3002: "own", 3009: "other" }).endOrphaned(3001, () => true, ["own"], () => Promise.resolve());

    Assert.areEqual(JSON.stringify([3004, 3005]), JSON.stringify(ended));
  }

  @TestMethod
  @TestData(0, 1)
  @TestData(1, 1)
  @TestData(2, 2)
  @TestData(3, 3)
  @TestData(4, 3)
  @TestData(5, 2)
  @TestData(6, 1)
  @TestData(7, 1)
  @TestData(8, 1)
  public async onlyRunsTheStopWhenTheFirstListingFailsOrMissesTheProcessWhenItIsGoneOrCannotBeListedAfterTheStopOrWhenNothingIsLeftUnderTheEndedRootsOrItsPidIsRecycledOrNoChildNamesTheThread(
    scenario: number, calls: number): Promise<void> {
    const start = Math.floor(Date.now() / 1000) * 1000 - 60_000;
    const [before] = ProcessTreeTests.orphanListings(start);
    const rootsGone = ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start], [3001, ProcessTreeTests.ANCESTOR, start + 10_000], [3006, 3001, start + 15_000],
      [3009, 3001, start + 17_000], [3010, 3009, start + 18_000], [3011, 3010, start + 19_000]]);
    const runner = new ListingCommandRunner([[null], [""], [before!, ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start]])],
      [before!, before!, before!], [before!, null], [before!, rootsGone], [before!], [before!], [before!]][scenario]!);
    const signals = ProcessTreeTests.signals([3001, 3002, 3003, 3004, 3005, 3006, 3007]);
    let stops = 0;

    const threads = scenario === 7 ? { 3002: "other" } : scenario === 8 ? {} : { 3002: "own" };
    const ended = await ProcessTreeTests.tree("linux", runner, signals.kill, threads).endOrphaned(3001, () => scenario !== 6, ["own"], () => { stops++; return Promise.resolve(); });

    Assert.areEqual(0, ended.length);
    Assert.areEqual(1, stops);
    Assert.areEqual(calls, runner.calls);
    Assert.areEqual(0, signals.sent.length);
  }

  private static entries(listing: string): ProcessEntry[] {
    return [...listing.matchAll(Resources.processParentPattern)]
      .map(t => new ProcessEntry(Number(t[1]), Number(t[2]), Number(t[2]), false, Date.parse(String(t[3])) + 250));
  }

  private static tree(platform: string, runner: CommandRunner, kill?: (processId: number, signal: NodeJS.Signals | 0) => void,
    threads: Readonly<Record<number, string>> = {}): ProcessTree {
    return new ProcessTree(platform, runner, process.env, Resources.processListTimeout, new NodeTimer(), 100, kill, null, path => {
      const thread = threads[Number(path.split("/")[2])];
      return `PATH=/usr/bin\0${Object.isUndefined(thread) ? "" : `CODEX_THREAD_ID=${thread}\0`}HOME=/home/person`;
    });
  }

  private static contextTree(platform: string, log: RecordingLog | null): ProcessTree {
    return new ProcessTree(platform, new ListingCommandRunner([null]), process.env, ProcessTreeTests.CONTEXT_LIMIT, new NodeTimer(), 100, undefined, null, undefined, log);
  }

  private static signals(running: readonly number[]): { kill: (processId: number, signal: NodeJS.Signals | 0) => void; sent: string[] } {
    const alive = new Set(running);
    const sent: string[] = [];
    return {
      sent,
      kill: (processId, signal) => {
        if (!alive.has(processId))
          throw new Error("kill ESRCH");
        if (signal === 0)
          return;
        sent.push(`${String(processId)} ${signal}`);
        if (signal === "SIGKILL")
          alive.delete(processId);
      }
    };
  }

  private static async start(path: string, ...modes: FakeTaskTreeMode[]): Promise<number[]> {
    const programs = modes.map(t => WatchedTaskTree.start(path, 1, t));
    const missing = "The task tree did not get every mode's process.";
    await Wait.reachAsync(() => programs.map(t => t.hasReached(() => FakeTaskTree.read(path).length === modes.length, missing)).every(t => t), () => `${missing} ${programs.map(t => t.state).join(" ")}`);
    return FakeTaskTree.read(path);
  }

  private static async startsOf(runner: CommandRunner): Promise<Map<number, number>> {
    const result = await runner.run(new ProcessCommand(Resources.powershellExecutable, Resources.powershellProcessListArguments), process.env,
      Resources.processListTimeout).catch(() => null);
    return new Map([...(result?.stdout ?? "").matchAll(Resources.processParentPattern)].map(t => [Number(t[1]), Number(t[3])]));
  }

  private static orphanListings(start: number): string[] {
    const before = [[ProcessTreeTests.ANCESTOR, 1, start], [3001, ProcessTreeTests.ANCESTOR, start + 10_000], [3002, 3001, start + 20_000], [3003, 3002, start + 30_000],
      [3004, 3003, start + 40_000], [3005, 3004, start + 50_000], [3006, 3001, start + 15_000], [3007, 3001, start + 16_000], [3009, 3001, start + 17_000],
      [3010, 3009, start + 18_000], [3011, 3010, start + 19_000]];
    const after = [[ProcessTreeTests.ANCESTOR, 1, start], [3001, ProcessTreeTests.ANCESTOR, start + 10_000], [3004, 1, start + 40_000], [3005, 3004, start + 50_000],
      [3006, 3001, start + 15_000], [3007, 1, start + 55_000], [3008, 1, start + 56_000], [3009, 3001, start + 17_000], [3011, 1, start + 19_000]];
    return [ProcessTreeTests.listing("linux", before), ProcessTreeTests.listing("linux", after), ProcessTreeTests.listing("linux", after)];
  }

  private static foreignOrphanListing(start: number): string {
    return ProcessTreeTests.listing("linux", [[ProcessTreeTests.ANCESTOR, 1, start], [3001, ProcessTreeTests.ANCESTOR, start + 10_000], [3002, 3001, start + 20_000],
      [3003, 3002, start + 30_000], [3004, 3003, start + 40_000], [3005, 3004, start + 50_000], [3006, 3001, start + 15_000], [3007, 3001, start + 16_000],
      [3009, 3001, start + 17_000], [3011, 1, start + 19_000]]);
  }

  private static listing(platform: string, entries: readonly (readonly number[])[]): string {
    return entries.map(t => `${String(t[0])} ${String(t[1])} ${platform === "win32" ? String(t[2]) : ProcessTreeTests.lstart(t[2]!)}\n`).join("");
  }

  private static lstart(time: number): string {
    const date = new Date(time);
    const clock = [date.getHours(), date.getMinutes(), date.getSeconds()].map(t => String(t).padStart(2, "0")).join(":");
    return `${ProcessTreeTests.DAYS[date.getDay()]} ${ProcessTreeTests.MONTHS[date.getMonth()]} ${String(date.getDate()).padStart(2, " ")} ${clock} ${date.getFullYear()}`;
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

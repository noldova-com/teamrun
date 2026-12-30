/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, realpathSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { CheckCommandReader, CheckRunner, LeftWork, Resources } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import type { CheckedRun } from "@noldova/teamrun.protocol";

import { ChangeSignal } from "../../fixtures/change-signal.fixture.js";
import { FakeCommandStarter } from "../../fixtures/fake-command-starter.fixture.js";
import type { FakeCommand } from "../../fixtures/fake-command.fixture.js";
import { TemporaryDataDirectory } from "../../fixtures/temporary-data-directory.fixture.js";

@TestClass
export class CheckRunnerTests {
  private readonly starter: FakeCommandStarter = new FakeCommandStarter();
  private readonly timer: ManualTimer = new ManualTimer();
  private readonly shown: string[] = [];
  private readonly stopping: AbortController = new AbortController();

  @TestMethod
  public async passesOnlyWhenTheBuildAndThenTheTestsEndWell(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    const run = this.runAsync(work);

    const build = await this.commandAsync(1);
    const before = this.starter.started.length;
    build.end(0);
    const tests = await this.commandAsync(2);
    tests.end(0);
    const ended = await run;

    Assert.areEqual("npm run build|npm test", this.starter.started.map(t => t.command).join("|"));
    Assert.areEqual(1, before);
    Assert.areEqual("The build runs now.|The tests run now.", this.shown.join("|"));
    Assert.areEqual("Passed The build and the tests passed.", `${ended.state} ${ended.text}${ended.output}`);
    Assert.areEqual(0, this.timer.pending);
  }

  @TestMethod
  public async startsACommandInTheFolderALinkLeadsTo(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc" });
    const link = `${work.path}-link`;
    symlinkSync(work.path, link, "junction");
    const run = new CheckRunner(this.starter, this.timer).runAsync(link, [], await CheckCommandReader.readAsync(link), this.stopping.signal,
      () => Promise.resolve());

    const build = await this.commandAsync(1);
    build.end(0);

    Assert.areEqual(`${realpathSync(work.path)} Passed`, `${build.directory} ${(await run).state}`);
  }

  @TestMethod
  @TestData("before the start", "tsc", "Nothing was built or tested, as the commands for it or their folder changed.", 0)
  @TestData("while the build is prepared", "tsc", "Nothing was built or tested, as the commands for it or their folder changed.", 0)
  @TestData("while the build is prepared", "tsc -b", "Nothing was built or tested, as the commands for it or their folder changed.", 0)
  @TestData("between the build and the tests", "tsc", "The build passed. The tests didn't run, as the command for them or its folder changed.", 1)
  @TestData("while the tests are prepared", "tsc", "The build passed. The tests didn't run, as the command for them or its folder changed.", 1)
  public async runsNothingWhereALinkLeadsLater(when: string, build: string, text: string, count: number): Promise<void> {
    using first = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    using second = CheckRunnerTests.folder({ build, test: "node --test" });
    const link = `${first.path}-link`;
    const turn = (): void => {
      unlinkSync(link);
      symlinkSync(second.path, link, "junction");
    };
    symlinkSync(first.path, link, "junction");
    const commands = await CheckCommandReader.readAsync(link);
    let prepared = 0;
    this.starter.preparing = () => {
      prepared++;
      if (when === "while the build is prepared" && prepared === 1 || when === "while the tests are prepared" && prepared === 2)
        turn();
      return Promise.resolve();
    };
    if (when === "before the start")
      turn();

    const run = new CheckRunner(this.starter, this.timer).runAsync(link, [], commands, this.stopping.signal, t => this.show(t));
    if (count > 0) {
      const started = await this.commandAsync(1);
      if (when === "between the build and the tests")
        turn();
      started.end(0);
    }
    const ended = await run;

    Assert.areEqual(`None ${text}`, `${ended.state} ${ended.text}`);
    Assert.areEqual([first.path].slice(0, count).map(t => realpathSync(t)).join(), this.starter.started.map(t => t.directory).join());
  }

  @TestMethod
  public async runsNoTestsAfterAFailedBuildAndKeepsTheEndOfItsOutput(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    const run = this.runAsync(work);
    const build = await this.commandAsync(1);
    build.write("x".repeat(Resources.maximumCheckedOutput));
    build.write("cart.ts(2,1): error\n");
    build.end(2);
    const ended = await run;

    Assert.areEqual(1, this.starter.started.length);
    Assert.areEqual("Failed The build failed.", `${ended.state} ${ended.text}`);
    Assert.isTrue(ended.output.endsWith("x\ncart.ts(2,1): error") || ended.output.endsWith("xcart.ts(2,1): error"));
    Assert.isTrue(ended.output.length < Resources.maximumCheckedOutput);
  }

  @TestMethod
  public async saysWhatPassedBeforeAFailure(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    const run = this.runAsync(work);
    (await this.commandAsync(1)).end(0);
    const tests = await this.commandAsync(2);
    tests.write("1 failed");
    tests.end(1);
    const ended = await run;

    Assert.areEqual("Failed The build passed. The tests failed. 1 failed", `${ended.state} ${ended.text} ${ended.output}`);
  }

  @TestMethod
  @TestData({ test: "node --test" }, "Passed The tests passed.")
  @TestData({ build: "tsc" }, "Passed The build passed.")
  public async runsOneCommandWhenThereIsOnlyOne(scripts: Record<string, string>, text: string): Promise<void> {
    using work = CheckRunnerTests.folder(scripts);
    const run = this.runAsync(work);
    (await this.commandAsync(1)).end(0);

    const ended = await run;

    Assert.areEqual(text, `${ended.state} ${ended.text}`);
  }

  @TestMethod
  public async stopsAtThirtyMinutesForBothTogetherWithWhatTheyLeft(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    const run = this.runAsync(work);
    const build = await this.commandAsync(1);
    this.timer.advance(29 * 60_000);
    build.end(0);
    const tests = await this.commandAsync(2);
    const leftStops: number[] = [];
    tests.endsOnStop = false;
    tests.write("half of them");
    this.timer.advance(59_999);
    const early = tests.stops;
    this.timer.advance(1);
    await this.untilAsync(() => tests.stops > 0);
    tests.end(0, null, null, CheckRunnerTests.left(leftStops));
    const ended = await run;

    Assert.areEqual(0, early);
    Assert.areEqual(1, tests.stops);
    Assert.areEqual(1, leftStops.length);
    Assert.areEqual("Failed The build passed. The limit of 30 minutes was reached, so TeamRun stopped the tests. half of them",
      `${ended.state} ${ended.text} ${ended.output}`);
  }

  @TestMethod
  public async stopsTheRunningCommandAndStartsNoOther(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    const run = this.runAsync(work);
    const build = await this.commandAsync(1);

    this.stopping.abort(new Error("stopped"));
    const stopped = await Assert.throwsAsync(() => run, Error);

    Assert.areEqual("stopped", stopped.message);
    Assert.areEqual("1 1 0", `${build.stops} ${this.starter.started.length} ${this.timer.pending}`);
  }

  @TestMethod
  public async startsNothingWhenItIsStoppedWhileACommandIsPrepared(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc" });
    const commands = await CheckCommandReader.readAsync(work.path);
    const run = new CheckRunner(this.starter, this.timer).runAsync(work.path, [], commands, this.stopping.signal, () => {
      this.stopping.abort(new Error("stopped"));
      return Promise.resolve();
    });

    await Assert.throwsAsync(() => run, Error);

    Assert.areEqual(0, this.starter.started.length);
  }

  @TestMethod
  @TestData("an error", "Failed The build couldn't start. no shell")
  @TestData("a text", "Failed The build couldn't start. no room")
  public async saysWhenACommandCantBePrepared(what: string, text: string): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc" });
    this.starter.unprepared = what === "an error" ? new Error("no shell") : "no room";

    const ended = await this.runAsync(work);

    Assert.areEqual(text, `${ended.state} ${ended.text} ${ended.output}`);
  }

  @TestMethod
  public async saysWhenAStartedCommandFailsToStart(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    const run = this.runAsync(work);
    (await this.commandAsync(1)).end(0);
    (await this.commandAsync(2)).end(null, null, "not found");
    const ended = await run;

    Assert.areEqual("Failed The build passed. The tests couldn't start. not found", `${ended.state} ${ended.text} ${ended.output}`);
  }

  @TestMethod
  public async runsNoCommandThatChangedMeanwhile(): Promise<void> {
    using first = CheckRunnerTests.folder({ build: "tsc", test: "node --test" });
    const commands = await CheckCommandReader.readAsync(first.path);
    CheckRunnerTests.write(first, { build: "tsc && other", test: "node --test" });
    const never = await new CheckRunner(this.starter, this.timer).runAsync(first.path, [], commands, this.stopping.signal, t => this.show(t));
    CheckRunnerTests.write(first, { build: "tsc", test: "node --test" });
    const run = this.runAsync(first);
    const build = await this.commandAsync(1);
    CheckRunnerTests.write(first, { build: "tsc", test: "other" });
    build.end(0);
    const half = await run;

    Assert.areEqual("None Nothing was built or tested, as the commands for it or their folder changed.", `${never.state} ${never.text}`);
    Assert.areEqual("None The build passed. The tests didn't run, as the command for them or its folder changed.", `${half.state} ${half.text}`);
    Assert.areEqual(1, this.starter.started.length);
  }

  @TestMethod
  public async neverSaysPassedWhenAFileOfTheWorkChangedDuringTheRun(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc" });
    writeFileSync(join(work.path, "cart.ts"), "one\n");
    const run = this.runAsync(work, ["cart.ts"]);
    const build = await this.commandAsync(1);
    writeFileSync(join(work.path, "cart.ts"), "two\n");
    build.end(0);
    const ended = await run;

    Assert.areEqual("None Files changed during the build or the tests, so TeamRun can't say how this change does.", `${ended.state} ${ended.text}`);
  }

  @TestMethod
  public async runsNothingWithoutAgreedCommandsOrAWayToStartThem(): Promise<void> {
    using work = CheckRunnerTests.folder({ build: "tsc" });
    const commands = await CheckCommandReader.readAsync(work.path);

    const without = await new CheckRunner(this.starter, this.timer).runAsync(work.path, [], null, this.stopping.signal, t => this.show(t));
    const unable = await new CheckRunner(null, this.timer).runAsync(work.path, [], commands, this.stopping.signal, t => this.show(t));

    Assert.areEqual("None Nothing was built or tested.", `${without.state} ${without.text}`);
    Assert.areEqual("None Nothing was built or tested.", `${unable.state} ${unable.text}`);
    Assert.areEqual(0, this.starter.started.length + this.shown.length);
  }

  private async runAsync(work: TemporaryDataDirectory, files: readonly string[] = []): Promise<CheckedRun> {
    return new CheckRunner(this.starter, this.timer).runAsync(work.path, files, await CheckCommandReader.readAsync(work.path), this.stopping.signal,
      t => this.show(t));
  }

  private show(run: CheckedRun): Promise<void> {
    this.shown.push(run.text);
    return Promise.resolve();
  }

  private async commandAsync(count: number): Promise<FakeCommand> {
    await this.untilAsync(() => this.starter.started.length >= count);
    const command = this.starter.started[count - 1];
    Assert.isDefined(command);
    return command;
  }

  private async untilAsync(condition: () => boolean): Promise<void> {
    while (!condition())
      await ChangeSignal.next();
  }

  private static left(stops: number[]): LeftWork {
    return new LeftWork(Promise.resolve(true), () => {
      stops.push(1);
      return Promise.resolve([]);
    }, () => undefined);
  }

  private static folder(scripts: Record<string, string>): TemporaryDataDirectory {
    const work = new TemporaryDataDirectory("shop");
    CheckRunnerTests.write(work, scripts);
    return work;
  }

  private static write(work: TemporaryDataDirectory, scripts: Record<string, string>): void {
    mkdirSync(work.path, { recursive: true });
    writeFileSync(join(work.path, "package.json"), JSON.stringify({ scripts }));
  }
}

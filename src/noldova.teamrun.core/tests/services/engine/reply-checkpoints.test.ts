/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ReplyCheckpoints, Resources, TimeoutException, WorkFolder } from "@noldova/teamrun.core";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeCheckpoints } from "../../fixtures/fake-checkpoints.fixture.js";

@TestClass
export class ReplyCheckpointsTests {
  private static readonly DEADLINE: number = 50;

  @TestMethod
  public async endsACaptureTheModuleNeverAnswersAtItsDeadlineAndAbortsTheCall(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { checkpoints, folder, service } = ReplyCheckpointsTests.create(host);
    service.holds = "capture";
    service.isAbortIgnored = true;

    const error = await Assert.throwsAsync(() => checkpoints.captureAsync(folder, "r1"), TimeoutException);

    Assert.areEqual(Resources.captureTimedOut, error.message);
    Assert.areEqual("true", service.signals.map(t => String(t?.aborted)).join(","));
  }

  @TestMethod
  public async endsAReplysEvidenceTheModuleNeverComparesAtItsDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { checkpoints, folder, service } = ReplyCheckpointsTests.create(host);
    const captured = await checkpoints.captureAsync(folder, "r1");
    service.holds = "compare";
    service.isAbortIgnored = true;

    const error = await Assert.throwsAsync(() => checkpoints.changesSinceAsync(folder, captured.checkpoint?.id ?? String.empty, () => false), TimeoutException);

    Assert.areEqual(Resources.compareTimedOut, error.message);
    Assert.areEqual(1, service.compares.length);
  }

  @TestMethod
  public async refusesARestoreWhosePreviewTheModuleNeverAnswersAndRestoresNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { checkpoints, folder, service } = ReplyCheckpointsTests.create(host);
    const captured = await checkpoints.captureAsync(folder, "r1");
    service.holds = "preview";
    service.isAbortIgnored = true;

    const restore = await checkpoints.restoreAsync(folder, captured.checkpoint?.id ?? String.empty, null);

    Assert.areEqual(`null ${Resources.previewTimedOut}`, `${restore.files} ${restore.refusal}`);
    Assert.areEqual(0, service.restores.length);
  }

  @TestMethod
  public async refusesARestorePastItsDeadlineAndAnotherOfTheFolderWhileTheFirstStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { checkpoints, folder, service } = ReplyCheckpointsTests.create(host);
    const captured = await checkpoints.captureAsync(folder, "r1");
    writeFileSync(join(folder.path, "notes.md"), "changed\n");
    service.holds = "restore";
    service.isAbortIgnored = true;

    const late = await checkpoints.restoreAsync(folder, captured.checkpoint?.id ?? String.empty, null);
    const second = await checkpoints.restoreAsync(folder, captured.checkpoint?.id ?? String.empty, null);

    Assert.areEqual(`null ${Resources.restoreTimedOut}`, `${late.files} ${late.refusal}`);
    Assert.areEqual(`null ${Resources.restoreStillRunningRefusal}`, `${second.files} ${second.refusal}`);
    Assert.areEqual("1 1 true", `${service.previews.length} ${service.restores.length} ${String(service.signals.at(-1)?.aborted)}`);
  }

  @TestMethod
  public async endsADeleteTheModuleNeverAnswersAtTheDeleteDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { checkpoints, folder, service } = ReplyCheckpointsTests.create(host);
    service.holds = "delete";
    service.isAbortIgnored = true;

    const error = await Assert.throwsAsync(() => checkpoints.deleteAsync(folder), TimeoutException);

    Assert.areEqual(Resources.deleteTimedOut, error.message);
    Assert.areEqual("true", service.signals.map(t => String(t?.aborted)).join(","));
  }

  @TestMethod
  public async endsACallWithTheCallersReasonWhenTheCallerStopsItBeforeTheDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const { folder, service } = ReplyCheckpointsTests.create(host);
    const checkpoints = new ReplyCheckpoints(service);
    const stop = new AbortController();
    service.holds = "capture";
    service.isAbortIgnored = true;
    const capturing = checkpoints.captureAsync(folder, "r1", stop.signal);

    stop.abort(new RangeError("Stopped."));

    const error = await Assert.throwsAsync(() => capturing, RangeError);
    Assert.areEqual("Stopped.", error.message);
  }

  @TestMethod
  public async waitsTwoMinutesForTheModuleAndTenSecondsForADelete(): Promise<void> {
    Assert.areEqual("120000 10000", `${Resources.checkpointDeadline} ${Resources.checkpointDeleteDeadline}`);
    Assert.isTrue(Resources.restoreTimedOut.includes("120 seconds"));
    Assert.isTrue(Resources.deleteTimedOut.includes("10 seconds"));
  }

  private static create(host: CoreHost): { checkpoints: ReplyCheckpoints; folder: WorkFolder; service: FakeCheckpoints } {
    const path = join(host.directory.path, "work");
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "notes.md"), "first\n");
    const service = new FakeCheckpoints();
    return { checkpoints: new ReplyCheckpoints(service, ReplyCheckpointsTests.DEADLINE, ReplyCheckpointsTests.DEADLINE), folder: new WorkFolder("work", path), service };
  }
}

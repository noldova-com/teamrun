/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { RestoreOutcome } from "@noldova/checkpoints.protocol";
import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type CheckpointRestore, Resources, TimeoutException } from "@noldova/teamrun.core";

import { CheckpointedFolder } from "../../fixtures/checkpointed-folder.fixture.js";
import { CoreHost } from "../../fixtures/core-host.fixture.js";

@TestClass
export class ReplyCheckpointsTests {
  @TestMethod
  public async endsACaptureTheModuleNeverAnswersAtTwoMinutesAndAbortsTheCall(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    work.service.holds = "capture";
    work.service.isAbortIgnored = true;
    const capturing = work.checkpoints.captureAsync(work.folder, "r1");
    work.timer.advance(Resources.checkpointDeadline - 1);
    const left = `${work.timer.pendingWithin(0)} ${work.timer.pendingWithin(1)}`;

    work.timer.advance(1);

    const error = await Assert.throwsAsync(() => capturing, TimeoutException);
    Assert.areEqual(`0 1 ${Resources.captureTimedOut}`, `${left} ${error.message}`);
    Assert.areEqual("true", work.service.signals.map(t => String(t?.aborted)).join(","));
  }

  @TestMethod
  public async endsAReplysEvidenceTheModuleNeverComparesAtItsDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    work.service.holds = "compare";
    work.service.isAbortIgnored = true;
    const comparing = work.checkpoints.changesSinceAsync(work.folder, checkpoint, () => false);

    work.timer.advance(Resources.checkpointDeadline);

    const error = await Assert.throwsAsync(() => comparing, TimeoutException);
    Assert.areEqual(Resources.compareTimedOut, error.message);
    Assert.areEqual(1, work.service.compares.length);
  }

  @TestMethod
  public async refusesARestoreWhosePreviewTheModuleNeverAnswersAndRestoresNothing(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const checkpoint = await work.captureAsync();
    work.service.holds = "preview";
    work.service.isAbortIgnored = true;
    const restoring = work.checkpoints.restoreAsync(work.folder, checkpoint, null);

    work.timer.advance(Resources.checkpointDeadline);

    const restore = await restoring;
    Assert.areEqual(`null ${Resources.previewTimedOut}`, `${restore.files} ${restore.refusal}`);
    Assert.areEqual(0, work.service.restores.length);
  }

  @TestMethod
  public async refusesARestorePastItsDeadlineAndAnotherOfTheFolderWhileTheFirstStillRuns(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const late = await ReplyCheckpointsTests.leaveARestoreAsync(host, work);

    const second = await work.checkpoints.restoreAsync(work.folder, await work.captureAsync(), null);

    Assert.areEqual(`null ${Resources.restoreTimedOut}`, `${late.files} ${late.refusal}`);
    Assert.areEqual(`null ${Resources.restoreStillRunningRefusal}`, `${second.files} ${second.refusal}`);
    Assert.areEqual("1 1 true", `${work.service.previews.length} ${work.service.restores.length} ${String(work.service.signals.at(2)?.aborted)}`);
  }

  @TestMethod
  public async endsTheHoldOfARestoreLeftPastItsDeadlineOnceItRestoresAndRestoresTheFolderAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    await ReplyCheckpointsTests.leaveARestoreAsync(host, work);
    const ending = work.checkpoints.lateRestoreOf(work.folder);
    Assert.isNotNull(ending);
    work.service.holds = null;

    work.service.settleHeldRestores(null);

    const ended = await ending;
    const again = await ReplyCheckpointsTests.restoreChangedAsync(work);
    Assert.areEqual(`${RestoreOutcome.Restored.value} null 1 null`, `${ended} ${String(work.checkpoints.lateRestoreOf(work.folder))} ${again.files} ${again.refusal}`);
  }

  @TestMethod
  public async endsTheHoldOfARestoreLeftPastItsDeadlineOnceItFailsAndRestoresTheFolderAgain(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    await ReplyCheckpointsTests.leaveARestoreAsync(host, work);
    const ending = work.checkpoints.lateRestoreOf(work.folder);
    Assert.isNotNull(ending);
    work.service.holds = null;

    work.service.settleHeldRestores(new RangeError("The disk is full."));

    const ended = await ending;
    const again = await ReplyCheckpointsTests.restoreChangedAsync(work);
    Assert.areEqual("RangeError null 1 null", `${ended} ${String(work.checkpoints.lateRestoreOf(work.folder))} ${again.files} ${again.refusal}`);
  }

  @TestMethod
  public async endsADeleteTheModuleNeverAnswersAtTenSeconds(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    work.service.holds = "delete";
    work.service.isAbortIgnored = true;
    const deleting = work.checkpoints.deleteAsync(work.folder);
    work.timer.advance(Resources.checkpointDeleteDeadline - 1);
    const left = `${work.timer.pendingWithin(0)} ${work.timer.pendingWithin(1)}`;

    work.timer.advance(1);

    const error = await Assert.throwsAsync(() => deleting, TimeoutException);
    Assert.areEqual(`0 1 ${Resources.deleteTimedOut}`, `${left} ${error.message}`);
    Assert.areEqual("true", work.service.signals.map(t => String(t?.aborted)).join(","));
  }

  @TestMethod
  public async endsACallWithTheCallersReasonWhenTheCallerStopsItBeforeTheDeadline(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const work = new CheckpointedFolder(host);
    const stop = new AbortController();
    work.service.holds = "capture";
    work.service.isAbortIgnored = true;
    const capturing = work.checkpoints.captureAsync(work.folder, "r1", stop.signal);

    stop.abort(new RangeError("Stopped."));

    const error = await Assert.throwsAsync(() => capturing, RangeError);
    Assert.areEqual("Stopped. 0", `${error.message} ${work.timer.pendingWithin(Resources.checkpointDeadline)}`);
  }

  private static async leaveARestoreAsync(host: CoreHost, work: CheckpointedFolder): Promise<CheckpointRestore> {
    const checkpoint = await work.captureAsync();
    writeFileSync(join(work.folder.path, "notes.md"), "changed\n");
    work.service.holds = "restore";
    work.service.isAbortIgnored = true;
    const restoring = work.checkpoints.restoreAsync(work.folder, checkpoint, null);
    await host.until("the restore", () => work.service.restores.length === 1);
    work.timer.advance(Resources.checkpointDeadline);
    return await restoring;
  }

  private static async restoreChangedAsync(work: CheckpointedFolder): Promise<CheckpointRestore> {
    const checkpoint = await work.captureAsync();
    writeFileSync(join(work.folder.path, "notes.md"), "again\n");
    return await work.checkpoints.restoreAsync(work.folder, checkpoint, null);
  }
}

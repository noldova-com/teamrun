/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { lstatSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import {
  CaptureRequest,
  type CaptureResult,
  type Change,
  ChangeStatus,
  CompareMethod,
  CompareRequest,
  DeleteFolderRequest,
  DeleteStorageRequest,
  ListRequest,
  DiffTarget,
  FolderReference,
  PreviewRequest,
  ReadRequest,
  type ReadResult,
  ReleaseFolderRequest,
  RestoreRequest,
  type RestoreResult
} from "@noldova/checkpoints.protocol";
import "@noldova/context.core";

import { TimeoutException } from "../../exceptions/timeout.exception.js";
import type { ICheckpointsService } from "../../interfaces/i-checkpoints.service.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { CheckpointRestore } from "../../models/checkpoint-restore.js";
import { ReplyEvidence } from "../../models/reply-evidence.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { WorkingTreeChange } from "../../models/working-tree-change.js";
import { Resources } from "../../resources.js";
import { NodeTimer } from "../node-timer.js";
import { GitIgnores } from "./git-ignores.js";

export class ReplyCheckpoints {
  private readonly service: ICheckpointsService;
  private readonly timer: ITimer;
  private readonly ignores: GitIgnores = new GitIgnores();
  private readonly restoring: Map<string, Promise<string>> = new Map();

  public constructor(service: ICheckpointsService, timer: ITimer = new NodeTimer()) {
    this.service = service;
    this.timer = timer;
  }

  public async captureAsync(folder: WorkFolder, replyId: string, signal?: AbortSignal): Promise<CaptureResult> {
    const request = new CaptureRequest(ReplyCheckpoints.referenceOf(folder), Resources.formatCheckpointLabel(replyId));
    return await this.withinAsync(within => this.service.captureAsync(request, within), Resources.checkpointDeadline, Resources.captureTimedOut, signal);
  }

  public async changesSinceAsync(workFolder: WorkFolder, checkpoint: string, isReported: (path: string) => boolean,
    signal?: AbortSignal, turnStarted: number = Number.POSITIVE_INFINITY, maximumLines: number = Resources.maximumDiffLines): Promise<ReplyEvidence> {
    return await this.withinAsync(within => this.compareAsync(workFolder, checkpoint, isReported, within, turnStarted, maximumLines),
      Resources.checkpointDeadline, Resources.compareTimedOut, signal);
  }

  public async restoreAsync(workFolder: WorkFolder, checkpoint: string, files: readonly string[] | null): Promise<CheckpointRestore> {
    if (this.restoring.has(workFolder.path))
      return CheckpointRestore.refused(Resources.restoreStillRunningRefusal);
    const folder = ReplyCheckpoints.referenceOf(workFolder);
    const scope = Object.isNull(files) ? null : ReplyCheckpoints.scopeOf(workFolder.path, files);
    try {
      const previewed = await this.withinAsync(within => this.service.previewRestoreAsync(new PreviewRequest(folder, checkpoint, scope), within),
        Resources.checkpointDeadline, Resources.previewTimedOut);
      if (Object.isNull(previewed.plan))
        return CheckpointRestore.refused(Resources.formatRestoreRefusal(previewed.outcome.value));
      const plan = previewed.plan;
      const restored = await this.withinAsync(within => this.service.restoreAsync(new RestoreRequest(folder, plan), within),
        Resources.checkpointDeadline, Resources.restoreTimedOut, undefined, running => this.holdUntilSettled(workFolder.path, running));
      return restored.outcome.isRestored ? CheckpointRestore.restored(plan.steps.length)
        : CheckpointRestore.refused(Resources.formatRestoreRefusal(restored.outcome.value));
    }
    catch (error) {
      if (error instanceof TimeoutException)
        return CheckpointRestore.refused(error.message);
      throw error;
    }
  }

  public lateRestoreOf(workFolder: WorkFolder): Promise<string> | null {
    return this.restoring.get(workFolder.path) ?? null;
  }

  public async countAsync(folder: WorkFolder, signal?: AbortSignal): Promise<number> {
    const request = new ListRequest(ReplyCheckpoints.referenceOf(folder));
    const listed = await this.withinAsync(within => this.service.listAsync(request, within), Resources.checkpointListDeadline, Resources.listTimedOut, signal);
    return listed.checkpoints.length;
  }

  public async deleteAsync(folder: WorkFolder, signal?: AbortSignal): Promise<boolean> {
    const request = new DeleteFolderRequest(ReplyCheckpoints.referenceOf(folder));
    const deleted = await this.withinAsync(within => this.service.deleteFolderAsync(request, within), Resources.checkpointDeleteDeadline, Resources.deleteTimedOut, signal);
    return deleted.outcome.value === Resources.checkpointsDeleted;
  }

  public async deleteStoredAsync(id: string, signal?: AbortSignal): Promise<boolean> {
    const request = new DeleteStorageRequest(id);
    const deleted = await this.withinAsync(within => this.service.deleteStorageAsync(request, within), Resources.checkpointDeleteDeadline, Resources.deleteTimedOut, signal);
    return deleted.outcome.value === Resources.checkpointsDeleted;
  }

  public async releaseAsync(folder: WorkFolder, signal?: AbortSignal): Promise<void> {
    await this.service.releaseFolderAsync(new ReleaseFolderRequest(ReplyCheckpoints.referenceOf(folder)), signal);
  }

  private async compareAsync(workFolder: WorkFolder, checkpoint: string, isReported: (path: string) => boolean,
    signal: AbortSignal, turnStarted: number, maximumLines: number): Promise<ReplyEvidence> {
    const folder = ReplyCheckpoints.referenceOf(workFolder);
    const compared = await this.service.compareAsync(new CompareRequest(folder, checkpoint, null), signal);
    if (!compared.outcome.isCompared)
      return ReplyEvidence.refused(compared.outcome.value);
    const markers = new Map<string, boolean>();
    const unreported: Change[] = [];
    for (const change of compared.changes) {
      if (isReported(ReplyCheckpoints.pathOf(workFolder, change)))
        continue;
      if (change.status === ChangeStatus.Added && await this.inCloneAsync(workFolder.path, change.path, turnStarted, markers, signal))
        continue;
      unreported.push(change);
    }
    const ignored = await this.ignores.ignoredAsync(workFolder.path, unreported.map(t => t.path), signal);
    const shown = unreported.filter(t => !ignored.paths.has(t.path));
    const kept = shown.slice(0, Resources.maximumEvidenceFiles);
    let isComplete = kept.length === shown.length;
    let budget = Resources.maximumEvidenceDiffBytes;
    const changes: WorkingTreeChange[] = [];
    for (const change of kept) {
      const readable = change.status !== ChangeStatus.Unknown;
      const limit = Math.min(Resources.maximumDiffBytes, budget);
      const read = readable && limit > 0 ? await this.readAsync(folder, checkpoint, change, limit, signal) : null;
      budget -= read?.content.length ?? 0;
      const leftOut = readable && (Object.isNull(read) || (read.isCut && limit < Resources.maximumDiffBytes));
      isComplete &&= !leftOut;
      changes.push(new WorkingTreeChange(ReplyCheckpoints.pathOf(workFolder, change), ReplyCheckpoints.kindOf(change),
        ReplyCheckpoints.diffOf(read, maximumLines)));
    }
    return ReplyEvidence.compared(changes, isComplete, ignored.isChecked, compared.changes.length, compared.method.value === CompareMethod.Watch.value);
  }

  private async readAsync(folder: FolderReference, checkpoint: string, change: Change, limit: number, signal: AbortSignal): Promise<ReadResult> {
    return await this.service.readAsync(new ReadRequest(folder, checkpoint, change.path, new DiffTarget(null), limit), signal);
  }

  private holdUntilSettled(path: string, running: Promise<RestoreResult>): void {
    this.restoring.set(path, running.then(t => t.outcome.value, (error: unknown) => Resources.formatFailureKind(error)).finally(() => this.restoring.delete(path)));
  }

  private async withinAsync<T>(run: (signal: AbortSignal) => Promise<T>, deadline: number, timedOut: string, signal?: AbortSignal,
    onLeft?: (running: Promise<T>) => void): Promise<T> {
    const expiry = new AbortController();
    const waiting = new AbortController();
    void this.timer.delayAsync(deadline, waiting.signal).then(() => expiry.abort(new TimeoutException(timedOut)), () => undefined);
    const within = Object.isUndefined(signal) ? expiry.signal : AbortSignal.any([signal, expiry.signal]);
    const { promise: stopped, reject } = Promise.withResolvers<never>();
    const stop = (): void => reject(within.reason);
    let running: Promise<T> | null = null;
    try {
      running = run(within);
      if (within.aborted)
        stop();
      else
        within.addEventListener("abort", stop, { once: true });
      return await Promise.race([running, stopped]);
    }
    catch (error) {
      if (within.aborted && !Object.isNull(running))
        onLeft?.(running);
      throw error;
    }
    finally {
      waiting.abort();
      within.removeEventListener("abort", stop);
    }
  }

  private async inCloneAsync(root: string, path: string, since: number, markers: Map<string, boolean>, signal: AbortSignal): Promise<boolean> {
    let folder = root;
    for (const part of path.split(Resources.checkpointPathSeparator).slice(0, -1)) {
      folder = join(folder, part);
      let isClone = markers.get(folder);
      if (Object.isUndefined(isClone)) {
        const marker = lstatSync(join(folder, Resources.gitDirectoryName), { throwIfNoEntry: false });
        isClone = !Object.isUndefined(marker) && (marker.isDirectory() || marker.isFile()) && marker.birthtimeMs >= since
          && await this.ignores.hasHistoryBeforeAsync(folder, since, signal);
        markers.set(folder, isClone);
      }
      if (isClone)
        return true;
    }
    return false;
  }

  private static pathOf(workFolder: WorkFolder, change: Change): string {
    return join(workFolder.path, ...change.path.split(Resources.checkpointPathSeparator));
  }

  private static diffOf(read: ReadResult | null, maximumLines: number): string | null {
    if (Object.isNull(read) || !read.outcome.isRead || read.isCut)
      return null;
    return Buffer.from(read.content).toString(Resources.utf8Encoding).split(Resources.lineSeparator).slice(0, maximumLines)
      .join(Resources.lineSeparator);
  }

  private static kindOf(change: Change): string {
    return change.status === ChangeStatus.Added ? Resources.addKind : change.status === ChangeStatus.Deleted ? Resources.deleteKind : Resources.updateKind;
  }

  private static scopeOf(root: string, files: readonly string[]): readonly string[] {
    const paths = files.map(t => relative(root, resolve(root, t)))
      .filter(t => t !== "" && t !== ".." && !t.startsWith(`..${sep}`) && !isAbsolute(t))
      .map(t => t.split(sep).join(Resources.checkpointPathSeparator))
      .filter(t => !t.includes(Resources.windowsPathSeparator));
    return [...new Set(paths)];
  }

  private static referenceOf(folder: WorkFolder): FolderReference {
    return new FolderReference(folder.id, folder.path);
  }
}

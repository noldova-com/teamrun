/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import {
  CaptureMode,
  CaptureOutcome,
  type CaptureRequest,
  CaptureResult,
  Change,
  ChangeSide,
  ChangeStatus,
  Checkpoint,
  CheckpointList,
  CompareMethod,
  CompareOutcome,
  type CompareRequest,
  CompareResult,
  DeleteFolderOutcome,
  type DeleteFolderRequest,
  DeleteFolderResult,
  type DeleteStorageRequest,
  FinishRestoreOutcome,
  type FinishRestoreRequest,
  FinishRestoreResult,
  type FilesNotPutBack,
  type FolderUsage,
  type ListRequest,
  PathKind,
  PreviewOutcome,
  type PreviewRequest,
  PreviewResult,
  ReadOutcome,
  type ReadRequest,
  ReadResult,
  type ReleaseFolderRequest,
  RestoreAction,
  RestoreOutcome,
  RestorePlan,
  type RestoreRequest,
  RestoreResult,
  RestoreStep,
  StorageList,
  UnreadReason
} from "@noldova/checkpoints.protocol";
import { Assert } from "@noldova/context.testing";
import type { ICheckpointStorage, ICheckpointsService } from "@noldova/teamrun.core";

import { ChangeSignal } from "./change-signal.fixture.js";

export class FakeCheckpoints implements ICheckpointsService, ICheckpointStorage {
  private static readonly REPOSITORY_FOLDER: string = ".git";
  private static readonly STATE: string = "0".repeat(64);
  private static readonly CONTENT_LIMIT: number = 1024 * 1024 * 1024;

  public readonly stored: FolderUsage[] = [];
  public onStorage: (() => Promise<void>) | null = null;
  public readonly finishes: FinishRestoreRequest[] = [];
  public finished: FinishRestoreResult = new FinishRestoreResult(FinishRestoreOutcome.Restored, [], []);
  public onFinish: (() => Promise<void>) | null = null;
  public notPutBack: readonly FilesNotPutBack[] = [];
  public leftFolders: readonly string[] = [];
  public readonly captures: CaptureRequest[] = [];
  public readonly compares: CompareRequest[] = [];
  public readonly reads: ReadRequest[] = [];
  public readonly previews: PreviewRequest[] = [];
  public readonly restores: RestoreRequest[] = [];
  public readonly deletes: DeleteFolderRequest[] = [];
  public readonly storageDeletes: DeleteStorageRequest[] = [];
  public readonly lists: ListRequest[] = [];
  public readonly releases: ReleaseFolderRequest[] = [];
  public releaseError: Error | null = null;
  public releaseGate: Promise<void> | null = null;
  public releasesAnswered: number = 0;
  public listError: Error | null = null;
  public deleteError: Error | null = null;
  public deleteOutcome: DeleteFolderOutcome = DeleteFolderOutcome.Deleted;
  public captureError: Error | null = null;
  public compareError: Error | null = null;
  public previewError: Error | null = null;
  public restoreError: Error | null = null;
  public captureOutcome: CaptureOutcome | null = null;
  public compareOutcome: CompareOutcome | null = null;
  public compareGate: Promise<void> | null = null;
  public compareMethod: CompareMethod = CompareMethod.Walk;
  public holds: "capture" | "compare" | "preview" | "restore" | "delete" | "release" | "list" | null = null;
  public isAbortIgnored: boolean = false;
  public previewGate: (() => Promise<void>) | null = null;
  public readonly signals: (AbortSignal | undefined)[] = [];
  public readBytes: number = 0;
  public previewOutcome: PreviewOutcome | null = null;
  public restoreOutcome: RestoreOutcome | null = null;
  public readonly statuses: Map<string, ChangeStatus> = new Map();
  private readonly checkpoints: Map<string, Map<string, Buffer>> = new Map();
  private readonly folders: Map<string, Checkpoint[]> = new Map();
  private readonly heldCaptures: ((error: Error | null) => void)[] = [];
  private readonly heldRestores: ((error: Error | null) => void)[] = [];
  private taken: number = 0;

  public captureAsync(request: CaptureRequest, signal?: AbortSignal): Promise<CaptureResult> {
    this.captures.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (signal?.aborted === true)
      return Promise.reject(signal.reason);
    if (this.holds === "capture") {
      const held = this.holdAsync<CaptureResult>(signal);
      const { promise: settled, resolve, reject } = Promise.withResolvers<CaptureResult>();
      this.heldCaptures.push(error => Object.isNull(error)
        ? resolve(new CaptureResult(CaptureOutcome.Captured, this.take(request.label), null, null)) : reject(error));
      return Promise.race([held, settled]);
    }
    if (!Object.isNull(this.captureError))
      return Promise.reject(this.captureError);
    if (!Object.isNull(this.captureOutcome))
      return Promise.resolve(FakeCheckpoints.refusalOf(this.captureOutcome));
    if (!existsSync(request.folder.path))
      return Promise.resolve(new CaptureResult(CaptureOutcome.FolderMissing, null, null, null));
    const checkpoint = this.take(request.label);
    this.checkpoints.set(checkpoint.id, FakeCheckpoints.filesOf(request.folder.path));
    this.folders.set(request.folder.identity, [checkpoint, ...this.folders.get(request.folder.identity) ?? []]);
    return Promise.resolve(new CaptureResult(CaptureOutcome.Captured, checkpoint, null, null));
  }

  public compareAsync(request: CompareRequest, signal?: AbortSignal): Promise<CompareResult> {
    this.compares.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (signal?.aborted === true)
      return Promise.reject(signal.reason);
    if (!Object.isNull(this.compareError))
      return Promise.reject(this.compareError);
    if (this.holds === "compare")
      return this.holdAsync(signal);
    if (!Object.isNull(this.compareGate))
      return this.compareGate.then(() => this.compared(request));
    return this.compared(request);
  }

  private compared(request: CompareRequest): Promise<CompareResult> {
    if (!Object.isNull(this.compareOutcome))
      return Promise.resolve(new CompareResult(this.compareOutcome, []));
    const before = this.checkpoints.get(request.from);
    if (!existsSync(request.folder.path))
      return Promise.resolve(new CompareResult(CompareOutcome.FolderMissing, []));
    if (Object.isUndefined(before))
      return Promise.resolve(new CompareResult(CompareOutcome.CheckpointMissing, []));
    const changes = FakeCheckpoints.changesOf(before, FakeCheckpoints.filesOf(request.folder.path)).map(([path, status]) => {
      const given = this.statuses.get(path) ?? status;
      if (given === ChangeStatus.Unknown)
        return new Change(path, given, null, null, UnreadReason.Denied);
      return new Change(path, given, given === ChangeStatus.Added ? null : FakeCheckpoints.side(before.get(path)),
        given === ChangeStatus.Deleted ? null : FakeCheckpoints.side(readFileSync(join(request.folder.path, path))), null);
    });
    return Promise.resolve(new CompareResult(CompareOutcome.Compared, changes, this.compareMethod));
  }

  public readAsync(request: ReadRequest, signal?: AbortSignal): Promise<ReadResult> {
    this.reads.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (signal?.aborted === true)
      return Promise.reject(signal.reason);
    const before = this.checkpoints.get(request.checkpoint)?.get(request.path) ?? null;
    const location = join(request.folder.path, request.path);
    const after = existsSync(location) ? readFileSync(location) : null;
    if (Object.isNull(before) && Object.isNull(after))
      return Promise.resolve(new ReadResult(ReadOutcome.PathMissing, new Uint8Array(), 0));
    if ([before, after].some(t => !Object.isNull(t) && t.includes(0)))
      return Promise.resolve(new ReadResult(ReadOutcome.Binary, new Uint8Array(), 0));
    const lines = (side: Buffer | null): string[] => Object.isNull(side) || side.length === 0 ? [] : side.toString("utf8").replace(/\n$/u, "").split("\n");
    const removed = lines(before);
    const added = lines(after);
    const diff = Buffer.from([`--- a/${request.path}`, `+++ b/${request.path}`, `@@ -1,${removed.length} +1,${added.length} @@`,
      ...removed.map(t => `-${t}`), ...added.map(t => `+${t}`)].join("\n") + "\n");
    const content = diff.subarray(0, request.limit);
    this.readBytes += content.length;
    return Promise.resolve(new ReadResult(ReadOutcome.Read, content, diff.length));
  }

  public previewRestoreAsync(request: PreviewRequest, signal?: AbortSignal): Promise<PreviewResult> {
    this.previews.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (this.holds === "preview")
      return this.holdAsync(signal);
    if (!Object.isNull(this.previewGate))
      return this.previewGate().then(() => new PreviewResult(PreviewOutcome.CheckpointMissing, null));
    if (!Object.isNull(this.previewError))
      return Promise.reject(this.previewError);
    if (!Object.isNull(this.previewOutcome))
      return Promise.resolve(new PreviewResult(this.previewOutcome, null));
    const files = this.checkpoints.get(request.checkpoint);
    if (!existsSync(request.folder.path))
      return Promise.resolve(new PreviewResult(PreviewOutcome.FolderMissing, null));
    if (Object.isUndefined(files))
      return Promise.resolve(new PreviewResult(PreviewOutcome.CheckpointMissing, null));
    const now = FakeCheckpoints.filesOf(request.folder.path);
    const scope = request.paths;
    const inScope = (path: string): boolean => Object.isNull(scope) || scope.some(t => path === t || path.startsWith(`${t}/`));
    const steps = FakeCheckpoints.changesOf(files, now).filter(([path]) => inScope(path)).map(([path, status]) => status === ChangeStatus.Added
      ? new RestoreStep(path, RestoreAction.Delete, FakeCheckpoints.side(now.get(path)), null)
      : status === ChangeStatus.Deleted ? new RestoreStep(path, RestoreAction.Write, null, FakeCheckpoints.side(files.get(path)))
        : new RestoreStep(path, RestoreAction.Replace, FakeCheckpoints.side(now.get(path)), FakeCheckpoints.side(files.get(path))));
    return Promise.resolve(new PreviewResult(PreviewOutcome.Planned, new RestorePlan(request.checkpoint, steps, [], 0, 0, FakeCheckpoints.STATE, scope)));
  }

  public restoreAsync(request: RestoreRequest, signal?: AbortSignal): Promise<RestoreResult> {
    this.restores.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (this.holds === "restore") {
      const held = this.holdAsync<RestoreResult>(signal);
      const { promise: settled, resolve, reject } = Promise.withResolvers<RestoreResult>();
      this.heldRestores.push(error => Object.isNull(error) ? resolve(new RestoreResult(RestoreOutcome.Restored, this.before(), null)) : reject(error));
      return Promise.race([held, settled]);
    }
    if (!Object.isNull(this.restoreError))
      return Promise.reject(this.restoreError);
    if (!Object.isNull(this.restoreOutcome)) {
      const tooLarge = this.restoreOutcome === RestoreOutcome.TooLarge;
      return Promise.resolve(new RestoreResult(this.restoreOutcome, [RestoreOutcome.Restored, RestoreOutcome.RolledBack].includes(this.restoreOutcome) ? this.before() : null, null,
        tooLarge ? FakeCheckpoints.CONTENT_LIMIT + 1 : null, tooLarge ? FakeCheckpoints.CONTENT_LIMIT : null));
    }
    const files = this.checkpoints.get(request.plan.checkpoint);
    for (const step of request.plan.steps) {
      const location = join(request.folder.path, step.path);
      if (step.action === RestoreAction.Delete)
        rmSync(location);
      else {
        mkdirSync(dirname(location), { recursive: true });
        Assert.isDefined(files);
        const content = files.get(step.path);
        Assert.isDefined(content);
        writeFileSync(location, content);
      }
    }
    return Promise.resolve(new RestoreResult(RestoreOutcome.Restored, this.before(), null));
  }

  public listAsync(request: ListRequest, signal?: AbortSignal): Promise<CheckpointList> {
    this.lists.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (this.holds === "list")
      return this.holdAsync(signal);
    if (!Object.isNull(this.listError))
      return Promise.reject(this.listError);
    return Promise.resolve(new CheckpointList(this.folders.get(request.folder.identity) ?? []));
  }

  public async storageAsync(): Promise<StorageList> {
    await this.onStorage?.();
    return new StorageList(this.stored);
  }

  public async finishRestoreAsync(request: FinishRestoreRequest): Promise<FinishRestoreResult> {
    this.finishes.push(request);
    await this.onFinish?.();
    return this.finished;
  }

  public deleteStorageAsync(request: DeleteStorageRequest): Promise<DeleteFolderResult> {
    this.storageDeletes.push(request);
    if (!Object.isNull(this.deleteError))
      return Promise.reject(this.deleteError);
    return Promise.resolve(new DeleteFolderResult(this.deleteOutcome));
  }

  public deleteFolderAsync(request: DeleteFolderRequest, signal?: AbortSignal): Promise<DeleteFolderResult> {
    this.deletes.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (this.holds === "delete")
      return this.holdAsync(signal);
    if (!Object.isNull(this.deleteError))
      return Promise.reject(this.deleteError);
    return Promise.resolve(new DeleteFolderResult(this.deleteOutcome, this.notPutBack, this.leftFolders));
  }

  public releaseFolderAsync(request: ReleaseFolderRequest, signal?: AbortSignal): Promise<void> {
    this.releases.push(request);
    this.signals.push(signal);
    ChangeSignal.notify();
    if (this.holds === "release")
      return this.holdAsync(signal);
    if (!Object.isNull(this.releaseError))
      return Promise.reject(this.releaseError);
    if (!Object.isNull(this.releaseGate))
      return this.releaseGate.then(() => { this.releasesAnswered += 1; });
    return Promise.resolve();
  }

  public settleHeldCaptures(error: Error | null): void {
    for (const settle of this.heldCaptures.splice(0))
      settle(error);
  }

  public settleHeldRestores(error: Error | null): void {
    for (const settle of this.heldRestores.splice(0))
      settle(error);
  }

  private take(label: string | null): Checkpoint {
    this.taken++;
    return new Checkpoint(`00000000-0000-7000-8000-${String(this.taken).padStart(12, "0")}`, new Date(), CaptureMode.EveryFile, label, []);
  }

  private before(): Checkpoint {
    return this.take(null);
  }

  private holdAsync<T>(signal: AbortSignal | undefined): Promise<T> {
    return new Promise((_, reject) => {
      if (!this.isAbortIgnored)
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  }

  private static refusalOf(outcome: CaptureOutcome): CaptureResult {
    if (outcome === CaptureOutcome.LowDiskSpace)
      return new CaptureResult(outcome, null, 1_024, 4_096);
    if (outcome === CaptureOutcome.TooLarge)
      return new CaptureResult(outcome, null, null, null, FakeCheckpoints.CONTENT_LIMIT * 2, FakeCheckpoints.CONTENT_LIMIT);
    return new CaptureResult(outcome, null, null, null);
  }

  private static filesOf(folder: string): Map<string, Buffer> {
    const files = new Map<string, Buffer>();
    if (!existsSync(folder))
      return files;
    const walk = (current: string): void => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const location = join(current, entry.name);
        if (entry.isDirectory()) {
          if (entry.name !== FakeCheckpoints.REPOSITORY_FOLDER)
            walk(location);
        }
        else if (entry.isFile())
          files.set(relative(folder, location).split(/[\\/]/u).join("/"), readFileSync(location));
      }
    };
    walk(folder);
    return files;
  }

  private static changesOf(before: Map<string, Buffer>, after: Map<string, Buffer>): [string, ChangeStatus][] {
    const changes: [string, ChangeStatus][] = [];
    for (const [path, content] of before) {
      const now = after.get(path);
      if (Object.isUndefined(now))
        changes.push([path, ChangeStatus.Deleted]);
      else if (!now.equals(content))
        changes.push([path, ChangeStatus.Modified]);
    }
    for (const path of after.keys())
      if (!before.has(path))
        changes.push([path, ChangeStatus.Added]);
    return changes.sort(([a], [b]) => a.localeCompare(b));
  }

  private static side(content: Buffer | undefined): ChangeSide {
    return new ChangeSide(PathKind.File, content?.length ?? 0, !(content?.includes(0) ?? false));
  }
}

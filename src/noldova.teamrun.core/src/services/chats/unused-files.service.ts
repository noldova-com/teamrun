/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";

import { DeleteFolderOutcome, DeleteFolderRequest, type DeleteFolderResult, DeleteStorageRequest, FinishRestoreOutcome, FinishRestoreRequest,
  FolderReference, type FolderUsage } from "@noldova/checkpoints.protocol";
import { Dictionary, KeyValuePair } from "@noldova/context.collections";
import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { ServiceException } from "@noldova/teamrun.services";
import { ChatScratchCleanResult, ErrorCode, FilesNotPutBack, ScratchItemKind, UnusedCheckpoints, type UnusedCheckpointsDeleteParams,
  UnusedCheckpointsDeleteResult, UnusedCheckpointsFinishOutcome, type UnusedCheckpointsFinishParams, UnusedCheckpointsFinishResult, UnusedCheckpointsOutcome,
  UnusedFiles, type UnusedFilesCleanParams, UnusedFilesKind, type UnusedFilesParams, UnusedItem } from "@noldova/teamrun.protocol";

import { OwedRemovalKind } from "../../enums/owed-removal-kind.js";
import { ScratchTrashOutcome } from "../../enums/scratch-trash-outcome.js";
import type { ICheckpointStorage } from "../../interfaces/i-checkpoint-storage.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IScratchTrash } from "../../interfaces/i-scratch-trash.js";
import type { IUnusedFilesService } from "../../interfaces/i-unused-files.service.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import { AttachmentNames } from "../removals/attachment-names.js";
import { OwnFiles } from "../removals/own-files.js";
import { RealPlaces } from "./real-places.js";
import { ScratchMeter } from "./scratch-meter.js";
import { UsedFolders } from "./used-folders.js";

export class UnusedFilesService implements IUnusedFilesService {
  private static readonly OWED: Readonly<Record<UnusedFilesKind, OwedRemovalKind>> = {
    [UnusedFilesKind.Attachments]: OwedRemovalKind.Attachment,
    [UnusedFilesKind.ChatFolders]: OwedRemovalKind.ChatFolder,
    [UnusedFilesKind.Scratch]: OwedRemovalKind.Scratch,
    [UnusedFilesKind.Pages]: OwedRemovalKind.Pages
  };

  private static readonly FINISHED: Dictionary<FinishRestoreOutcome, UnusedCheckpointsFinishOutcome> = new Dictionary([
    new KeyValuePair(FinishRestoreOutcome.Restored, UnusedCheckpointsFinishOutcome.Finished),
    new KeyValuePair(FinishRestoreOutcome.NoRestore, UnusedCheckpointsFinishOutcome.NotStopped),
    new KeyValuePair(FinishRestoreOutcome.RolledBack, UnusedCheckpointsFinishOutcome.Undone),
    new KeyValuePair(FinishRestoreOutcome.HeldUp, UnusedCheckpointsFinishOutcome.Blocked),
    new KeyValuePair(FinishRestoreOutcome.CleanupHeldUp, UnusedCheckpointsFinishOutcome.OwnFolderLeft),
    new KeyValuePair(FinishRestoreOutcome.FolderMissing, UnusedCheckpointsFinishOutcome.FolderMissing),
    new KeyValuePair(FinishRestoreOutcome.OtherFolder, UnusedCheckpointsFinishOutcome.OtherFolder),
    new KeyValuePair(FinishRestoreOutcome.RecordUnreadable, UnusedCheckpointsFinishOutcome.Unreadable)
  ]);

  private readonly context: DatabaseContext;
  private readonly trash: IScratchTrash | null;
  private readonly checkpoints: ICheckpointStorage | null;
  private readonly startedAt: number;
  private readonly log: ILog | null;
  private readonly places: RealPlaces;
  private readonly meter: ScratchMeter = new ScratchMeter();

  public constructor(context: DatabaseContext, trash: IScratchTrash | null, checkpoints: ICheckpointStorage | null, startedAt: number, log: ILog | null = null,
    places: RealPlaces = new RealPlaces()) {
    this.context = context;
    this.trash = trash;
    this.checkpoints = checkpoints;
    this.startedAt = startedAt;
    this.log = log;
    this.places = places;
  }

  public async readAsync({ kind }: UnusedFilesParams, signal?: AbortSignal): Promise<UnusedFiles> {
    const names = [...await this.namesAsync(kind)];
    const items: UnusedItem[] = [];
    for (let start = 0; start < names.length; start += Resources.scratchReadsAtOnce) {
      signal?.throwIfAborted();
      const found = await Promise.all(names.slice(start, start + Resources.scratchReadsAtOnce).map(t => this.itemAsync(kind, t, signal)));
      items.push(...found.filter(t => !Object.isNull(t)));
    }
    return new UnusedFiles(kind, join(this.context.dataDirectory, Resources.unusedFilesFolders[kind]), items);
  }

  public async cleanAsync({ kind, names }: UnusedFilesCleanParams): Promise<ChatScratchCleanResult> {
    if (Object.isNull(this.trash))
      throw new ServiceException(ErrorCode.Unavailable, Resources.scratchTrashUnavailable, []);
    const moved: string[] = [];
    const refused: string[] = [];
    const unused = await this.namesAsync(kind);
    for (const name of new Set(names)) {
      const isUnused = !Object.isNull(await this.itemAsync(kind, name)) && unused.has(name)
        && (kind === UnusedFilesKind.Attachments || (await this.namesAsync(kind)).has(name));
      const path = isUnused ? this.find(kind, name) : null;
      if (Object.isNull(path))
        continue;
      const outcome = await this.moveAsync(this.trash, path, kind);
      if (outcome === ScratchTrashOutcome.Moved)
        moved.push(name);
      else if (outcome === ScratchTrashOutcome.Refused)
        refused.push(name);
    }
    return new ChatScratchCleanResult(moved, refused);
  }

  public async listCheckpointsAsync(signal?: AbortSignal): Promise<readonly UnusedCheckpoints[]> {
    if (Object.isNull(this.checkpoints))
      return [];
    const { folders } = await this.checkpoints.storageAsync(signal);
    const unused = await this.unusedIdentitiesAsync(folders.map(t => t.identity));
    return folders.filter(t => unused.has(t.identity)).map(t => new UnusedCheckpoints(t.identity, t.path, t.bytes, t.isRestoreStopped));
  }

  public async finishCheckpointsAsync({ id }: UnusedCheckpointsFinishParams): Promise<UnusedCheckpointsFinishResult> {
    const checkpoints = this.checkpoints;
    if (Object.isNull(checkpoints))
      return new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Kept);
    const folder = await UnusedFilesService.folderOfAsync(checkpoints, id);
    if (Object.isUndefined(folder))
      return new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.NotStopped);
    const { path } = folder;
    return await this.aloneAsync(path, async () => {
      if (!(await this.unusedIdentitiesAsync([id])).has(id))
        return new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Kept);
      if (Object.isNull(path))
        return new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Unreadable);
      const { outcome, paths, notPutBack } = await checkpoints.finishRestoreAsync(new FinishRestoreRequest(new FolderReference(id, path)));
      await this.context.notPutBack.removeAsync(id, notPutBack.map(t => t.folder));
      return new UnusedCheckpointsFinishResult(UnusedFilesService.FINISHED.get(outcome), paths, notPutBack.map(t => new FilesNotPutBack(t.folder, t.paths)));
    });
  }

  public async deleteCheckpointsAsync({ id, givesUpRestore }: UnusedCheckpointsDeleteParams): Promise<UnusedCheckpointsDeleteResult> {
    const checkpoints = this.checkpoints;
    if (Object.isNull(checkpoints))
      return new UnusedCheckpointsDeleteResult(UnusedCheckpointsOutcome.Kept);
    const folder = givesUpRestore ? await UnusedFilesService.folderOfAsync(checkpoints, id) : undefined;
    const path = Object.isUndefined(folder) ? null : folder.path;
    return await this.aloneAsync(path, async () => {
      if (!(await this.unusedIdentitiesAsync([id])).has(id))
        return new UnusedCheckpointsDeleteResult(UnusedCheckpointsOutcome.Kept);
      const { outcome, notPutBack, leftFolders } = await (givesUpRestore ? this.giveUpAsync(checkpoints, id, path)
        : checkpoints.deleteStorageAsync(new DeleteStorageRequest(id)));
      await this.context.notPutBack.removeAsync(id, notPutBack.map(t => t.folder));
      return new UnusedCheckpointsDeleteResult(outcome === DeleteFolderOutcome.HeldUp ? UnusedCheckpointsOutcome.HeldUp : UnusedCheckpointsOutcome.Deleted,
        notPutBack.map(t => new FilesNotPutBack(t.folder, t.paths)), leftFolders);
    });
  }

  private giveUpAsync(checkpoints: ICheckpointStorage, id: string, path: string | null): Promise<DeleteFolderResult> {
    const folder = Object.isNull(path) ? this.context.dataDirectory : path;
    return checkpoints.deleteFolderAsync(new DeleteFolderRequest(new FolderReference(id, folder), true));
  }

  private async aloneAsync<T>(path: string | null, actAsync: () => Promise<T>): Promise<T> {
    if (Object.isNull(path) || !existsSync(path))
      return await actAsync();
    const lease = this.context.projectActivity.enter(path);
    try {
      return await actAsync();
    }
    finally {
      this.context.projectActivity.leave(lease);
    }
  }

  private async unusedIdentitiesAsync(identities: readonly string[]): Promise<ReadonlySet<string>> {
    const used = await UsedFolders.readAsync(this.context);
    if (Object.isNull(used))
      return new Set();
    const known = new Set([...await this.idsAsync(Resources.selectChatIds), ...await this.idsAsync(Resources.selectProjectIds),
      ...used.paths.map(t => WorkFolder.attached(t).id), ...await this.context.owedRemovals.listAsync(OwedRemovalKind.ChatFolder)]);
    const left = identities.filter(t => Resources.checkpointIdentityPattern.test(t) && !known.has(t));
    if (left.length === 0)
      return new Set();
    const ofReplies = await this.context.messageTable.queryAsync(new MessageQuery(Resources.selectRepliesCheckpointFolders, [JSON.stringify(left)], MessageReach.none));
    const kept = new Set(ofReplies.map(t => t.readString(Resources.idColumn)));
    return new Set(left.filter(t => !kept.has(t)));
  }

  private async moveAsync(trash: IScratchTrash, path: string, kind: UnusedFilesKind): Promise<ScratchTrashOutcome> {
    try {
      return await trash.moveAsync(dirname(path), basename(path));
    }
    catch (error) {
      this.log?.write(Resources.formatUnusedItemNotMoved(Resources.unusedFilesFolders[kind], Resources.formatFailureKind(error)));
      return ScratchTrashOutcome.Refused;
    }
  }

  private async itemAsync(kind: UnusedFilesKind, name: string, signal?: AbortSignal): Promise<UnusedItem | null> {
    const path = this.find(kind, name);
    if (Object.isNull(path))
      return null;
    const counted = await this.meter.countFilesAsync(path, signal);
    if (!counted.isWhole || counted.files === 0 || counted.touchedAt >= this.startedAt)
      return null;
    const isFile = kind === UnusedFilesKind.Attachments && !name.includes(Resources.attachmentNameSeparator);
    return new UnusedItem(name, isFile ? ScratchItemKind.File : ScratchItemKind.Folder, counted.size, counted.files, new Date(counted.changedAt).toISOString());
  }

  private async namesAsync(kind: UnusedFilesKind): Promise<ReadonlySet<string>> {
    const chatIds = await this.idsAsync(Resources.selectChatIds);
    const owed = await this.context.owedRemovals.listAsync(UnusedFilesService.OWED[kind]);
    const names = kind === UnusedFilesKind.Attachments ? await this.attachmentNamesAsync(chatIds) : await this.folderNamesAsync(kind, chatIds);
    return new Set(names.filter(t => !owed.some(u => u === t || u.startsWith(`${t}${Resources.attachmentNameSeparator}`))));
  }

  private async folderNamesAsync(kind: UnusedFilesKind, chatIds: ReadonlySet<string>): Promise<readonly string[]> {
    const used = await (await UsedFolders.readAsync(this.context))?.namesInAsync(join(this.context.dataDirectory, Resources.unusedFilesFolders[kind]),
      this.places);
    if (Object.isUndefined(used) || Object.isNull(used) || used.has(String.empty))
      return [];
    return (await this.entriesAsync(kind, null, true)).filter(t => !chatIds.has(t) && !used.has(t.toLowerCase()));
  }

  private async attachmentNamesAsync(chatIds: ReadonlySet<string>): Promise<readonly string[]> {
    const names: string[] = [];
    for (const folder of [Resources.attachmentDraftFilesDirectoryName, Resources.attachmentWaitingFilesDirectoryName])
      for (const chatId of await this.entriesAsync(UnusedFilesKind.Attachments, folder, true))
        if (!chatIds.has(chatId))
          names.push(`${folder}${Resources.attachmentNameSeparator}${chatId}`);
    const table = this.context.messageTable;
    if ((await table.queryAsync(new MessageQuery(Resources.selectUnreadableAttachments, [], MessageReach.none))).length > 0)
      return names;
    const sent = new Set((await table.queryAsync(new MessageQuery(Resources.selectAttachmentPaths, [], MessageReach.none)))
      .map(t => t.readString(Resources.pathColumn).replace(Resources.attachmentFolderPattern, String.empty)));
    if ([...sent].some(t => !AttachmentNames.isName(t)))
      return names;
    return [...names, ...(await this.entriesAsync(UnusedFilesKind.Attachments, null, false)).filter(t => UnusedFilesService.isAttachment(t) && !sent.has(t))];
  }

  private async entriesAsync(kind: UnusedFilesKind, folder: string | null, isFolder: boolean): Promise<readonly string[]> {
    const path = this.find(kind, folder);
    if (Object.isNull(path))
      return [];
    return (await readdir(path, { withFileTypes: true })).filter(t => isFolder ? t.isDirectory() : t.isFile()).map(t => t.name);
  }

  private find(kind: UnusedFilesKind, name: string | null): string | null {
    try {
      return OwnFiles.find(this.context.dataDirectory, [Resources.unusedFilesFolders[kind],
        ...Object.isNull(name) ? [] : name.split(Resources.attachmentNameSeparator)]);
    }
    catch {
      return null;
    }
  }

  private async idsAsync(statement: string): Promise<ReadonlySet<string>> {
    return new Set((await this.context.database.connection.queryAsync(new SqlQuery(statement))).map(t => t.readString(Resources.idColumn)));
  }

  private static async folderOfAsync(checkpoints: ICheckpointStorage, id: string): Promise<FolderUsage | undefined> {
    return (await checkpoints.storageAsync()).folders.find(t => t.identity === id);
  }

  private static isAttachment(name: string): boolean {
    const extension = extname(name);
    return Resources.guidPattern.test(basename(name, extension)) && (extension === String.empty || Resources.attachmentExtensionPattern.test(extension));
  }
}

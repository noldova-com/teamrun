/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Event, EventName, type Message, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IMessagesService } from "../../interfaces/i-messages.service.js";
import type { IOwedComparisons } from "../../interfaces/i-owed-comparisons.js";
import type { IPreparedUpdates } from "../../interfaces/i-prepared-updates.js";
import type { EvidenceDetail } from "../../models/evidence-detail.js";
import { OpenComparison } from "../../models/open-comparison.js";
import { OwedComparison } from "../../models/owed-comparison.js";
import type { ReplyEvidence } from "../../models/reply-evidence.js";
import { Resources } from "../../resources.js";
import { ChatScratchFolders } from "../chats/chat-scratch-folders.js";
import type { DatabaseContext } from "../database-context.js";
import { AbortableWait } from "./abortable-wait.js";
import { CommandWrites } from "./command-writes.js";
import type { EngineServices } from "./engine-services.js";
import { EvidenceDetails } from "./evidence-details.js";
import type { ReplyCheckpoints } from "./reply-checkpoints.js";
import { ReplyRun } from "./reply-run.js";
import { ToolPaths } from "./tool-paths.js";
import { ToolWindows } from "./tool-windows.js";

export class OwedComparisons implements IOwedComparisons {
  private readonly context: DatabaseContext;
  private readonly messages: IMessagesService;
  private readonly events: IEventSink;
  private readonly log: ILog | null;
  private readonly checkpoints: ReplyCheckpoints | null;
  private readonly updates: IPreparedUpdates;
  private reading: Promise<readonly OpenComparison[]> = Promise.resolve([]);

  public constructor(services: EngineServices, updates: IPreparedUpdates) {
    this.context = services.context;
    this.messages = services.messages;
    this.events = services.events;
    this.log = services.log;
    this.checkpoints = services.checkpoints;
    this.updates = updates;
  }

  public async oweAsync(owed: OwedComparison): Promise<boolean> {
    try {
      await this.context.database.connection.executeAsync(new SqlQuery(Resources.oweComparison, [owed.replyId, JSON.stringify(owed.toJson())]));
      return true;
    }
    catch (error) {
      this.log?.write(Resources.formatComparisonNotOwed(owed.replyId, Resources.formatFailureKind(error)));
      return false;
    }
  }

  public async settleAsync(signal: AbortSignal): Promise<void> {
    const reading = this.readAsync();
    this.reading = reading;
    for (const comparison of await reading) {
      try {
        if (!signal.aborted)
          await this.settleReplyAsync(comparison.owed, signal);
      }
      catch (error) {
        this.log?.write(Resources.formatChangesNotCompared(comparison.owed.replyId, Resources.formatFailureKind(error)));
      }
      comparison.end();
    }
  }

  public async untilComparedAsync(folders: readonly string[], signal: AbortSignal): Promise<void> {
    const paths = new ToolPaths(folders);
    const keys = folders.map(t => CommandWrites.folderKey(t, paths));
    const near = (await this.reading).filter(t => keys.some(u => OwedComparisons.overlaps(u, CommandWrites.folderKey(t.owed.folder.path, paths))));
    await AbortableWait.untilAsync(Promise.all(near.map(t => t.ended)), signal);
  }

  public async forgetAllAsync(transaction: SqlTransaction): Promise<void> {
    await transaction.executeAsync(new SqlQuery(Resources.deleteOwedComparisons));
  }

  private async readAsync(): Promise<readonly OpenComparison[]> {
    const open: OpenComparison[] = [];
    try {
      for (const row of await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectOwedComparisons)))
        open.push(new OpenComparison(OwedComparison.read(row.readString(Resources.replyIdColumn), row.readString(Resources.comparisonColumn))));
    }
    catch (error) {
      this.log?.write(Resources.formatOwedComparisonsNotRead(Resources.formatFailureKind(error)));
    }
    return open;
  }

  private async settleReplyAsync(owed: OwedComparison, signal: AbortSignal): Promise<void> {
    const replyId = owed.replyId;
    const reply = await this.messages.findAsync(replyId);
    if (Object.isNull(reply) || reply.status === MessageStatus.Pending || reply.status === MessageStatus.Running) {
      await this.context.database.connection.executeAsync(new SqlQuery(Resources.deleteOwedComparison, [replyId]));
      return;
    }
    const root = owed.folder.path;
    const paths = new ToolPaths([root, ...owed.extraFolders]);
    const evidence = await this.compareAsync(reply, owed, paths, signal);
    if (signal.aborted)
      return;
    const noted = await this.context.database.connection.runInTransactionAsync(async transaction => {
      await transaction.executeAsync(new SqlQuery(Resources.deleteOwedComparison, [replyId]));
      const stored = Object.isNull(evidence) ? null : await this.messages.findAsync(replyId, transaction);
      if (Object.isNull(stored) || Object.isNull(evidence))
        return null;
      const details = new EvidenceDetails(stored.details, root, paths);
      const found = [
        ...details.ofChanges(evidence, ToolWindows.of(owed.spans, owed.reportedKeys), owed.stopped),
        ...details.ofCommandFolders(new ChatScratchFolders(this.context.dataDirectory).pathOf(stored.chatId))
      ];
      const changed = OwedComparisons.withDetails(stored, details.uncomparedIndex, found);
      await this.messages.updateAsync(changed, transaction);
      return changed;
    });
    if (!Object.isNull(noted))
      this.events.publish(new Event(EventName.MessageUpdated, noted.toJson()));
  }

  private async compareAsync(reply: Message, owed: OwedComparison, paths: ToolPaths, signal: AbortSignal): Promise<ReplyEvidence | null> {
    if (Object.isNull(this.checkpoints))
      return null;
    const update = this.updates.lastUpdate;
    const reported = new Set(ReplyRun.reportedFiles(reply.details).map(t => CommandWrites.pathKey(t, paths)));
    try {
      const evidence = await this.checkpoints.changesSinceAsync(owed.folder, owed.checkpoint, t => reported.has(CommandWrites.pathKey(t, paths)), signal,
        owed.turnStarted);
      if (Object.isNull(evidence.refusal))
        return evidence;
      this.log?.write(Resources.formatChangesNotCompared(owed.replyId, evidence.refusal));
    }
    catch (error) {
      if (await this.outlastsUpdateAsync(update, signal))
        return await this.compareAsync(reply, owed, paths, signal);
      if (!signal.aborted)
        this.log?.write(Resources.formatChangesNotCompared(owed.replyId, Resources.formatFailureKind(error)));
    }
    return null;
  }

  private async outlastsUpdateAsync(update: number, signal: AbortSignal): Promise<boolean> {
    if (signal.aborted || !this.updates.isUpdating && this.updates.lastUpdate === update)
      return false;
    await AbortableWait.untilAsync(this.updates.untilUpdateEndsAsync(), signal);
    return !signal.aborted;
  }

  private static overlaps(folder: string, other: string): boolean {
    return !CommandWrites.isOutside(folder, other) || !CommandWrites.isOutside(other, folder);
  }

  private static withDetails(message: Message, uncompared: number, found: readonly EvidenceDetail[]): Message {
    const now = new Date().toISOString();
    const details = uncompared < 0 ? message.details
      : [...message.details.slice(0, uncompared), ...message.details.slice(uncompared + 1).map(t => OwedComparisons.movedUp(t, uncompared))];
    return message.withDetails([...details, ...found.map((t, index) => new MessageDetail(details.length + index, t.kind, t.text, t.payload, now))]);
  }

  private static movedUp(detail: MessageDetail, removed: number): MessageDetail {
    const parent = detail.parentSequence;
    return new MessageDetail(detail.sequence - 1, detail.kind, detail.text, detail.payload, detail.createdAt,
      Object.isNull(parent) || parent < removed ? parent : parent - 1, detail.clips, detail.cuts, detail.endedAt);
  }
}

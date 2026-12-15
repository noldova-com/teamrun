/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { DetailEventPayload, DetailKind, Event, EventName, Message, type MessageDetail, PushedRepository, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { IEventListener } from "../../interfaces/i-event-listener.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { IPushRemotes } from "../../interfaces/i-push-remotes.js";
import { BranchPush } from "../../models/branch-push.js";
import type { GitPlace } from "../../models/git-place.js";
import type { PushLogEntry } from "../../models/push-log-entry.js";
import type { PushClaim } from "../../models/push-claim.js";
import type { PushRemote } from "../../models/push-remote.js";
import type { ReplyPushes } from "../../models/reply-pushes.js";
import { Resources } from "../../resources.js";
import type { DatabaseContext } from "../database-context.js";
import type { MessagesService } from "../messages/messages.service.js";
import { PushLogReader } from "./push-log.reader.js";
import { PushStepReader } from "./push-step.reader.js";

export class PushRecorder implements IEventListener {
  private readonly context: DatabaseContext;
  private readonly messages: MessagesService;
  private readonly remotes: IPushRemotes;
  private readonly events: IEventSink;
  private readonly log: ILog;
  private readonly pushing: Map<string, Set<string>> = new Map();
  private readonly waiting: Set<string> = new Set();
  private work: Promise<void> = Promise.resolve();

  public constructor(context: DatabaseContext, messages: MessagesService, remotes: IPushRemotes, events: IEventSink, log: ILog) {
    this.context = context;
    this.messages = messages;
    this.remotes = remotes;
    this.events = events;
    this.log = log;
  }

  public onEvent(event: Event): void {
    if (event.name === EventName.DetailAppended || event.name === EventName.DetailUpdated) {
      const kind = JsonReader.fromValue(event.payload).readObject(ProtocolResources.detailField).readString(ProtocolResources.kindField);
      if (kind !== DetailKind.Command && kind !== DetailKind.Note)
        return;
      const payload = DetailEventPayload.fromJson(event.payload);
      this.noteStep(payload.messageId, payload.detail);
    }
    else if (event.name === EventName.MessageUpdated && this.pushing.size > 0) {
      const message = Message.fromJson(event.payload);
      if (!Object.isNull(message.endedAt) && this.pushing.delete(message.id))
        this.queue(message.id);
    }
  }

  public async whenIdleAsync(): Promise<void> {
    await this.work;
  }

  public async recordAsync(reply: Message): Promise<void> {
    const folders = await this.foldersOfAsync(reply.chatId);
    const [home] = folders;
    if (Object.isUndefined(home))
      return;
    const pushes = PushStepReader.pushesOf(reply, home);
    if (pushes.steps.length === 0)
      return;
    const reader = new PushLogReader();
    const places: GitPlace[] = [];
    for (const folder of folders)
      places.push(...await reader.placesUnderAsync(folder));
    for (const folder of pushes.folders) {
      const place = await reader.placeOfAsync(folder);
      if (!Object.isNull(place))
        places.push(place);
    }
    const log = await reader.readAsync(places, pushes.since);
    for (const folder of log.unread)
      this.log.write(Resources.formatPushLogUnread(folder));
    const own = await reader.placeOfAsync(home);
    const matched = new Set(pushes.steps.flatMap(t => t.matchesOf(log.entries)));
    const found = await this.pushesOfAsync(reply, [...matched], own?.gitFolder ?? null);
    const claims = await this.saveAsync(reply, pushes, found);
    for (const pullRequest of claims.flatMap(t => t.released))
      this.events.publish(new Event(EventName.PullRequestReleased, pullRequest.toJson()));
    for (const repository of new Map(claims.map(t => [JSON.stringify([t.push.host, t.push.path]), t.push])).values())
      this.events.publish(new Event(EventName.BranchPushed, new PushedRepository(repository.host, repository.path).toJson()));
  }

  private noteStep(messageId: string, detail: MessageDetail): void {
    const started = PushStepReader.startedIdOf(detail);
    const result = PushStepReader.resultIdOf(detail);
    const calls = this.pushing.get(messageId);
    const isPush = PushStepReader.showsPush(detail);
    if (isPush || !Object.isNull(started))
      this.pushing.set(messageId, new Set([...calls ?? [], ...Object.isNull(started) ? [] : [started]]));
    if (isPush && (!Object.isNull(detail.endedAt) || !Object.isNull(result)) || !Object.isNull(result) && calls?.has(result) === true)
      this.queue(messageId);
  }

  private queue(messageId: string): void {
    if (this.waiting.has(messageId))
      return;
    this.waiting.add(messageId);
    this.work = this.work.then(() => this.recordWaitingAsync(messageId));
  }

  private async recordWaitingAsync(messageId: string): Promise<void> {
    this.waiting.delete(messageId);
    try {
      const reply = await this.messages.findAsync(messageId);
      if (!Object.isNull(reply))
        await this.recordAsync(reply);
    }
    catch (error) {
      this.log.write(Resources.formatPushesNotRecorded(messageId, Resources.formatFailureKind(error)));
    }
  }

  private async foldersOfAsync(chatId: string): Promise<readonly string[]> {
    const [record] = await this.context.database.connection.queryAsync(new SqlQuery(Resources.selectChatWorkFolders, [chatId]));
    return Object.isUndefined(record) ? []
      : [record.readNullableString(Resources.folderColumn) ?? this.context.chatFolders.pathOf(chatId),
        ...JsonReader.parse(record.readString(Resources.jsonColumn)).readStringArray(ProtocolResources.extraFoldersField)];
  }

  private async pushesOfAsync(reply: Message, entries: readonly PushLogEntry[], home: string | null): Promise<readonly BranchPush[]> {
    const remotes = new Map<string, PushRemote | null>();
    const pushes: BranchPush[] = [];
    for (const entry of entries) {
      const key = JSON.stringify([entry.folder, entry.remote]);
      const known = remotes.get(key);
      const remote = Object.isUndefined(known) ? await this.remotes.readAsync(entry.folder, entry.remote) : known;
      remotes.set(key, remote);
      if (!Object.isNull(remote))
        pushes.push(new BranchPush(reply.chatId, reply.teammateId, remote, entry, entry.gitFolder === home));
    }
    return pushes;
  }

  private async saveAsync(reply: Message, read: ReplyPushes, pushes: readonly BranchPush[]): Promise<readonly PushClaim[]> {
    const teammateId = reply.teammateId;
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
      if (!Object.isNull(teammateId))
        for (const step of read.steps.filter(t => t.opensPullRequest))
          await this.context.branchPushes.giveCreatedAsync(reply.chatId, teammateId, new Date(step.startedAt).toISOString(),
            new Date(step.endedAt + Resources.openedPullRequestLag).toISOString(), transaction);
      const claims: PushClaim[] = [];
      for (const push of pushes) {
        const claim = await this.context.branchPushes.addAsync(push, transaction);
        if (!Object.isNull(claim))
          claims.push(claim);
      }
      return claims;
    });
  }
}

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

  public async settleAsync(messageId: string, reader: PushLogReader = new PushLogReader()): Promise<void> {
    let isSettled = false;
    try {
      const reply = await this.messages.findAsync(messageId);
      isSettled = Object.isNull(reply) || await this.recordAsync(reply, reader) && !Object.isNull(reply.endedAt);
    }
    catch (error) {
      this.writeFailure(messageId, error);
    }
    await this.markAsync(messageId, isSettled);
  }

  public async recordAsync(reply: Message, reader: PushLogReader = new PushLogReader()): Promise<boolean> {
    const folders = await this.foldersOfAsync(reply.chatId);
    const [home] = folders;
    if (Object.isUndefined(home))
      return true;
    const pushes = PushStepReader.pushesOf(reply, home);
    if (pushes.steps.length === 0)
      return true;
    const logs = reader.covers(reply.endedAt) ? reader : new PushLogReader();
    const places: GitPlace[] = [];
    for (const folder of folders)
      places.push(...await logs.placesUnderAsync(folder));
    for (const folder of pushes.folders) {
      const place = await logs.placeOfAsync(folder);
      if (!Object.isNull(place))
        places.push(place);
    }
    const log = await logs.readAsync(places, pushes.since);
    for (const folder of log.unread)
      this.log.write(Resources.formatPushLogUnread(folder));
    const teammateId = reply.teammateId;
    if (!Object.isNull(teammateId) && this.context.branchPushes.noteRead(teammateId, places.map(t => t.folder), log.unread))
      this.events.publish(new Event(EventName.TeammatePullRequestsChanged, null));
    const own = await logs.placeOfAsync(home);
    const matched = new Set(pushes.steps.flatMap(t => t.matchesOf(log.entries)));
    const found = await this.pushesOfAsync(reply, [...matched], own?.gitFolder ?? null);
    if (matched.size > 0 && !this.remotes.isReady)
      return false;
    const claims = await this.saveAsync(found);
    for (const pullRequest of claims.flatMap(t => t.released))
      this.events.publish(new Event(EventName.PullRequestReleased, pullRequest.toJson()));
    for (const repository of new Map(claims.map(t => [JSON.stringify([t.push.host, t.push.path]), t.push])).values())
      this.events.publish(new Event(EventName.BranchPushed, new PushedRepository(repository.host, repository.path).toJson()));
    if (claims.length > 0)
      this.events.publish(new Event(EventName.TeammatePullRequestsChanged, null));
    return log.unread.length === 0 || Date.now() - Date.parse(reply.createdAt) > Resources.unreadPushLogLimit;
  }

  private noteStep(messageId: string, detail: MessageDetail): void {
    const started = PushStepReader.startedIdOf(detail);
    const result = PushStepReader.resultIdOf(detail);
    const calls = this.pushing.get(messageId);
    const isPush = PushStepReader.showsPush(detail);
    if (isPush || !Object.isNull(started)) {
      if (Object.isUndefined(calls))
        this.work = this.work.then(() => this.markAsync(messageId, false));
      this.pushing.set(messageId, new Set([...calls ?? [], ...Object.isNull(started) ? [] : [started]]));
    }
    if (isPush && (!Object.isNull(detail.endedAt) || !Object.isNull(result)) || !Object.isNull(result) && calls?.has(result) === true)
      this.queue(messageId);
  }

  private queue(messageId: string): void {
    if (this.waiting.has(messageId))
      return;
    this.waiting.add(messageId);
    this.work = this.work.then(async () => {
      this.waiting.delete(messageId);
      await this.settleAsync(messageId);
    });
  }

  private async markAsync(messageId: string, isSettled: boolean): Promise<void> {
    try {
      await this.context.database.connection.executeAsync(new SqlQuery(isSettled ? Resources.settlePushes : Resources.owePushes, [messageId]));
    }
    catch (error) {
      this.writeFailure(messageId, error);
    }
  }

  private writeFailure(messageId: string, error: unknown): void {
    this.log.write(Resources.formatPushesNotRecorded(messageId, Resources.formatFailureKind(error)));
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

  private async saveAsync(pushes: readonly BranchPush[]): Promise<readonly PushClaim[]> {
    return await this.context.database.connection.runInTransactionAsync(async transaction => {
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

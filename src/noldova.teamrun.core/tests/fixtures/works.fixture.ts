/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { setImmediate } from "node:timers/promises";

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonValue } from "@noldova/context.json";
import { RequestDispatcher, WorksService } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import {
  DetailKind, Event, EventName, Message, MessageAuthor, MessageDetail, type MessageSender, MessageStatus, ObservedSettings, Provenance,
  RequestedSettings, type Work, WorkClearParams
} from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";

export class Works implements AsyncDisposable {
  public readonly service: WorksService;
  public readonly dispatcher: RequestDispatcher;
  public readonly timer: ManualTimer = new ManualTimer();
  private readonly host: CoreHost;
  private readonly sequences: Map<string, number> = new Map();
  private minute: number = 0;

  public constructor(host: CoreHost) {
    this.host = host;
    this.timer.jump(Date.parse("2026-12-30T08:00:00.000Z"));
    this.service = new WorksService(host.context, host.windows, host.events, this.timer, host.log);
    host.events.subscribe(this.service);
    this.dispatcher = new RequestDispatcher(host.kinds, host.providers, host.projects, host.chats, host.messages, host.approvals, host.engine, host.teammates,
      host.events, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, this.service);
  }

  public async askAsync(chatId: string, id: string, sender: MessageSender | null = null, payload: JsonValue | null = null,
    originId: string | null = null): Promise<void> {
    const at = this.next();
    await this.addAsync(new Message(id, chatId, this.sequenceIn(chatId), MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, `Please ${id}`, payload, at)], null, at, null, at, [], null, null, [], sender), originId);
  }

  public async replyAsync(chatId: string, id: string, inReplyTo: string, teammateId: string | null = null,
    payload: JsonValue | null = null): Promise<void> {
    const at = this.next();
    const details = Object.isNull(payload) ? [] : [new MessageDetail(0, DetailKind.Note, "Note", payload, at)];
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    await this.addAsync(new Message(id, chatId, this.sequenceIn(chatId), MessageAuthor.Provider, inReplyTo, MessageStatus.Running, details, provenance, at, at,
      null, [], teammateId, teammateId), null);
  }

  public async endAsync(id: string, status: MessageStatus = MessageStatus.Completed, details: readonly MessageDetail[] = []): Promise<void> {
    const found = await this.host.messages.findAsync(id);
    if (Object.isNull(found))
      throw new Error(`There is no message ${id}.`);
    const ended = found.withDetails([...found.details, ...details]).withStatus(status, this.next());
    await this.host.messages.updateAsync(ended);
    this.host.events.publish(new Event(EventName.MessageUpdated, ended.toJson()));
  }

  public async settleAsync(): Promise<void> {
    await this.tickAsync();
    await this.tickAsync();
  }

  public async tickAsync(): Promise<void> {
    this.timer.advance(1000);
    await this.restAsync();
  }

  public async restAsync(): Promise<void> {
    await setImmediate();
    await this.service.clearAsync(new WorkClearParams([]));
  }

  public async workingAsync(): Promise<string> {
    const rows = await this.host.context.database.connection.queryAsync(new SqlQuery("SELECT w.messageId AS id, w.isFromPerson, "
      + "(SELECT messageId FROM workMessages WHERE workId = w.id AND isReply = 1 ORDER BY rowid DESC LIMIT 1) AS replyId, "
      + "(SELECT group_concat(teammateId, '+') FROM (SELECT teammateId FROM workMessages WHERE workId = w.id AND isReply = 1 AND teammateId IS NOT NULL "
      + "GROUP BY teammateId ORDER BY min(rowid))) AS teammateIds FROM works w WHERE w.endedAt IS NULL ORDER BY w.startedAt DESC, w.rowid DESC"));
    return rows.filter(t => !Object.isNull(t.readNullableString("replyId"))).map(t =>
      `${t.readInteger("isFromPerson") === 1 ? "" : "~"}${t.readString("id")}>${t.readString("replyId")}(${t.readNullableString("teammateIds") ?? ""})`).join();
  }

  public async openAsync(): Promise<string> {
    return (await this.service.listAsync()).replies.map(t => t.id).join();
  }

  public async finishedAsync(): Promise<string> {
    return (await this.service.listAsync()).finished.map(t => Works.textOf(t)).join();
  }

  public async [Symbol.asyncDispose](): Promise<void> {
    await this.service.stopAsync();
  }

  private async addAsync(message: Message, originId: string | null): Promise<void> {
    await this.host.messages.insertAsync(message, undefined, originId);
    this.host.events.publish(new Event(EventName.MessageCreated, message.toJson()));
  }

  private sequenceIn(chatId: string): number {
    const sequence = this.sequences.get(chatId) ?? 0;
    this.sequences.set(chatId, sequence + 1);
    return sequence;
  }

  private next(): string {
    return new Date(this.timer.now() + this.minute++ * 60_000).toISOString();
  }

  private static textOf(work: Work): string {
    return `${work.isFromPerson ? "" : "~"}${work.text.replace("Please ", "")}>${work.replyId}(${work.teammateIds.join("+")})`;
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { DataRecord } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import { JsonReader } from "@noldova/context.json";
import { DetailKind, Event, EventName, Message, MessageAuthor, ReplyDivision, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { IBackgroundReader } from "../../interfaces/i-background.reader.js";
import type { IEventListener } from "../../interfaces/i-event-listener.js";
import type { IEventSink } from "../../interfaces/i-event-sink.js";
import type { ILog } from "../../interfaces/i-log.js";
import type { ITimer } from "../../interfaces/i-timer.js";
import { MessageQuery } from "../../models/message-query.js";
import { MessageReach } from "../../models/message-reach.js";
import { Resources } from "../../resources.js";
import { ConnectionReader } from "../connection.reader.js";
import type { DatabaseContext } from "../database-context.js";
import type { MessagesService } from "../messages/messages.service.js";
import { NodeTimer } from "../node-timer.js";
import { StepPace } from "../step-pace.js";
import { IssueNameReader } from "./issue-name.reader.js";

export class IssueRecorder implements IEventListener {
  private readonly context: DatabaseContext;
  private readonly messages: MessagesService;
  private readonly events: IEventSink;
  private readonly log: ILog;
  private readonly background: IBackgroundReader;
  private readonly pace: StepPace;
  private work: Promise<void> = Promise.resolve();

  public constructor(context: DatabaseContext, messages: MessagesService, events: IEventSink, log: ILog,
    background: IBackgroundReader = new ConnectionReader(context), timer: ITimer = new NodeTimer()) {
    this.context = context;
    this.messages = messages;
    this.events = events;
    this.log = log;
    this.background = background;
    this.pace = new StepPace(timer);
  }

  public onEvent(event: Event): void {
    if (event.name !== EventName.MessageCreated && event.name !== EventName.MessageUpdated)
      return;
    const isReply = JsonReader.fromValue(event.payload).readString(ProtocolResources.authorField) === MessageAuthor.Provider;
    if (isReply && event.name === EventName.MessageUpdated)
      return;
    const message = Message.fromJson(event.payload);
    this.work = this.work.then(async () => {
      try {
        if (isReply ? await this.recordAskedAsync(message.teammateId, message.inReplyTo) : await this.recordSteeredAsync(message))
          this.events.publish(new Event(EventName.TeammateIssuesChanged, null));
      }
      catch (error) {
        this.log.write(Resources.formatIssuesNotRecorded(message.id, Resources.formatFailureKind(error)));
      }
    });
  }

  public async whenIdleAsync(): Promise<void> {
    await this.work;
  }

  public async runAsync(signal: AbortSignal): Promise<void> {
    let isChanged = false;
    try {
      while (!signal.aborted) {
        const started = performance.now();
        const read = new MessageQuery(Resources.selectEarlierIssueMessages, [Resources.earlierIssuesStep], MessageReach.none);
        const rows = await this.background.readAsync(read.query, signal);
        if (rows.length === 0) {
          await this.context.database.connection.executeAsync(new SqlQuery(Resources.forgetEarlierIssues));
          break;
        }
        for (const row of rows) {
          isChanged = await this.recordRowAsync(row) || isChanged;
          await this.context.database.connection.executeAsync(new SqlQuery(Resources.advanceEarlierIssues, [row.readString(Resources.idColumn)]));
        }
        await this.pace.restAsync(performance.now() - started, signal);
      }
    }
    catch (error) {
      if (!signal.aborted)
        this.log.write(Resources.formatEarlierIssuesNotRead(Resources.formatDatabaseFailure(error)));
    }
    if (isChanged)
      this.events.publish(new Event(EventName.TeammateIssuesChanged, null));
  }

  private async recordRowAsync(row: DataRecord): Promise<boolean> {
    if (row.readNullableString(Resources.authorColumn) === MessageAuthor.Provider)
      return await this.recordAskedAsync(row.readNullableString(Resources.teammateIdColumn), row.readNullableString(Resources.askedIdColumn));
    const message = await this.messages.findAsync(row.readString(Resources.idColumn));
    return !Object.isNull(message) && await this.recordSteeredAsync(message);
  }

  private async recordAskedAsync(teammateId: string | null, askedId: string | null): Promise<boolean> {
    const asked = Object.isNull(teammateId) || Object.isNull(askedId) ? null : await this.messages.findAsync(askedId);
    return !Object.isNull(asked) && await this.nameAsync(teammateId, asked);
  }

  private async recordSteeredAsync(message: Message): Promise<boolean> {
    const replyId = ReplyDivision.steeredIntoOf(message);
    const reply = Object.isNull(replyId) ? null : await this.messages.findAsync(replyId);
    return !Object.isNull(reply) && await this.nameAsync(reply.teammateId, message);
  }

  private async nameAsync(teammateId: string | null, message: Message): Promise<boolean> {
    if (Object.isNull(teammateId) || message.teammateId === teammateId)
      return false;
    const names = message.details.filter(t => t.kind === DetailKind.Text).flatMap(t => IssueNameReader.namesIn(t.text));
    return names.length > 0 && await this.context.issues.nameAsync(teammateId, names, message.createdAt);
  }
}

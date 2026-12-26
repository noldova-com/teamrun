/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery, type SqlTransaction } from "@noldova/context.data.sql";
import { Assert } from "@noldova/context.testing";
import { type DatabaseContext, Resources } from "@noldova/teamrun.core";
import {
  ChatMemberParams, DetailKind, Harness, Message, MessageAttachment, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, ReplyUsage,
  RequestedSettings, SubAgent, SubAgentStatus, TeammateCreateParams
} from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";

export class OpenReply {
  public static readonly ID: string = "reply-1";
  public static readonly TEXT: number = 4;
  private static readonly selectRows: string = "SELECT position FROM openReplySteps ORDER BY messageId, position";

  public static async createAsync(host: CoreHost): Promise<Message> {
    const chat = await host.createChatAsync();
    const teammate = await host.teammates.createAsync(new TeammateCreateParams("Ada", null, (await host.createProviderAsync()).id, Harness.Provider, null, null));
    await host.chats.addMemberAsync(new ChatMemberParams(chat.id, teammate.id));
    const provenance = new Provenance(null, new RequestedSettings("fake", null, null), new ObservedSettings(null, null, null, null), null, false);
    const reply = new Message(OpenReply.ID, chat.id, 1, MessageAuthor.Provider, null, MessageStatus.Running, [
      new MessageDetail(0, DetailKind.Plan, "plan", { steps: [{ text: "Step 1", status: "InProgress", activeText: null }], explanation: null }, "t"),
      new MessageDetail(1, DetailKind.SubAgent, "Explore", new SubAgent("t1", "Explore", "Explore", null, SubAgentStatus.Running, true).toJson(), "t"),
      new MessageDetail(2, DetailKind.Command, "ls", { command: "ls", output: "a\nb", ratio: 0.5 }, "t"),
      new MessageDetail(3, DetailKind.FileChange, "a.txt", { changes: [{ path: "/work/a.txt", kind: "update", diff: "+a" }] }, "t"),
      new MessageDetail(OpenReply.TEXT, DetailKind.Text, "The first needle", null, "t")
    ], provenance, "t", "t", null, [new MessageAttachment("a.txt", "text/plain", 1, "/data/a.txt")], teammate.id, "Ada");
    await host.messages.insertAsync(reply);
    await host.messages.updateAsync(reply);
    return reply;
  }

  public static withText(reply: Message, text: string): Message {
    return reply.withDetails(reply.details.map(t => t.sequence === OpenReply.TEXT ? new MessageDetail(t.sequence, t.kind, text, null, t.createdAt) : t));
  }

  public static withSubAgentDone(reply: Message): Message {
    return reply.withDetails(reply.details.map(t => t.kind !== DetailKind.SubAgent ? t
      : new MessageDetail(t.sequence, t.kind, t.text, SubAgent.fromJson(t.payload).with({ status: SubAgentStatus.Completed }).toJson(), t.createdAt)));
  }

  public static withUsage(reply: Message, tokens: number): Message {
    Assert.isNotNull(reply.provenance);
    return reply.withProvenance(reply.provenance.withUsage(new ReplyUsage(tokens, 10, null, null)));
  }

  public static withStep(reply: Message, text: string): Message {
    return reply.withDetail(new MessageDetail(reply.details.length, DetailKind.Command, text, { command: text, output: "\u2028 \ud83d\ude00 \ud800 \"quoted\" \\ \u0000" }, "t"));
  }

  public static async readRowsAsync(source: DatabaseContext | SqlTransaction): Promise<string> {
    const connection = "database" in source ? source.database.connection : source;
    return (await connection.queryAsync(new SqlQuery(OpenReply.selectRows))).map(t => t.readInteger("position")).join();
  }

  public static async readStoredAsync(source: DatabaseContext | SqlTransaction, messageId: string = OpenReply.ID): Promise<string> {
    const connection = "database" in source ? source.database.connection : source;
    const [record] = await connection.queryAsync(new SqlQuery(Resources.selectMessageById, [messageId]));
    Assert.isDefined(record);
    return record.readString("json");
  }
}

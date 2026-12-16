/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageQuery, MessageReach, Resources } from "@noldova/teamrun.core";
import {
  ChatSearchParams, DetailKind, type Message, MessageContentReadParams, MessageDetailsPageParams, MessageListParams, MessagePageParams, ReplyPanel
} from "@noldova/teamrun.protocol";

import type { CoreHost } from "./core-host.fixture.js";
import { OpenReply } from "./open-reply.fixture.js";

export class ReplyReads {
  public static readonly NAMES: readonly string[] = ["list", "digest", "first", "outlines", "page", "earlier", "later", "endedAfter", "repliesEndedAfter", "find", "details", "content", "cut",
    "summary", "activity", "changes", "plan", "subAgents", "openReply", "lastReply", "session", "window", "attachment", "refusal", "usage", "folders", "folder", "open",
    "agents", "search", "files"];

  private readonly host: CoreHost;
  private readonly reply: Message;

  public constructor(host: CoreHost, reply: Message) {
    this.host = host;
    this.reply = reply;
  }

  public async readAsync(name: string): Promise<string> {
    return JSON.stringify(await this.readValueAsync(name));
  }

  private async readValueAsync(name: string): Promise<unknown> {
    const { id, chatId, teammateId } = this.reply;
    const messages = this.host.messages;
    switch (name) {
      case "list": return (await messages.listAsync(new MessageListParams(chatId, null))).map(t => t.toJson());
      case "digest": return (await messages.listAsync(new MessageListParams(chatId, null, [DetailKind.Text]))).map(t => t.toJson());
      case "first": return (await messages.listFirstAsync(new MessageListParams(chatId, null))).map(t => t.toJson());
      case "outlines": return (await messages.listOutlinesAsync(chatId, null)).map(t => t.toJson());
      case "page": return (await messages.pageAsync(new MessagePageParams(chatId, null, null, 5))).toJson();
      case "earlier": return (await messages.pageAsync(new MessagePageParams(chatId, 9, null, 5))).toJson();
      case "later": return (await messages.pageAsync(new MessagePageParams(chatId, null, 0, 5))).toJson();
      case "endedAfter": return (await messages.listEndedAfterAsync(chatId, 9, "a")).map(t => t.toJson());
      case "repliesEndedAfter": return (await messages.listRepliesEndedAfterAsync(chatId, teammateId, 9, "a")).map(t => t.toJson());
      case "find": return (await messages.findAsync(id))?.toJson();
      case "details": return (await messages.readDetailsPageAsync(new MessageDetailsPageParams(id, null)))?.toJson();
      case "content": return (await messages.readContentAsync(new MessageContentReadParams(id, OpenReply.TEXT, "$.\"text\"", 0))).toJson();
      case "cut": return (await messages.readCutAsync(new MessageContentReadParams(id, 2, "$.\"payload\"", 0))).toJson();
      case "summary": return (await messages.findSummaryAsync(id))?.toJson();
      case "activity": return (await messages.replyPageAsync(new MessagePageParams(chatId, null, null, 5), ReplyPanel.Activity)).toJson();
      case "changes": return (await messages.replyPageAsync(new MessagePageParams(chatId, null, null, 5), ReplyPanel.Changes)).toJson();
      case "plan": return (await messages.replyPageAsync(new MessagePageParams(chatId, null, null, 5), ReplyPanel.Plan)).toJson();
      case "subAgents": return (await messages.replyPageAsync(new MessagePageParams(chatId, null, null, 5), ReplyPanel.SubAgents)).toJson();
      case "openReply": return (await messages.findOpenReplyAsync(chatId))?.toJson();
      case "lastReply": return (await messages.findLastReplyAsync(chatId, teammateId, 9))?.toJson();
      case "session": return await messages.findResumableSessionAsync(chatId, "fake", null);
      case "window": return await messages.findWindowTokensAsync("none", null);
      case "attachment": return (await messages.findAttachmentAsync(chatId, "/data/a.txt"))?.toJson();
      case "refusal": return await messages.findEarlierCheckpointRefusalAsync(chatId, 9);
      case "usage": return (await messages.listTeammateUsageAsync()).map(t => t.toJson());
      case "folders": return (await messages.listWrittenFoldersAsync(chatId, null)).folders;
      case "folder": return (await messages.listWrittenFoldersAsync(chatId, id)).folders;
      case "open": return (await messages.listOpenAsync()).map(t => t.toJson());
      case "agents": return (await messages.listWithRunningSubAgentsAsync()).map(t => t.toJson());
      case "search": return (await this.host.chats.searchAsync(new ChatSearchParams("needle", 5))).hits.map(t => t.toJson());
      case "files": return (await this.host.context.messageTable.queryAsync(new MessageQuery(Resources.selectAttachmentPaths, [], MessageReach.all)))
        .map(t => t.readString("path"));
      default: throw new RangeError(name);
    }
  }
}

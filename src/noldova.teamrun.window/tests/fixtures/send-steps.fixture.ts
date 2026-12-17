/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import {
  DetailKind, Message, type MessageAttachment, MessageAuthor, MessageDetail, MessageSendResult, MessageStatus, TeammateMention
} from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class SendSteps {
  public static result(chatId: string, mentions: readonly string[], replied: readonly (string | null)[],
    addressed: readonly string[] | null = mentions): MessageSendResult {
    const sent = new Message("sent-1", chatId, 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null,
      SampleData.timestamp, [], null, null, mentions.map(t => new TeammateMention(t.toLowerCase(), t)));
    const replies = replied.map((t, index) => new Message(`reply-${index}`, chatId, index + 1, MessageAuthor.Provider, sent.id, MessageStatus.Pending, [],
      SampleData.provenance, SampleData.timestamp, null, null, [], Object.isNull(t) ? null : t.toLowerCase(), t));
    return new MessageSendResult(sent, replies, null, addressed?.map(t => t.toLowerCase()) ?? null);
  }

  public static call(sequence: number, tool: string, input: Readonly<Record<string, string>> | null, at: string = SampleData.timestamp): MessageDetail {
    const served = Object.isNull(input) ? { servedTool: tool } : { servedTool: tool, servedInput: input };
    return new MessageDetail(sequence, DetailKind.Note, `mcp__teamrun__${tool}`, { tool: `mcp__teamrun__${tool}`, toolUseId: `tu-${sequence}`, ...served }, at);
  }

  public static page(details: readonly MessageDetail[], tool: string, result: string | null): readonly MessageDetail[] {
    const at = details.length;
    const call = new MessageDetail(at, DetailKind.Note, `mcp__teamrun__${tool}`, { tool: `mcp__teamrun__${tool}`, toolUseId: "tu-page" }, SampleData.timestamp);
    return Object.isNull(result) ? [...details, call]
      : [...details, call, new MessageDetail(at + 1, DetailKind.Note, result, { toolUseId: "tu-page", isError: false }, SampleData.timestamp)];
  }

  public static note(payload: JsonValue): MessageDetail {
    return new MessageDetail(0, DetailKind.Note, "Note", payload, SampleData.timestamp);
  }

  public static answer(sequence: number, callSequence: number, text: string, at: string = SampleData.timestamp): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Note, text, { toolUseId: `tu-${callSequence}`, isError: false }, at);
  }

  public static reply(details: readonly MessageDetail[], attachments: readonly MessageAttachment[] = []): Message {
    return new Message("r1", "c1", 1, MessageAuthor.Provider, "m0", MessageStatus.Completed, details, SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, SampleData.timestamp, attachments);
  }

  public static sent(sequence: number, name: string, at: string = SampleData.timestamp): readonly MessageDetail[] {
    return [SendSteps.call(sequence, "teamrun_send_message", { chat_id: "c2", text: `Please check it, ${name}.` }, at),
      SendSteps.answer(sequence + 1, sequence, JSON.stringify(SendSteps.result("c2", [], [name]).toJson()), at)];
  }

  public static codex(sequence: number, input: Readonly<Record<string, string>>, result: string): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Note, `MCP tool teamrun/teamrun_send_message\n${result}`,
      { server: "teamrun", tool: "teamrun_send_message", status: "completed", servedTool: "teamrun_send_message", servedInput: input }, SampleData.timestamp);
  }
}

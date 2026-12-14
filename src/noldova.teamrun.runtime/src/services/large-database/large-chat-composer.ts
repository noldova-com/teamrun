/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TurnDetail } from "@noldova/teamrun.core";
import { DetailKind, Message, type MessageAttachment, MessageAuthor, MessageDetail, MessageStatus, ObservedSettings, Provenance, RequestedSettings }
  from "@noldova/teamrun.protocol";

import { StressChatResources } from "../stress-chat/stress-chat-resources.js";
import { LargeDatabaseResources } from "./large-database-resources.js";

export class LargeChatComposer {
  private readonly chatId: string;
  private readonly mark: string;
  private readonly root: string;
  private readonly attachments: readonly MessageAttachment[];
  private readonly provenance: Provenance = new Provenance(null,
    new RequestedSettings(StressChatResources.kind, StressChatResources.model, null),
    new ObservedSettings(StressChatResources.kind, StressChatResources.model, null, null), null, false);

  public constructor(chatId: string, mark: string, root: string, attachments: readonly MessageAttachment[]) {
    this.chatId = chatId;
    this.mark = mark;
    this.root = root;
    this.attachments = attachments;
  }

  public *compose(pairs: number, day: string): Generator<Message> {
    const start = Date.parse(day);
    const interval = Math.floor(LargeDatabaseResources.millisecondsPerDay * LargeDatabaseResources.writtenShare / pairs);
    for (let pair = 0; pair < pairs; pair++)
      yield* this.composePair(pair, new Date(start + pair * interval).toISOString(), new Date(start + pair * interval + Math.floor(interval / 2)).toISOString());
  }

  private *composePair(pair: number, asked: string, ended: string): Generator<Message> {
    const turn = pair + 1;
    const request = new Message(LargeDatabaseResources.formatMessageId(pair * 2, this.mark), this.chatId, pair * 2, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, LargeDatabaseResources.formatRequest(turn, this.mark), null, asked)], null, asked, null, asked,
      turn % LargeDatabaseResources.attachmentInterval === 0 ? this.attachments : []);
    yield request;
    yield new Message(LargeDatabaseResources.formatMessageId(pair * 2 + 1, this.mark), this.chatId, pair * 2 + 1, MessageAuthor.Provider, request.id,
      MessageStatus.Completed, this.stepsOf(turn).map((t, index) => new MessageDetail(index, t.kind, t.text, t.payload, ended)), this.provenance, asked, asked, ended);
  }

  private stepsOf(turn: number): readonly TurnDetail[] {
    const commands = turn % LargeDatabaseResources.longReplyInterval === 0 ? LargeDatabaseResources.longReplySteps : 1 + turn % LargeDatabaseResources.commandKinds;
    return [
      new TurnDetail(DetailKind.Reasoning, LargeDatabaseResources.reasoning, null, null),
      ...Array.from({ length: LargeDatabaseResources.toolSteps }, (_, index) => this.readOf(turn, index)),
      ...Array.from({ length: commands }, (_, index) => LargeChatComposer.commandOf(turn, index)),
      this.changeOf(turn),
      new TurnDetail(DetailKind.Text, LargeDatabaseResources.formatAnswer(turn), null, null)
    ];
  }

  private readOf(turn: number, step: number): TurnDetail {
    return new TurnDetail(DetailKind.Note, LargeDatabaseResources.formatToolResult(turn, step), {
      tool: LargeDatabaseResources.readTool, toolUseId: StressChatResources.formatToolUseId(LargeDatabaseResources.readTool, turn), input: { file_path: this.fileOf(turn + step) }
    }, null);
  }

  private static commandOf(turn: number, step: number): TurnDetail {
    return new TurnDetail(DetailKind.Command, LargeDatabaseResources.formatCommandOutput(turn, step), {
      tool: LargeDatabaseResources.commandTool, toolUseId: StressChatResources.formatToolUseId(LargeDatabaseResources.commandTool, turn), input: { command: LargeDatabaseResources.command }
    }, null);
  }

  private changeOf(turn: number): TurnDetail {
    const path = this.fileOf(turn);
    return new TurnDetail(DetailKind.FileChange, LargeDatabaseResources.diffText, {
      files: [path], status: LargeDatabaseResources.completedStatus, changes: [{ path, kind: LargeDatabaseResources.updateKind, diff: LargeDatabaseResources.formatDiff(turn) }]
    }, null);
  }

  private fileOf(turn: number): string {
    return StressChatResources.formatSourcePath(this.root, `file-${turn % 40}.ts`);
  }
}

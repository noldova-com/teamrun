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
import { SyntheticText } from "./synthetic-text.js";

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
    const isLong = turn % LargeDatabaseResources.longReplyInterval === 0;
    const commands = isLong ? LargeDatabaseResources.longReplySteps : 1 + turn % LargeDatabaseResources.commandKinds;
    return [
      new TurnDetail(DetailKind.Reasoning, LargeDatabaseResources.reasoning, null, null),
      ...Array.from({ length: LargeDatabaseResources.toolSteps }, (_, index) => this.readOf(turn, index)),
      ...Array.from({ length: commands }, (_, index) => this.commandOf(turn, index, isLong)),
      this.changeOf(turn),
      ...turn % LargeDatabaseResources.writeInterval === 0 ? this.writeOf(turn) : [],
      ...turn % LargeDatabaseResources.sendInterval === 0 ? [this.sendOf(turn)] : [],
      ...turn % LargeDatabaseResources.buildListInterval === 0 ? [this.buildOf(turn)] : [],
      this.outsideOf(turn),
      new TurnDetail(DetailKind.Text, LargeDatabaseResources.formatAnswer(turn), null, null)
    ];
  }

  private readOf(turn: number, step: number): TurnDetail {
    const file = (turn + step) % LargeDatabaseResources.sourceFiles;
    const lines = LargeChatComposer.between(LargeDatabaseResources.readLines, file);
    const content = new SyntheticText(file).version(lines, Math.floor(turn / LargeDatabaseResources.versionTurns), this.mark);
    return new TurnDetail(DetailKind.Note, content, {
      tool: LargeDatabaseResources.readTool, toolUseId: StressChatResources.formatToolUseId(LargeDatabaseResources.readTool, turn), input: { file_path: this.fileOf(turn + step) }
    }, null);
  }

  private commandOf(turn: number, step: number, isLong: boolean): TurnDetail {
    const lines = isLong ? LargeDatabaseResources.shortOutputLines : LargeChatComposer.between(LargeDatabaseResources.outputLines, turn * 7 + step * 13);
    const output = new SyntheticText(turn, step).output(lines, this.mark);
    return new TurnDetail(DetailKind.Command, output, {
      tool: LargeDatabaseResources.commandTool, toolUseId: StressChatResources.formatToolUseId(LargeDatabaseResources.commandTool, turn),
      input: { command: LargeDatabaseResources.command }, output
    }, null);
  }

  private changeOf(turn: number): TurnDetail {
    const path = this.fileOf(turn);
    const diff = new SyntheticText(turn, LargeDatabaseResources.largeDiffInterval).diff(LargeDatabaseResources.diffLengthOf(turn), this.mark);
    return new TurnDetail(DetailKind.FileChange, LargeDatabaseResources.diffText, {
      files: [path], status: LargeDatabaseResources.completedStatus, changes: [{ path, kind: LargeDatabaseResources.updateKind, diff }]
    }, null);
  }

  private writeOf(turn: number): readonly TurnDetail[] {
    const path = StressChatResources.formatSourcePath(this.root, `written-${turn}.ts`);
    const lines = LargeChatComposer.between(LargeDatabaseResources.writeLines, turn);
    const content = new SyntheticText(turn, LargeDatabaseResources.writeInterval).code(lines, this.mark);
    return [
      new TurnDetail(DetailKind.FileChange, LargeDatabaseResources.formatWritten(path), {
        tool: LargeDatabaseResources.writeTool, toolUseId: StressChatResources.formatToolUseId(LargeDatabaseResources.writeTool, turn),
        input: { file_path: path, content }
      }, null),
      new TurnDetail(DetailKind.FileChange, LargeDatabaseResources.formatWritten(path), {
        files: [path], status: LargeDatabaseResources.completedStatus, source: LargeDatabaseResources.workingTreeSource,
        changes: [{ path, kind: LargeDatabaseResources.addKind, diff: content.split("\n").map(t => `+${t}`).join("\n") }]
      }, null)
    ];
  }

  private sendOf(turn: number): TurnDetail {
    const paragraphs = LargeChatComposer.between(LargeDatabaseResources.answerParagraphs, turn);
    const answer = new SyntheticText(turn, LargeDatabaseResources.sendInterval).prose(paragraphs, this.mark);
    return new TurnDetail(DetailKind.Note, answer, {
      tool: LargeDatabaseResources.sendTool, toolUseId: StressChatResources.formatToolUseId(LargeDatabaseResources.sendTool, turn),
      input: { text: LargeDatabaseResources.formatRequest(turn, this.mark) }
    }, null);
  }

  private buildOf(turn: number): TurnDetail {
    const files = new SyntheticText(turn, LargeDatabaseResources.buildListInterval).paths(LargeDatabaseResources.buildListFiles, this.root);
    return new TurnDetail(DetailKind.FileChange, LargeDatabaseResources.formatBuilt(files.length), {
      files: [...files], status: LargeDatabaseResources.completedStatus, source: LargeDatabaseResources.workingTreeSource,
      changes: files.map(t => ({ path: t, kind: LargeDatabaseResources.addKind, diff: null }))
    }, null);
  }

  private outsideOf(turn: number): TurnDetail {
    const bucket = Math.floor(turn / LargeDatabaseResources.outsideBucket);
    const files = new SyntheticText(bucket, LargeDatabaseResources.outsideFiles).paths(LargeDatabaseResources.outsideFiles, `${this.root}-${this.mark}`);
    return new TurnDetail(DetailKind.Note, `${LargeDatabaseResources.formatOutside(files.length)}\n${files.join("\n")}`, {
      source: LargeDatabaseResources.workingTreeSource, [LargeDatabaseResources.changesNoteField]: true, [LargeDatabaseResources.outsideFilesField]: [...files]
    }, null);
  }

  private static between(range: readonly number[], turn: number): number {
    const [low = 1, high = 1] = range;
    return low + turn % (high - low + 1);
  }

  private fileOf(turn: number): string {
    return StressChatResources.formatSourcePath(this.root, `file-${turn % LargeDatabaseResources.sourceFiles}.ts`);
  }
}

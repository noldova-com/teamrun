/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TurnDetail } from "@noldova/teamrun.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageSender, MessageStatus, ObservedSettings, Provenance, RequestedSettings } from "@noldova/teamrun.protocol";

import { OpeningChat } from "./opening-chat.ts";

export class OpeningMessages {
  private static readonly WORDS: readonly string[] = ("account action adapter answer approval array batch block branch buffer build cache call card change "
    + "chat check child client column command commit config content context copy count cursor data database date delay detail diff draft entry "
    + "error event file filter flag folder frame handle header history hook index input item job key label layout length limit line list load lock "
    + "log map mark measure message mode model module name node note offset option order output owner packet page pane parent part patch path "
    + "payload plan pool position process project provider query queue range reader record reply request result route row rule run sample scope "
    + "search session setting shape signal size source state status step store stream task text thread time timer token tool total tree turn update "
    + "user value version view wake window worker write").split(" ");
  private static readonly SIGNS: readonly string[] = ["+", "-", " "];
  private static readonly PROVENANCE: Provenance =
    new Provenance(null, new RequestedSettings("Synthetic", "synthetic", null), new ObservedSettings("Synthetic", "synthetic", null, null), null, false);
  private static readonly SPAN: number = 77_760_000;
  private static readonly SENDERS: number = 8;
  private static readonly BIGGEST_FROM_END: number = 3;
  private static readonly PERSONS_EVERY: number = 50;
  private static readonly NEWEST_FROM_END: number = 25;
  private static readonly HELD_PAIRS: number = 40;
  private static readonly KEPT_FROM_END: number = 175;

  private readonly chat: OpeningChat;
  private readonly chatId: string;
  private state: number = 1;

  public constructor(chat: OpeningChat, chatId: string) {
    this.chat = chat;
    this.chatId = chatId;
  }

  public *compose(start: number, withHeldReplies: boolean = false): Generator<Message> {
    const interval = Math.floor(OpeningMessages.SPAN / this.chat.pairs);
    for (let pair = 0; pair < this.chat.pairs; pair++) {
      this.state = (pair + 1) * 7919 + this.chat.pairs;
      const asked = new Date(start + pair * interval).toISOString();
      const paired = withHeldReplies && pair < 2 * OpeningMessages.HELD_PAIRS;
      const wake = paired && pair % 2 === 1;
      const finish = paired && !wake ? pair + 1 : pair;
      const ended = new Date(start + finish * interval + Math.floor(interval * (wake ? 0.25 : 0.5))).toISOString();
      const request = new Message(this.formatId(pair * 2), this.chatId, pair * 2, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, this.requestOf(pair), null, asked)], null, asked, null, asked, [], null, null, [], this.senderOf(pair));
      yield request;
      yield new Message(this.formatId(pair * 2 + 1), this.chatId, pair * 2 + 1, MessageAuthor.Provider, request.id, MessageStatus.Completed,
        [...wake ? [new TurnDetail(DetailKind.Note, "Background command ended", null, null)] : [], ...this.stepsOf(pair), new TurnDetail(DetailKind.Text, this.answerOf(pair), null, null)]
          .map((t, index) => new MessageDetail(index, t.kind, t.text, t.payload, ended)),
        OpeningMessages.PROVENANCE, asked, asked, ended, [], null, null, [], null, false, null, this.isFolded(pair), this.isFolded(pair));
    }
  }

  private requestOf(pair: number): string {
    if (pair === 0)
      return `${this.chat.first}. ${this.prose(2)}`;
    return this.prose(this.chat === OpeningChat.MANY ? 3 + pair % 9 : 2 + pair % 4);
  }

  private isFolded(pair: number): boolean {
    return this.chat === OpeningChat.FOLDED && pair > 0 && (this.chat.pairs - pair) % OpeningMessages.PERSONS_EVERY !== OpeningMessages.NEWEST_FROM_END;
  }

  private senderOf(pair: number): MessageSender | null {
    if (this.isFolded(pair))
      return new MessageSender("01a00000-0000-7000-8000-000000000000", "01a00000-0000-7001-8000-000000000000", "Tester0");
    if (this.chat !== OpeningChat.MANY || pair === 0 || pair === this.chat.pairs - 1 || pair % 20 === 0)
      return null;
    const sender = pair % OpeningMessages.SENDERS;
    return new MessageSender(`01a00000-0000-7000-8000-00000000000${sender}`, `01a00000-0000-7001-8000-00000000000${sender}`, `Tester${sender}`);
  }

  private answerOf(pair: number): string {
    if (this.chat === OpeningChat.FOLDED) {
      const fromEnd = this.chat.pairs - pair;
      const mark = fromEnd === OpeningMessages.NEWEST_FROM_END ? this.chat.newest : fromEnd === OpeningMessages.KEPT_FROM_END ? this.chat.kept : "";
      return `${this.prose(4)}\n\n${mark}`.trimEnd();
    }
    if (pair === this.chat.pairs - 1)
      return `${this.prose(4)}\n\n${this.chat.newest}`;
    return this.prose(this.chat === OpeningChat.MANY ? 1 + pair % 5 : 4 + pair % 12);
  }

  private stepsOf(pair: number): readonly TurnDetail[] {
    if (this.chat === OpeningChat.FOLDED)
      return Array.from({ length: pair % 10 === 0 ? 500 : 20 }, (_, index) => index % 10 === 0 ? this.changeOf(pair, index, 20) : this.stepOf(pair, index, 40));
    if (this.chat !== OpeningChat.HEAVY)
      return Array.from({ length: pair % 10 === 0 ? 14 : 2 + pair % 4 }, (_, index) => this.commandOf(pair, index, 8 + this.number(33)));
    if (pair === this.chat.pairs - OpeningMessages.BIGGEST_FROM_END)
      return Array.from({ length: 760 }, (_, index) => index % 4 === 0 ? this.changeOf(pair, index, 160) : this.stepOf(pair, index, 50));
    return Array.from({ length: pair % 5 === 0 ? 420 : 40 + pair % 200 }, (_, index) =>
      index % 4 === 0 ? this.changeOf(pair, index, 10 + this.number(60)) : this.stepOf(pair, index, 5 + this.number(34)));
  }

  private stepOf(pair: number, index: number, lines: number): TurnDetail {
    return index % 9 === 0 ? new TurnDetail(DetailKind.Reasoning, this.prose(1), null, null) : this.commandOf(pair, index, lines);
  }

  private commandOf(pair: number, index: number, lines: number): TurnDetail {
    const output = Array.from({ length: lines }, () =>
      `  ok ${this.words(5)} src/${this.word()}/${this.word()}-${this.number(400)}.test.ts (${this.number(5000)} ms)`).join("\n");
    return new TurnDetail(DetailKind.Command, output,
      { tool: "Bash", toolUseId: `tool-${pair}-${index}`, input: { command: `npm test -- ${this.word()}-${this.word()}` }, output: null }, null);
  }

  private changeOf(pair: number, index: number, lines: number): TurnDetail {
    const path = `/made-up/project/src/${this.word()}/${this.word()}-${this.number(200)}.ts`;
    const diff = [`@@ -1,${lines} +1,${lines} @@`, ...Array.from({ length: lines }, () => this.codeLine())].join("\n");
    return new TurnDetail(DetailKind.FileChange, "Changed a file",
      { files: [path], status: "completed", toolUseId: `change-${pair}-${index}`, changes: [{ path, kind: "update", diff }] }, null);
  }

  private codeLine(): string {
    return `${this.pick(OpeningMessages.SIGNS)}    const ${this.word()}${this.number(99)} = `
      + `await this.${this.word()}.${this.word()}Async(${this.word()}, ${this.word()}, ${this.word()});`;
  }

  private prose(paragraphs: number): string {
    return Array.from({ length: paragraphs }, () =>
      Array.from({ length: 2 + this.number(3) }, () => `The ${this.words(6 + this.number(12))}.`).join(" ")).join("\n\n");
  }

  private words(count: number): string {
    return Array.from({ length: count }, () => this.word()).join(" ");
  }

  private word(): string {
    return this.pick(OpeningMessages.WORDS);
  }

  private pick(choices: readonly string[]): string {
    const index = this.number(choices.length);
    return choices.slice(index, index + 1).join("");
  }

  private number(limit: number): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(this.state ^ (this.state >>> 15), this.state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) % limit;
  }

  private formatId(sequence: number): string {
    return `${sequence.toString(16).padStart(8, "0")}-0000-7000-8000-${this.chatId.slice(-12)}`;
  }
}

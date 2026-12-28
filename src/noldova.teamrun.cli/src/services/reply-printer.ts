/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ICliCommandConsole } from "@noldova/desktop.cli";
import { ContentClip, DetailKind, type Message, type MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class ReplyPrinter {
  private readonly console: ICliCommandConsole;
  private readonly chatId: string;
  private readonly readRestAsync: (message: Message) => Promise<Message>;
  private readonly latest: Map<string, Message> = new Map();
  private readonly texts: Map<string, Map<number, MessageDetail>> = new Map();
  private readonly printed: Map<string, readonly [number, number]> = new Map();
  private readonly waiting: Set<string> = new Set();
  private readonly powerShell: boolean;
  private watched: readonly string[] = [];
  private wake: () => void = () => undefined;

  public constructor(console: ICliCommandConsole, chatId: string, readRestAsync: (message: Message) => Promise<Message>, powerShell: boolean) {
    this.console = console;
    this.chatId = chatId;
    this.readRestAsync = readRestAsync;
    this.powerShell = powerShell;
  }

  public take(message: Message): void {
    if (message.chatId !== this.chatId)
      return;
    this.latest.set(message.id, message);
    const texts = this.keep(message);
    if (this.watched.includes(message.id) && !ReplyPrinter.hasEnded(message))
      this.print(message, texts, false);
    this.wake();
  }

  public async printAsync(replyIds: readonly string[], signal: AbortSignal): Promise<readonly Message[]> {
    const stop = (): void => this.wake();
    signal.addEventListener(Resources.abortEvent, stop, { once: true });
    this.watched = replyIds;
    const ended: Message[] = [];
    try {
      const unread = [...replyIds];
      for (let id = unread.shift(); !Object.isUndefined(id); id = unread.shift()) {
        const found = await this.endedAsync(id, signal);
        if (Object.isNull(found))
          break;
        const message = found.hasEarlierDetails ? await this.readRestAsync(found) : found;
        this.print(message, this.keep(message), true);
        ended.push(message);
        const next = this.nextOf(message);
        if (Object.isUndefined(next))
          continue;
        this.printed.set(next.id, [-1, 0]);
        this.watched = [...this.watched, next.id];
        unread.unshift(next.id);
      }
    }
    finally {
      this.watched = [];
      signal.removeEventListener(Resources.abortEvent, stop);
    }
    return ended;
  }

  private async endedAsync(id: string, signal: AbortSignal): Promise<Message | null> {
    for (let message = this.latest.get(id); !signal.aborted; message = this.latest.get(id)) {
      if (!Object.isUndefined(message) && ReplyPrinter.hasEnded(message))
        return message;
      if (!Object.isUndefined(message))
        this.print(message, this.keep(message), false);
      await new Promise<void>(resolve => {
        this.wake = resolve;
      });
    }
    return null;
  }

  private nextOf(message: Message): Message | undefined {
    return message.status !== MessageStatus.Moved ? undefined
      : [...this.latest.values()].filter(t => t.inReplyTo === message.inReplyTo && t.teammateId === message.teammateId && t.sequence > message.sequence)
        .sort((t, u) => t.sequence - u.sequence)[0];
  }

  private keep(message: Message): readonly MessageDetail[] {
    const texts = this.texts.get(message.id) ?? new Map<number, MessageDetail>();
    for (const detail of message.details.filter(t => t.kind === DetailKind.Text))
      texts.set(detail.sequence, detail);
    this.texts.set(message.id, texts);
    return [...texts.values()].sort((t, u) => t.sequence - u.sequence);
  }

  private print(message: Message, texts: readonly MessageDetail[], isEnded: boolean): void {
    const cursor = this.printed.get(message.id);
    const shows = texts.length > 0 || isEnded || message.status === MessageStatus.AwaitingApproval;
    if (Object.isUndefined(cursor) && shows)
      this.console.writeLine(Resources.formatReplyHeader(message.teammateName ?? message.author));
    let [sequence, length] = cursor ?? [-1, 0];
    for (const [index, detail] of texts.entries()) {
      if (detail.sequence < sequence)
        continue;
      const start = detail.sequence === sequence ? length : 0;
      const isWhole = isEnded || index < texts.length - 1;
      const end = isWhole ? detail.text.length : detail.text.lastIndexOf(Resources.lineSeparator) + 1;
      if (end > start)
        for (const line of detail.text.slice(start, end).replace(Resources.finalLineSeparatorPattern, String.empty).split(Resources.lineSeparator))
          this.console.writeLine(line);
      [sequence, length] = [detail.sequence, Math.max(start, end)];
      if (!isWhole)
        continue;
      const clip = detail.clips.find(t => t.path === ContentClip.pathOf([ProtocolResources.textField]));
      if (!Object.isUndefined(clip))
        this.console.writeLine(Resources.formatReplyClipped(message.id, detail.sequence, clip, this.powerShell));
      [sequence, length] = [detail.sequence + 1, 0];
    }
    if (shows)
      this.printed.set(message.id, [sequence, length]);
    this.noteWaiting(message);
    if (isEnded && message.status !== MessageStatus.Completed && message.status !== MessageStatus.Moved)
      this.console.writeLine(Resources.formatReplyEnded(message.status));
  }

  private noteWaiting(message: Message): void {
    if (message.status !== MessageStatus.AwaitingApproval)
      this.waiting.delete(message.id);
    else if (!this.waiting.has(message.id)) {
      this.waiting.add(message.id);
      this.console.writeLine(Resources.replyAwaitsApproval);
    }
  }

  private static hasEnded(message: Message): boolean {
    return !Resources.openReplyStatuses.includes(message.status);
  }
}

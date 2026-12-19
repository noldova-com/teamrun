/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Signal } from "@angular/core";
import "@noldova/context.core";
import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { FormatterService } from "../services/formatter.service";

export class ReplyGroups {
  private readonly heldAt: (sequence: number) => Message | null;
  private readonly revision: Signal<unknown>;
  private readonly isHidden: (message: Message) => boolean;
  private readonly keepsName: (before: Message, message: Message) => boolean;
  private readonly isQuiet: (message: Message) => boolean;
  private readonly linked: Map<string, boolean> = new Map();
  private seen: unknown = null;

  public constructor(heldAt: (sequence: number) => Message | null, revision: Signal<unknown>, isHidden: (message: Message) => boolean,
    keepsName: (before: Message, message: Message) => boolean, isQuiet: (message: Message) => boolean) {
    this.heldAt = heldAt;
    this.revision = revision;
    this.isHidden = isHidden;
    this.keepsName = keepsName;
    this.isQuiet = isQuiet;
  }

  public continues(message: Message): boolean {
    const before = this.isLinked(message) ? this.shownBefore(message.sequence, null) : null;
    return !Object.isNull(before) && !this.keepsName(before, message);
  }

  public earlierOf(message: Message): Message | null {
    this.revision();
    return this.continues(message) ? this.shownBefore(message.sequence, null) : null;
  }

  public followersOf(message: Message): readonly Message[] {
    this.revision();
    const followers: Message[] = [];
    for (let row = this.shownAfter(message.sequence); !Object.isNull(row) && this.continues(row); row = this.shownAfter(row.sequence))
      followers.push(row);
    return followers;
  }

  public workersAfter(message: Message): readonly Message[] {
    return [message, ...this.followersOf(message)].flatMap(t => [t, ...this.quietAfter(t)]).slice(1);
  }

  public quietAfter(message: Message): readonly Message[] {
    this.revision();
    const quiet: Message[] = [];
    for (let at = message.sequence + 1, row = this.heldAt(at); !Object.isNull(row) && this.isHidden(row); row = this.heldAt(++at))
      if (this.isQuiet(row))
        quiet.push(row);
    return quiet;
  }

  public headOf(message: Message): Message {
    this.revision();
    let head = message;
    for (let row = this.shownBefore(message.sequence, null); this.continues(head) && !Object.isNull(row); row = this.shownBefore(row.sequence, null))
      head = row;
    return head;
  }

  private isLinked(message: Message): boolean {
    const revision = this.revision();
    if (revision !== this.seen) {
      this.linked.clear();
      this.seen = revision;
    }
    const linked = this.linked.get(message.id) ?? this.find(message);
    this.linked.set(message.id, linked);
    return linked;
  }

  private find(message: Message): boolean {
    const hidden = new Map<string, Message>();
    let row = this.shownBefore(message.sequence, hidden);
    let origin = FormatterService.wakeOriginOf(message, id => hidden.get(id) ?? null);
    while (!Object.isNull(origin) && !Object.isNull(row)) {
      origin = this.passQuiet(origin, hidden);
      if (row.id === origin)
        return row.author === MessageAuthor.Provider;
      if (!this.isLinked(row))
        return false;
      row = this.shownBefore(row.sequence, hidden);
    }
    return false;
  }

  private passQuiet(origin: string, hidden: ReadonlyMap<string, Message>): string {
    const wake = hidden.get(origin);
    return Object.isUndefined(wake) || Object.isNull(wake.inReplyTo) || !this.isQuiet(wake) ? origin : this.passQuiet(wake.inReplyTo, hidden);
  }

  private shownBefore(sequence: number, hidden: Map<string, Message> | null): Message | null {
    for (let at = sequence - 1; at >= 0; at--) {
      const row = this.heldAt(at);
      if (Object.isNull(row) || !this.isHidden(row))
        return row;
      hidden?.set(row.id, row);
    }
    return null;
  }

  private shownAfter(sequence: number): Message | null {
    for (let at = sequence + 1; ; at++) {
      const row = this.heldAt(at);
      if (Object.isNull(row) || !this.isHidden(row))
        return row;
    }
  }
}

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
  private readonly revision: Signal<number>;
  private readonly isHidden: (message: Message) => boolean;
  private readonly isPlain: (message: Message) => boolean;
  private readonly linked: Map<string, boolean> = new Map();
  private seen: number = -1;

  public constructor(heldAt: (sequence: number) => Message | null, revision: Signal<number>, isHidden: (message: Message) => boolean,
    isPlain: (message: Message) => boolean) {
    this.heldAt = heldAt;
    this.revision = revision;
    this.isHidden = isHidden;
    this.isPlain = isPlain;
  }

  public continues(message: Message): boolean {
    return this.isPlain(message) && this.isLinked(message);
  }

  public followersOf(message: Message): readonly Message[] {
    this.revision();
    const followers: Message[] = [];
    for (let row = this.shownAfter(message.sequence); !Object.isNull(row) && this.continues(row); row = this.shownAfter(row.sequence))
      followers.push(row);
    return followers;
  }

  public shownBeforeOf(message: Message): Message | null {
    this.revision();
    return this.shownBefore(message.sequence, null);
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
    const origin = FormatterService.wakeOriginOf(message, id => hidden.get(id) ?? null);
    while (!Object.isNull(origin) && !Object.isNull(row)) {
      if (row.id === origin)
        return row.author === MessageAuthor.Provider;
      if (!this.isLinked(row))
        return false;
      row = this.shownBefore(row.sequence, null);
    }
    return false;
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

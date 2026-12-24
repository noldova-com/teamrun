/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, untracked, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { type Message, MessageAuthor } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { FormatterService } from "../services/formatter.service";
import { KeyedSignals } from "./keyed-signals";

export class HeldStretch {
  public readonly start: number;
  public readonly messages: Signal<readonly Message[]>;
  private readonly held: WritableSignal<readonly Message[]>;

  public constructor(start: number, messages: readonly Message[]) {
    this.start = start;
    this.held = signal(messages, { equal: KeyedSignals.areSame });
    this.messages = this.held.asReadonly();
  }

  public hold(messages: readonly Message[]): void {
    this.held.set(messages);
  }

  public places(): readonly number[] {
    return untracked(this.messages).map(t => t.sequence);
  }

  public static split(held: readonly Message[], known: readonly HeldStretch[]): readonly HeldStretch[] {
    const before = new Map(known.map((t): [number, HeldStretch] => [t.start, t]));
    const stretches: HeldStretch[] = [];
    let messages: Message[] = [];
    let cutIn = -1;
    const close = (): void => {
      const [first] = messages;
      if (Object.isUndefined(first))
        return;
      const same = before.get(first.sequence);
      same?.hold(messages);
      stretches.push(same ?? new HeldStretch(first.sequence, messages));
      messages = [];
    };
    for (const message of held) {
      const last = messages.at(-1);
      const block = HeldStretch.blockOf(message.sequence);
      const isCut = block !== cutIn && HeldStretch.isPersonsOwn(message);
      if (isCut)
        cutIn = block;
      if (isCut || !Object.isUndefined(last) && last.sequence + 1 !== message.sequence)
        close();
      messages.push(message);
    }
    close();
    return stretches;
  }

  private static blockOf(sequence: number): number {
    return Math.floor(sequence / Resources.stretchLength);
  }

  private static isPersonsOwn(message: Message): boolean {
    return message.author === MessageAuthor.User && Object.isNull(message.sender) && !message.isReadElsewhere && !FormatterService.startsTurn(message)
      && Object.isNull(FormatterService.steeredIntoOf(message)) && Object.isNull(FormatterService.wakeReceivedOf(message));
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

export class HeldMessages {
  private readonly bySequence: Map<number, Message> = new Map();
  private readonly byId: Map<string, Message> = new Map();
  private sorted: readonly Message[] | null = null;

  public get size(): number {
    return this.bySequence.size;
  }

  public get all(): readonly Message[] {
    this.sorted ??= [...this.bySequence.values()].toSorted((a, b) => a.sequence - b.sequence);
    return this.sorted;
  }

  public at(sequence: number): Message | null {
    return this.bySequence.get(sequence) ?? null;
  }

  public find(messageId: string): Message | null {
    return this.byId.get(messageId) ?? null;
  }

  public hold(message: Message): void {
    this.drop(message.sequence);
    this.bySequence.set(message.sequence, message);
    this.byId.set(message.id, message);
    this.sorted = null;
  }

  public drop(sequence: number): void {
    const message = this.at(sequence);
    if (Object.isNull(message))
      return;
    this.bySequence.delete(sequence);
    if (this.find(message.id) === message)
      this.byId.delete(message.id);
    this.sorted = null;
  }

  public clear(): void {
    this.bySequence.clear();
    this.byId.clear();
    this.sorted = null;
  }
}

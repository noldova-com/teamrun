/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message, Teammate } from "@noldova/teamrun.protocol";

import type { ActivityEntry } from "./activity-entry";

export class KeptRunWords {
  public readonly entries: readonly ActivityEntry[];
  public readonly text: string;
  private readonly message: Message | null;
  private readonly teammates: readonly Teammate[];

  public constructor(entries: readonly ActivityEntry[], text: string, message: Message | null = null, teammates: readonly Teammate[] = []) {
    this.entries = entries;
    this.text = text;
    this.message = message;
    this.teammates = teammates;
  }

  public names(message: Message, teammates: readonly Teammate[]): boolean {
    return Object.isNull(this.message) || this.message === message && this.teammates === teammates;
  }

  public isOf(entries: readonly ActivityEntry[]): boolean {
    return entries === this.entries
      || entries.length === this.entries.length && entries.every((t, index) => t.detail === this.entries[index]?.detail && t.result === this.entries[index]?.result);
  }
}

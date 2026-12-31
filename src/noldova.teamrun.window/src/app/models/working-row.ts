/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { IIdentified } from "../interfaces/i-identified";

export class WorkingRow implements IIdentified {
  public readonly id: string;
  public readonly teammateId: string | null;
  public readonly text: string;
  public readonly chatId: string;
  public readonly startedAt: string;

  public constructor(reply: Message, text: string) {
    this.id = reply.id;
    this.teammateId = reply.teammateId;
    this.text = text;
    this.chatId = reply.chatId;
    this.startedAt = reply.startedAt ?? reply.createdAt;
  }

  public static sameAll(first: readonly WorkingRow[], second: readonly WorkingRow[]): boolean {
    return first.length === second.length && first.every((row, index) => second[index]?.key === row.key);
  }

  private get key(): string {
    return JSON.stringify(this);
  }
}

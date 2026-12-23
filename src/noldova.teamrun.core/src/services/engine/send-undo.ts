/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";

import type { ISendSave } from "../../interfaces/i-send-save.js";
import type { ISendUndo } from "../../interfaces/i-send-undo.js";

export class SendUndo<T> implements ISendUndo {
  private readonly save: ISendSave<T>;
  private readonly kept: T[] = [];

  public constructor(save: ISendSave<T>) {
    this.save = save;
  }

  public keep(stored: T): void {
    this.kept.push(stored);
  }

  public async takeBackAsync(transaction: SqlTransaction): Promise<void> {
    for (const stored of this.kept)
      await this.save.takeBackAsync(stored, transaction);
  }

  public finishAsync(): Promise<void> {
    return this.save.finishTakeBackAsync();
  }

  public end(): void {
    this.save.endTakeBack();
  }
}

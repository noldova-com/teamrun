/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OpenAsk {
  public readonly id: string;
  public isOver: boolean;
  public edits: number = 0;

  public constructor(id: string, isOver: boolean) {
    this.id = id;
    this.isOver = isOver;
  }
}

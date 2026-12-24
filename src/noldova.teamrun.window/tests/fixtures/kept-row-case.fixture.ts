/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class KeptRowCase {
  public readonly part: string;
  public readonly selector: string;
  public readonly chatId: string;

  public constructor(part: string, selector: string, chatId: string) {
    this.part = part;
    this.selector = selector;
    this.chatId = chatId;
  }
}

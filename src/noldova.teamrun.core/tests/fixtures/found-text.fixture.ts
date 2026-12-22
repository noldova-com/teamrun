/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class FoundText {
  public readonly message: Message;
  public readonly text: string;

  public constructor(message: Message, text: string) {
    this.message = message;
    this.text = text;
  }
}

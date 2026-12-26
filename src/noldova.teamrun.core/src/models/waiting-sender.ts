/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class WaitingSender {
  public readonly id: string;
  public readonly name: string | null;
  public readonly since: number;

  public constructor(id: string, name: string | null, since: number) {
    this.id = id;
    this.name = name;
    this.since = since;
  }

  public static of(message: Message): WaitingSender {
    return new WaitingSender(message.id, message.sender?.commandLine === false ? message.sender.name : null, Date.parse(message.createdAt));
  }
}

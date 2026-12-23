/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ActiveRun, ITurnListener, ReplyRun } from "@noldova/teamrun.core";
import type { Message } from "@noldova/teamrun.protocol";

export class HeldRun {
  public readonly reply: Message;
  public readonly active: ActiveRun;
  public readonly run: ReplyRun;
  public readonly listener: ITurnListener;
  public readonly executed: Promise<void>;

  public constructor(reply: Message, active: ActiveRun, run: ReplyRun, listener: ITurnListener, executed: Promise<void>) {
    this.reply = reply;
    this.active = active;
    this.run = run;
    this.listener = listener;
    this.executed = executed;
  }
}

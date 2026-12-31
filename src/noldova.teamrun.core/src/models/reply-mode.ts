/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message, ProviderMode } from "@noldova/teamrun.protocol";

import type { ReplyRun } from "../services/engine/reply-run.js";

export class ReplyMode {
  public readonly reply: Message;
  public readonly mode: ProviderMode | null;
  public readonly run: ReplyRun;

  public constructor(reply: Message, mode: ProviderMode | null, run: ReplyRun) {
    this.reply = reply;
    this.mode = mode;
    this.run = run;
  }
}

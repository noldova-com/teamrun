/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { ModeGatePath } from "../enums/mode-gate-path.js";

export class ModeGateItem {
  public readonly path: ModeGatePath;
  public readonly reply: Message;
  public readonly kind: string;
  public readonly mode: string | null;
  public readonly planning: boolean;
  public readonly leftPlan: boolean;

  public constructor(path: ModeGatePath, reply: Message, kind: string, mode: string | null, planning: boolean, leftPlan: boolean = false) {
    this.path = path;
    this.reply = reply;
    this.kind = kind;
    this.mode = mode;
    this.planning = planning;
    this.leftPlan = leftPlan;
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

import type { ModeGatePath } from "../enums/mode-gate-path.js";
import type { HelperPlanner } from "./helper-planner.js";

export class ModeGateItem {
  public readonly path: ModeGatePath;
  public readonly reply: Message;
  public readonly kind: string;
  public readonly mode: string | null;
  public readonly planning: boolean;
  public readonly leftPlan: boolean;
  public readonly planner: HelperPlanner | null;
  public readonly ownerIds: readonly string[];

  public constructor(path: ModeGatePath, reply: Message, kind: string, mode: string | null, planning: boolean, leftPlan: boolean = false,
    planner: HelperPlanner | null = null, ownerIds: readonly string[] = []) {
    this.path = path;
    this.reply = reply;
    this.kind = kind;
    this.mode = mode;
    this.planning = planning;
    this.leftPlan = leftPlan;
    this.planner = planner;
    this.ownerIds = [...ownerIds];
  }
}

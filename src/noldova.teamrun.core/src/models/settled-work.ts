/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Approval } from "@noldova/teamrun.protocol";

import type { SettledRestore } from "./settled-restore.js";
import type { StoppedReply } from "./stopped-reply.js";
import type { StoppedSubAgents } from "./stopped-sub-agents.js";

export class SettledWork {
  public readonly ended: readonly StoppedReply[];
  public readonly stopped: readonly StoppedSubAgents[];
  public readonly cancelled: readonly Approval[];
  public readonly settled: SettledRestore;

  public constructor(ended: readonly StoppedReply[], stopped: readonly StoppedSubAgents[], cancelled: readonly Approval[], settled: SettledRestore) {
    this.ended = ended;
    this.stopped = stopped;
    this.cancelled = cancelled;
    this.settled = settled;
  }
}

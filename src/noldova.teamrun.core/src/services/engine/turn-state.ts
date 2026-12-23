/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ActiveRun } from "../../models/active-run.js";
import type { ReplyWork } from "../../models/reply-work.js";
import type { TurnToolSession } from "../../models/turn-tool-session.js";
import { AgentStops } from "./agent-stops.js";
import type { ReplyRun } from "./reply-run.js";

export class TurnState {
  public readonly groups: Map<string, ReplyWork[]> = new Map();
  public readonly opening: Set<ReplyWork> = new Set();
  public readonly turns: Map<string, ReplyWork> = new Map();
  public readonly runs: Map<string, ActiveRun> = new Map();
  public readonly replyRuns: Map<ReplyWork, ReplyRun> = new Map();
  public readonly runWaits: Map<ReplyWork, Set<() => void>> = new Map();
  public readonly groupJoins: Map<ReplyWork[], () => void> = new Map();
  public readonly continuing: Set<string> = new Set();
  public readonly sessions: TurnToolSession[] = [];
  public readonly agentStops: AgentStops = new AgentStops();
  public closing: boolean = false;

  public join(group: ReplyWork[], items: readonly ReplyWork[], before: ReplyWork | null = null): void {
    group.splice(Object.isNull(before) ? group.length : group.indexOf(before), 0, ...items);
    this.lookAgain(group);
  }

  public lookAgain(group: ReplyWork[] | null): void {
    if (!Object.isNull(group))
      this.groupJoins.get(group)?.();
  }
}

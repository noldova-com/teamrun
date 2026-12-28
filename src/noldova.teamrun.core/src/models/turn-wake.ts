/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { WakeReach } from "./wake-reach.js";

export class TurnWake {
  public readonly taskId: string | null;
  public readonly command: string | null;
  public readonly compaction: boolean;
  public readonly description: string | null;
  public readonly precedesReply: boolean;
  public readonly waitsItsTurn: boolean;
  public readonly endedTaskIds: readonly string[];
  public readonly followsStop: boolean;
  public readonly endedSubAgentIds: readonly string[];
  public readonly endedTaskNames: ReadonlyMap<string, string | null>;
  public readonly isSubAgent: boolean;
  public readonly exceeds: (reach: WakeReach) => boolean;

  public constructor(taskId: string | null, command: string | null, compaction: boolean = false, description: string | null = null,
    precedesReply: boolean = false, waitsItsTurn: boolean = false,
    endedTaskIds: readonly string[] = Object.isNull(taskId) ? [] : [taskId], followsStop: boolean = false, endedSubAgentIds: readonly string[] = [],
    endedTaskNames: ReadonlyMap<string, string | null> = new Map(), exceeds: (reach: WakeReach) => boolean = TurnWake.fits) {
    this.taskId = taskId;
    this.command = command;
    this.compaction = compaction;
    this.description = description;
    this.precedesReply = precedesReply;
    this.waitsItsTurn = waitsItsTurn;
    this.endedTaskIds = [...endedTaskIds];
    this.followsStop = followsStop;
    this.endedSubAgentIds = [...endedSubAgentIds];
    this.endedTaskNames = new Map(endedTaskNames);
    this.exceeds = exceeds;
    this.isSubAgent = endedSubAgentIds.length > 0 && endedSubAgentIds.length === endedTaskIds.length;
  }

  public static subAgent(taskId: string, description: string, waitsItsTurn: boolean = false): TurnWake {
    return new TurnWake(taskId, description, false, null, false, waitsItsTurn, [taskId], false, [taskId]);
  }

  public launchedWith(exceeds: (reach: WakeReach) => boolean): TurnWake {
    return new TurnWake(this.taskId, this.command, this.compaction, this.description, this.precedesReply, this.waitsItsTurn, this.endedTaskIds,
      this.followsStop, this.endedSubAgentIds, this.endedTaskNames, exceeds);
  }

  private static fits(): boolean {
    return false;
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Resources as ProtocolResources, type WrittenTime } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { ReplyStop } from "./reply-stop.js";

export class ReplyEnding {
  public readonly words: string;
  public readonly reason: string | null;
  public readonly stop: ReplyStop | null;
  public readonly asked: string | null;
  public readonly isUnread: boolean;
  public readonly times: readonly WrittenTime[];

  public constructor(words: string, reason: string | null = null, stop: ReplyStop | null = null, asked: string | null = null, isUnread: boolean = false,
    times: readonly WrittenTime[] = []) {
    const cleaned = Object.isNull(reason) ? null : Resources.cleanReason(reason);
    this.words = words;
    this.reason = cleaned;
    this.stop = stop;
    this.asked = Object.isNull(asked) ? null : Resources.shortenMessage(asked);
    this.isUnread = isUnread;
    this.times = Object.isNull(cleaned) ? [] : times.filter(t => t.isIn(cleaned));
  }

  public get text(): string {
    return Resources.formatReplyEnding(Object.isNull(this.stop) ? this.words : Resources.formatReplyStopped(this.stop.teammateName),
      this.isUnread ? this.asked : null, this.reason);
  }

  public toJson(): JsonObject {
    return {
      [ProtocolResources.endingField]: this.text,
      ...Object.isNull(this.reason) ? {} : { [ProtocolResources.reasonField]: this.reason },
      ...this.times.length === 0 ? {} : { [ProtocolResources.timesField]: this.times.map(t => t.toJson()) },
      ...Object.isNull(this.stop) ? {} : { [ProtocolResources.stopField]: this.stop.id, [ProtocolResources.stoppedByField]: this.stop.teammateName },
      ...Object.isNull(this.asked) ? {} : { [ProtocolResources.askedField]: this.asked },
      ...this.isUnread ? { [ProtocolResources.unreadField]: true } : {}
    };
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { ReplyStop } from "./reply-stop.js";

export class ReplyEnding {
  public readonly words: string;
  public readonly reason: string | null;
  public readonly stop: ReplyStop | null;
  public readonly asked: string | null;
  public readonly isUnread: boolean;

  public constructor(words: string, reason: string | null = null, stop: ReplyStop | null = null, asked: string | null = null, isUnread: boolean = false) {
    this.words = words;
    this.reason = Object.isNull(reason) ? null : Resources.cleanReason(reason);
    this.stop = stop;
    this.asked = Object.isNull(asked) ? null : Resources.shortenMessage(asked);
    this.isUnread = isUnread;
  }

  public get text(): string {
    return Resources.formatReplyEnding(Object.isNull(this.stop) ? this.words : Resources.formatReplyStopped(this.stop.teammateName),
      this.isUnread ? this.asked : null, this.reason);
  }

  public toJson(): JsonObject {
    return {
      [ProtocolResources.endingField]: this.text,
      ...Object.isNull(this.reason) ? {} : { [ProtocolResources.reasonField]: this.reason },
      ...Object.isNull(this.stop) ? {} : { [ProtocolResources.stopField]: this.stop.id, [ProtocolResources.stoppedByField]: this.stop.teammateName },
      ...Object.isNull(this.asked) ? {} : { [ProtocolResources.askedField]: this.asked },
      ...this.isUnread ? { [ProtocolResources.unreadField]: true } : {}
    };
  }
}

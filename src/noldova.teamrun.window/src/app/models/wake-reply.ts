/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { WakeEnding } from "./wake-ending";

export class WakeReply {
  public constructor(public readonly name: string, public readonly status: MessageStatus, public readonly text: string | null,
    public readonly ending: WakeEnding | null = null) {
  }

  public static joinStops(replies: readonly WakeReply[]): readonly WakeReply[] {
    const joined: WakeReply[] = [];
    for (const reply of replies) {
      const index = joined.findIndex(t => t.ending?.isStop === true && t.ending.stop === reply.ending?.stop);
      const first = joined[index];
      if (Object.isUndefined(first))
        joined.push(reply);
      else
        joined[index] = first.with(reply);
    }
    return joined;
  }

  public get outcome(): string {
    return Resources.formatWakeReplyOutcome(this.status, this.ending);
  }

  public get isAnswered(): boolean {
    return !Object.isNull(this.text) || !Object.isNull(this.ending);
  }

  public get words(): string | null {
    return WakeReply.joined([Object.isNull(this.ending) ? null : this.outcome, this.body]);
  }

  public get body(): string | null {
    return WakeReply.joined([this.text, this.ending?.askedText ?? null]);
  }

  private static joined(texts: readonly (string | null)[]): string | null {
    const parts = texts.filter(t => !Object.isNull(t));
    return parts.length === 0 ? null : parts.join(Resources.paragraphSeparator);
  }

  private with(other: WakeReply): WakeReply {
    const names = [...new Set([...this.name.split(Resources.wakeNamesSeparator), other.name])];
    return new WakeReply(names.join(Resources.wakeNamesSeparator), this.status, WakeReply.joined([this.text, other.text]),
      [this.ending, other.ending].filter(t => !Object.isNull(t)).reduce((t, u) => t.with(u)));
  }
}

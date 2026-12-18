/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Message } from "@noldova/teamrun.protocol";

export class HeaderGroup {
  public readonly members: readonly Message[];
  public readonly workers: readonly Message[];
  public readonly unreadBefore: number | null;
  private readonly breaks: ReadonlySet<string>;

  public constructor(members: readonly Message[], workers: readonly Message[], unreadBefore: number | null = null, breaks: ReadonlySet<string> = new Set()) {
    this.members = members;
    this.workers = workers;
    this.unreadBefore = unreadBefore;
    this.breaks = breaks;
  }

  public partOf(message: Message): readonly Message[] {
    const place = this.members.findIndex(t => t.id === message.id);
    const start = this.members.findLastIndex((t, index) => index <= place && this.breaks.has(t.id));
    const end = this.members.findIndex((t, index) => index > place && this.breaks.has(t.id));
    return this.members.slice(Math.max(start, 0), end < 0 ? this.members.length : end);
  }

  public startsPart(message: Message): boolean {
    return this.members.reduce(first => first).id === message.id || this.breaks.has(message.id);
  }

  public workersOf(message: Message): readonly Message[] {
    const part = new Set(this.partOf(message).map(t => t.id));
    return this.workers.filter(t => part.has(this.members.reduce((owner, member) => member.sequence <= t.sequence ? member : owner).id));
  }
}

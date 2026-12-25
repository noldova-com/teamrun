/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import { FormatterService } from "../services/formatter.service";
import type { RequestEntry } from "./request-entry";

export class RunningRequests {
  private readonly replies: Message[] = [];
  private readonly taken: Set<string> = new Set();

  public readonly held: Map<string, readonly RequestEntry[]> = new Map();
  public readonly holders: Map<string, Message> = new Map();

  public add(reply: Message): void {
    if (Object.isNull(FormatterService.usageHandOffOf(reply)))
      this.replies.push(reply);
  }

  public holds(request: RequestEntry): boolean {
    return this.taken.has(request.row.approval.id);
  }

  public take(note: Message, requests: readonly RequestEntry[], staysOutside: (rest: readonly RequestEntry[]) => boolean): boolean {
    const answered = new Map<RequestEntry, Message>();
    for (const request of requests) {
      const reply = this.replies.findLast(t => RunningRequests.ranFor(t, request));
      if (!Object.isUndefined(reply))
        answered.set(request, reply);
    }
    const rest = requests.filter(t => !answered.has(t));
    if (answered.size === 0 || rest.length > 0 && staysOutside(rest))
      return false;
    answered.forEach((reply, request) => {
      if (!this.holds(request))
        this.held.set(reply.id, [...this.held.get(reply.id) ?? [], request]);
      this.taken.add(request.row.approval.id);
      if (rest.length === 0)
        this.holders.set(note.id, reply);
    });
    return rest.length === 0;
  }

  private static ranFor(reply: Message, request: RequestEntry): boolean {
    const { createdAt, decidedAt } = request.row.approval;
    return !Object.isNull(reply.startedAt) && !Object.isNull(decidedAt) && Date.parse(reply.startedAt) <= Date.parse(createdAt)
      && (Object.isNull(reply.endedAt) || Date.parse(decidedAt) < Date.parse(reply.endedAt));
  }
}

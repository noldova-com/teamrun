/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ReplyPanel } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { MessageQuery } from "./message-query.js";
import { MessageReach } from "./message-reach.js";

export class ReplyPageRead {
  public readonly chatId: string;
  public readonly limit: number;
  private readonly panel: ReplyPanel;
  private readonly before: number;
  private readonly after: number;
  private readonly isAscending: boolean;

  public constructor(chatId: string, panel: ReplyPanel, before: number, after: number, limit: number, isAscending: boolean) {
    this.chatId = chatId;
    this.panel = panel;
    this.before = before;
    this.after = after;
    this.limit = limit;
    this.isAscending = isAscending;
  }

  public get query(): MessageQuery {
    return this.queryOf(this.before, this.after, this.limit, MessageReach.ofChat(this.chatId));
  }

  public get places(): MessageQuery {
    return new MessageQuery(Resources.formatReplyPlacesQuery(this.isAscending), [this.chatId, this.before, this.after], MessageReach.ofChat(this.chatId));
  }

  public get isOfPlans(): boolean {
    return this.panel === ReplyPanel.Plan;
  }

  public planAt(place: number): MessageQuery {
    return new MessageQuery(Resources.formatPlanReplyQuery(this.isAscending), [this.chatId, place + 1, place - 1, 1], MessageReach.none);
  }

  public laterPlansOf(place: number): MessageQuery {
    return new MessageQuery(Resources.selectLaterPlanPlaces, [this.chatId, place], MessageReach.none);
  }

  public replacedAt(place: number, later: number): MessageQuery {
    return new MessageQuery(Resources.selectPlanReplacedAt, [this.chatId, place, later], MessageReach.none);
  }

  public queryAt(places: readonly number[], limit: number): MessageQuery {
    return this.queryOf(Math.max(...places) + 1, Math.min(...places) - 1, limit, MessageReach.none);
  }

  private queryOf(before: number, after: number, limit: number, reach: MessageReach): MessageQuery {
    return new MessageQuery(Resources.formatReplyPageQuery(this.panel, this.isAscending), [this.chatId, before, after, limit], reach);
  }
}

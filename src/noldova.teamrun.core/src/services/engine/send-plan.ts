/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Chat, MessageSender, RequestedSettings, Teammate } from "@noldova/teamrun.protocol";

import type { ReplyWork } from "../../models/reply-work.js";
import type { WorkFolder } from "../../models/work-folder.js";
import { Resources } from "../../resources.js";

export class SendPlan {
  public readonly chat: Chat;
  public readonly folder: WorkFolder;
  public readonly origin: ReplyWork | null;
  public readonly sender: MessageSender | null;
  public readonly group: ReplyWork[] | null;
  public readonly mentions: readonly Teammate[];
  public readonly called: readonly Teammate[];
  public readonly participants: readonly Teammate[];
  public readonly defaultReply: RequestedSettings | null;
  public readonly providerId: string | null;
  public readonly hop: number;
  public readonly limit: number;
  public readonly turns: number;
  public readonly turnLimit: number;
  public readonly signedOut: ReadonlySet<string>;

  public constructor(chat: Chat, folder: WorkFolder, origin: ReplyWork | null, sender: MessageSender | null, group: ReplyWork[] | null,
    mentions: readonly Teammate[], called: readonly Teammate[], participants: readonly Teammate[], defaultReply: RequestedSettings | null,
    providerId: string | null, hop: number, limit: number, turns: number = hop + 1, turnLimit: number = Number.POSITIVE_INFINITY,
    signedOut: ReadonlySet<string> = new Set()) {
    this.chat = chat;
    this.folder = folder;
    this.origin = origin;
    this.sender = sender;
    this.group = group;
    this.mentions = mentions;
    this.called = called;
    this.participants = participants;
    this.defaultReply = defaultReply;
    this.providerId = providerId;
    this.hop = hop;
    this.limit = limit;
    this.turns = turns;
    this.turnLimit = turnLimit;
    this.signedOut = signedOut;
  }

  public get stopped(): boolean {
    return this.hop > this.limit || this.turns > this.turnLimit;
  }

  public get stopNote(): string {
    return this.hop > this.limit ? Resources.formatChainStopped(this.limit) : Resources.formatChainTurnsStopped(this.turnLimit);
  }
}

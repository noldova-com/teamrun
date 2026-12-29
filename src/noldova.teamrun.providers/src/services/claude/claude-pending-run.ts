/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKResultMessage, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";

import type { ClaudeTurn } from "./claude-turn.js";

export class ClaudePendingRun {
  public readonly turn: ClaudeTurn;
  public uuid: string;
  public readonly done: PromiseWithResolvers<boolean>;
  public readonly environment: Readonly<Record<string, string>>;
  public readonly interrupted: () => void;
  public readonly confirm: (() => Promise<void>) | null;
  public held: SDKUserMessage | null = null;
  public ended: SDKResultMessage | null = null;
  public readonly written: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public isReleasing: boolean = false;
  public isWritten: boolean = false;
  public isReceived: boolean = false;
  public isTaken: boolean = false;
  public awaitsRun: boolean = false;
  public isDropped: boolean = false;
  public isSent: boolean = false;
  public isOwnTurn: boolean = false;
  public isEnding: boolean = false;
  public isStopSent: boolean = false;
  public ranAfterWrite: boolean | null = null;
  public hadWork: boolean = false;
  public followsTask: boolean = false;

  public constructor(turn: ClaudeTurn, uuid: string, done: PromiseWithResolvers<boolean>, environment: Readonly<Record<string, string>>,
    interrupted: () => void, confirm: (() => Promise<void>) | null = null) {
    this.turn = turn;
    this.uuid = uuid;
    this.done = done;
    this.environment = environment;
    this.interrupted = interrupted;
    this.confirm = confirm;
  }

  public get isGoing(): boolean {
    return this.isReleasing || this.isSent;
  }

  public markWritten(): void {
    this.isWritten = true;
    this.written.resolve();
  }

  public continueWith(uuid: string, ended: SDKResultMessage): void {
    this.uuid = uuid;
    this.ended = ended;
    this.isReceived = true;
    this.isTaken = false;
    this.isDropped = false;
    this.isStopSent = false;
  }

  public noteWork(): void {
    this.hadWork = true;
    this.awaitsRun = false;
  }

  public noteRun(followsTask: boolean): void {
    this.ranAfterWrite = this.isWritten;
    this.awaitsRun = false;
    this.followsTask = followsTask;
    this.hadWork = false;
  }
}

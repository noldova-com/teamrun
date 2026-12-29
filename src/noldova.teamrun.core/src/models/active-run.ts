/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { ServiceException } from "@noldova/teamrun.services";
import { type ApprovalDecideParams, ErrorCode } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { ReplyEndedException } from "../exceptions/reply-ended.exception.js";
import type { ReplyStop } from "./reply-stop.js";

export class ActiveRun {
  private readonly controller: AbortController = new AbortController();
  private afterTurnController: AbortController | null = null;
  private stopAfterTurn: (() => Promise<void>) | null = null;
  private helpersWork: (() => boolean) | null = null;
  private readonly decisions: Map<string, PromiseWithResolvers<ApprovalDecideParams>> = new Map();
  private ending: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly asking: PromiseWithResolvers<void> = Promise.withResolvers();
  private cancelled: boolean = false;
  private closed: boolean = false;
  private kept: boolean = false;
  private firstStart: string | null = null;
  private stopText: string | null = null;
  private stoppedBy: ReplyStop | null = null;
  private updated: boolean = false;
  private missedText: string | null = null;
  private held: boolean = false;

  public readonly messageId: string;

  public constructor(messageId: string) {
    ArgumentException.throwIfNullOrWhitespace(messageId, Resources.messageIdParameterName);

    this.messageId = messageId;
  }

  public get signal(): AbortSignal {
    return this.controller.signal;
  }

  public startOnce(now: string): string {
    if (Object.isNull(this.firstStart))
      this.firstStart = now;
    return this.firstStart;
  }

  public startAgain(now: string): string {
    this.firstStart = now;
    return now;
  }

  public get isCancelled(): boolean {
    return this.cancelled;
  }

  public get isStoppedAfterTurn(): boolean {
    return this.afterTurnController?.signal.aborted ?? false;
  }

  public get isAwaitingDecision(): boolean {
    return this.decisions.size > 0;
  }

  public get stopNote(): string | null {
    return this.stopText;
  }

  public noteStop(note: string): void {
    this.stopText = note;
  }

  public get missedNote(): string | null {
    return this.missedText;
  }

  public closeFor(isUpdate: boolean, missedNote: string | null): void {
    if (isUpdate)
      this.stopForUpdate();
    else {
      this.missedText = this.cancelled ? null : missedNote;
      this.cancel();
    }
  }

  public get stop(): ReplyStop | null {
    return this.stoppedBy;
  }

  public noteStopper(stop: ReplyStop): void {
    if (!this.cancelled)
      this.stoppedBy = stop;
  }

  public get isStoppedByUpdate(): boolean {
    return this.updated;
  }

  public stopForUpdate(): void {
    this.updated ||= !this.cancelled;
    this.cancel();
  }

  public get isStoppedByPerson(): boolean {
    return this.cancelled && !this.updated;
  }

  public passStopTo(next: ActiveRun): void {
    if (this.updated)
      next.stopForUpdate();
    else if (this.cancelled)
      next.cancel();
  }

  public get isHeld(): boolean {
    return this.held;
  }

  public hold(): void {
    this.held = true;
  }

  public letGo(): void {
    this.held = false;
  }

  public get isOpen(): boolean {
    return !this.closed;
  }

  public get isKept(): boolean {
    return this.kept;
  }

  public get hasHelpers(): boolean {
    return this.kept && this.helpersWork?.() === true;
  }

  public get released(): Promise<void> {
    return this.ending.promise;
  }

  public get asked(): Promise<void> {
    return this.asking.promise;
  }

  public hasDecision(approvalId: string): boolean {
    return this.decisions.has(approvalId);
  }

  public awaitDecision(approvalId: string): Promise<ApprovalDecideParams> {
    ArgumentException.throwIfNullOrWhitespace(approvalId, Resources.approvalIdParameterName);
    if (this.closed || this.cancelled || this.decisions.has(approvalId))
      return Promise.reject(new ServiceException(ErrorCode.Conflict, Resources.formatMessageNotOpen(this.messageId), [this.messageId]));
    const decision = Promise.withResolvers<ApprovalDecideParams>();
    this.decisions.set(approvalId, decision);
    this.asking.resolve();
    return decision.promise;
  }

  public decide(params: ApprovalDecideParams): boolean {
    const decision = this.decisions.get(params.approvalId);
    if (Object.isUndefined(decision))
      return false;

    this.decisions.delete(params.approvalId);
    decision.resolve(params);
    return true;
  }

  public withdraw(approvalId: string): boolean {
    const decision = this.decisions.get(approvalId);
    if (Object.isUndefined(decision))
      return false;

    this.decisions.delete(approvalId);
    decision.reject(new ServiceException(ErrorCode.Conflict, Resources.formatApprovalWithdrawn(approvalId), [approvalId]));
    return true;
  }

  public afterTurn(): AbortSignal {
    this.afterTurnController = new AbortController();
    return this.afterTurnController.signal;
  }

  public keepOpen(stopAfterTurn: () => Promise<void>, helpersWork: () => boolean): void {
    this.kept = !this.cancelled;
    this.stopAfterTurn = stopAfterTurn;
    this.helpersWork = helpersWork;
  }

  public cancel(): void {
    this.cancelled = true;
    this.kept = false;
    this.afterTurnController?.abort();
    this.controller.abort();
    this.close();
  }

  public async cancelAfterTurn(): Promise<void> {
    this.cancelled = true;
    this.rejectDecisions();
    await this.stopAfterTurn?.();
  }

  public close(): void {
    this.controller.abort(new ReplyEndedException());
    if (!this.kept)
      this.release();
  }

  public release(): void {
    this.kept = false;
    this.closed = true;
    this.rejectDecisions();
    this.ending.resolve();
  }

  public reopen(stopAfterTurn: () => Promise<void>, helpersWork: () => boolean): void {
    this.closed = false;
    this.kept = true;
    this.ending = Promise.withResolvers();
    this.stopAfterTurn = stopAfterTurn;
    this.helpersWork = helpersWork;
  }

  private rejectDecisions(): void {
    for (const decision of this.decisions.values())
      decision.reject(new ServiceException(ErrorCode.Conflict, Resources.formatMessageNotOpen(this.messageId), [this.messageId]));
    this.decisions.clear();
  }
}

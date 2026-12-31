/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SaveStep } from "../enums/save-step.js";
import { Resources } from "../resources.js";

export class LoggedSave {
  private stepValue: SaveStep = SaveStep.Turn;
  private stepBegun: number;
  private longestValue: SaveStep = SaveStep.Turn;
  private longestTime: number = 0;
  private statementValue: string | null;
  private hasChanged: boolean = false;
  private readonly heldBefore: number;
  private stepHeldBefore: number;

  public readonly begun: number;

  public constructor(now: number, statement: string | null = null, held: number = 0) {
    this.begun = now;
    this.stepBegun = now;
    this.statementValue = statement;
    this.heldBefore = held;
    this.stepHeldBefore = held;
  }

  public get step(): SaveStep {
    return this.stepValue;
  }

  public get longestStep(): SaveStep {
    return this.longestValue;
  }

  public get longestMilliseconds(): number {
    return this.longestTime;
  }

  public get statement(): string | null {
    return this.statementValue;
  }

  public get name(): string {
    return Object.isNull(this.statementValue) ? Resources.unnamedSave : Resources.nameStatement(this.statementValue);
  }

  public enter(step: SaveStep, now: number, held: number = 0): void {
    const spent = this.measureStep(now, held);
    if (spent > this.longestTime) {
      this.longestTime = spent;
      this.longestValue = this.stepValue;
    }
    this.stepValue = step;
    this.stepBegun = now;
    this.stepHeldBefore = held;
  }

  public run(statement: string): void {
    const isChange = Resources.changePattern.test(statement);
    if (!isChange && (this.hasChanged || Resources.transactionPattern.test(statement)))
      return;
    this.statementValue = statement;
    this.hasChanged = isChange;
  }

  public measure(now: number): number {
    return now - this.begun;
  }

  public measureStep(now: number, held: number = 0): number {
    const spent = now - this.stepBegun;
    return Resources.diskSteps.has(this.stepValue) ? Math.max(0, spent - (held - this.stepHeldBefore)) : spent;
  }

  public measureHeld(now: number, held: number): number {
    return Math.min(this.measure(now), held - this.heldBefore);
  }
}

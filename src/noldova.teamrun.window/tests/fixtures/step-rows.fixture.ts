/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required } from "./required.fixture";

export class StepRows {
  public static readonly listed: string = "nol-teamrun-activity-block .call-row";
  public static readonly running: string = ".activity-step";
  private static readonly line: string = ".activity-line";
  private readonly element: () => HTMLElement;

  public constructor(element: () => HTMLElement) {
    this.element = element;
  }

  public boxOf(selector: string, index: number = 0): DOMRect {
    return this.rowOf(selector, index).getBoundingClientRect();
  }

  public runningPlace(): number {
    return this.boxOf(StepRows.running).top - this.boxOf(StepRows.line).bottom;
  }

  public lastListedPlace(): number {
    return this.boxOf(StepRows.listed, -1).top - this.boxOf(StepRows.line).bottom;
  }

  public titles(): string[] {
    return [...this.element().querySelectorAll(".call-title, .activity-step-title")].map(t => Required.of(t.textContent).trim());
  }

  public isRunningUnderList(): boolean {
    return this.boxOf(StepRows.running).top >= this.boxOf(StepRows.listed, -1).bottom - 0.5;
  }

  private rowOf(selector: string, index: number): Element {
    return Required.of([...this.element().querySelectorAll(selector)].at(index));
  }
}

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
  public static readonly listed: string = "nol-teamrun-activity-block .step";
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
    return [...this.element().querySelectorAll(".step-title, .activity-step-title")].map(t => Required.of(t.textContent).trim());
  }

  public isRunningUnderList(): boolean {
    return this.boxOf(StepRows.running).top >= this.boxOf(StepRows.listed, -1).bottom - 0.5;
  }

  public lookOf(selector: string): readonly (string | number)[] {
    const row = this.rowOf(selector, 0);
    const box = row.getBoundingClientRect();
    const glyph = Required.of(row.querySelector(`${selector.split(" ").at(-1)}-glyph`)).getBoundingClientRect();
    const title = Required.of(row.querySelector(`${selector.split(" ").at(-1)}-title`));
    const style = getComputedStyle(title);
    const places = [box.left, box.height, glyph.left, glyph.width, glyph.top + glyph.height / 2 - box.top, title.getBoundingClientRect().left];
    return [style.fontSize, style.lineHeight, ...places.map(t => Math.round(t * 2) / 2)];
  }

  private rowOf(selector: string, index: number): Element {
    return Required.of([...this.element().querySelectorAll(selector)].at(index));
  }
}

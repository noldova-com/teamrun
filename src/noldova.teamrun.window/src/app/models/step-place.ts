/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class StepPlace {
  public readonly body: Element;
  public readonly key: string;
  public readonly top: number;
  public readonly bottom: number;
  public readonly end: number;
  private readonly text: string;

  private constructor(body: Element, content: Element, row: number) {
    const { top, bottom } = content.getBoundingClientRect();
    this.body = body;
    this.key = String(body.getAttribute(Resources.loneStepAttribute));
    this.top = top - row;
    this.bottom = bottom - row;
    this.end = body.getBoundingClientRect().bottom - row;
    this.text = content.textContent.trim();
  }

  public static of(body: Element, row: Element): readonly StepPlace[] {
    return [...body.querySelectorAll(Resources.stepContentSelector)].slice(0, 1).map(t => new StepPlace(body, t, row.getBoundingClientRect().top));
  }

  public movedTo(place: StepPlace): number {
    const hasLostStart = place.text.length < this.text.length && this.text.endsWith(place.text);
    return hasLostStart ? this.bottom - place.bottom : this.top - place.top;
  }
}

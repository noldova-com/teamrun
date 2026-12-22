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

  private constructor(body: Element, content: DOMRect, row: number) {
    this.body = body;
    this.key = String(body.getAttribute(Resources.loneStepAttribute));
    this.top = content.top - row;
    this.bottom = content.bottom - row;
    this.end = body.getBoundingClientRect().bottom - row;
  }

  public static of(body: Element, row: Element): readonly StepPlace[] {
    return [...body.querySelectorAll(Resources.stepContentSelector)].slice(0, 1).map(t => new StepPlace(body, t.getBoundingClientRect(), row.getBoundingClientRect().top));
  }
}

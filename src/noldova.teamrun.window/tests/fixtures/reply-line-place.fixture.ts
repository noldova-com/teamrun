/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ReplyTops } from "./reply-tops.fixture";
import { Required } from "./required.fixture";

export class ReplyLinePlace {
  private readonly element: () => HTMLElement;

  public constructor(element: () => HTMLElement) {
    this.element = element;
  }

  public isUnderContent(): boolean {
    const shown = [...this.element().querySelectorAll(".nol-markdown-view, .run-toggle")].filter(t => Object.isNull(t.closest("nol-teamrun-activity-block")));

    return this.line().top >= Required.of(shown.at(-1)).getBoundingClientRect().bottom - 0.5;
  }

  public isStepUnderLine(): boolean {
    const step = this.element().querySelector(".activity-step");

    return Object.isNull(step) || step.getBoundingClientRect().top >= this.line().bottom - 0.5;
  }

  public isInContent(): boolean {
    const end = this.element().querySelector(".activity-step") ?? this.element().querySelector(".activity-line");

    return Required.of(end).getBoundingClientRect().bottom <= this.boxOf(".nol-message-content").bottom + 0.5;
  }

  public textBox(text: string): DOMRect {
    return Required.of([...this.element().querySelectorAll(".nol-markdown-view")].find(t => t.textContent?.trim() === text)).getBoundingClientRect();
  }

  public topsTo(lastText: string): ReplyTops {
    return new ReplyTops(this.boxOf(".nol-markdown-view").top, this.boxOf(".run-toggle").top, this.textBox(lastText).top);
  }

  private line(): DOMRect {
    return this.boxOf(".activity-line");
  }

  private boxOf(selector: string): DOMRect {
    return Required.of(this.element().querySelector(selector)).getBoundingClientRect();
  }
}

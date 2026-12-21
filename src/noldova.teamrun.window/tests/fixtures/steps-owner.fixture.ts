/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class StepsOwner {
  public constructor(public readonly name: string, private readonly element: HTMLElement, private readonly controls: readonly string[]) {
  }

  public get text(): string {
    return `${this.name}: ${this.controls.join(", ")}`;
  }

  public get stops(): boolean {
    return this.controls.includes("Stop");
  }

  public get time(): string {
    return Required.of(this.element.querySelector(".nol-message-header > .nol-message-time")).textContent.replace("\u202f", " ").trim();
  }

  public get work(): string {
    return [...this.element.querySelectorAll<HTMLElement>(".name-text, .footer-work .activity-label")]
      .filter(t => t.checkVisibility()).map(t => t.innerText.trim()).join(" and ");
  }

  public button(selector: string): HTMLElement {
    return Required.of(this.element.querySelector<HTMLElement>(selector));
  }
}

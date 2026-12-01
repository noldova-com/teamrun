/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PageBackdrops {
  private readonly added: Element[] = [];

  public show(): HTMLElement {
    const backdrop = this.append();
    backdrop.classList.add("cdk-overlay-backdrop");
    return backdrop;
  }

  public host(): HTMLElement {
    return this.append();
  }

  public removeAll(): void {
    for (const element of this.added.splice(0))
      element.remove();
  }

  private append(): HTMLElement {
    const element = document.createElement("div");
    document.body.append(element);
    this.added.push(element);
    return element;
  }
}

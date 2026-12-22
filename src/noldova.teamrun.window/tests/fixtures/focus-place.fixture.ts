/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class FocusPlace {
  public static read(): string {
    const runner = window.parent.document;
    return `the spec's document ${FocusPlace.describe(document)}; the runner's document around it ${FocusPlace.describe(runner)}`;
  }

  private static describe(owner: Document): string {
    const element = owner.activeElement;
    const name = Object.isNull(element) ? "nothing" : [element.localName, ...element.classList].join(".");
    return `${owner.hasFocus() ? "had" : "didn't have"} the page's focus, with ${name} as its active element`;
  }
}

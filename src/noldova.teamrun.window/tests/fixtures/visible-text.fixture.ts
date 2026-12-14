/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class VisibleText {
  public static edgesOf(element: HTMLElement): { readonly capitals: number; readonly baseline: number } {
    const probe = element.ownerDocument.createElement("span");
    probe.style.cssText = "display: inline-block; width: 0; height: 1cap;";
    element.prepend(probe);
    const { top, bottom } = probe.getBoundingClientRect();
    probe.remove();

    return { capitals: top, baseline: bottom };
  }
}

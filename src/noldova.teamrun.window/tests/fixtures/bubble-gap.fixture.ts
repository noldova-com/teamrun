/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class BubbleGap {
  public static of(box: Element, button: Element): number {
    const target = button.getBoundingClientRect();
    const fill = Number.parseFloat(getComputedStyle(button, "::before").height);
    return (target.top + target.bottom - fill) / 2 - box.getBoundingClientRect().bottom;
  }

  public static lengthIn(place: Element, length: string): number {
    const ruler = document.createElement("div");
    ruler.style.cssText = `position: absolute; visibility: hidden; height: ${length}`;
    place.append(ruler);
    const { height } = ruler.getBoundingClientRect();
    ruler.remove();
    return height;
  }
}

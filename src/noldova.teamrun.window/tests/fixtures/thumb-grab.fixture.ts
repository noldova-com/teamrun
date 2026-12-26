/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Required } from "./required.fixture";

export class ThumbGrab {
  private static readonly TRACK: number = 8;

  private readonly view: HTMLElement;
  private readonly scrollTop: PropertyDescriptor;
  private count: number = 0;

  public constructor(view: HTMLElement, place: number = ThumbGrab.TRACK) {
    this.view = view;
    this.scrollTop = Required.of(Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop"));
    const box = view.getBoundingClientRect();
    Object.defineProperty(view, "scrollTop", {
      configurable: true,
      get: () => this.scrollTop.get?.call(view),
      set: (value: number) => {
        this.count += 1;
        this.scrollTop.set?.call(view, value);
      }
    });
    const content = view.clientWidth * box.width / view.offsetWidth;
    view.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: box.left + (content + box.width) / 2, clientY: box.top + place, button: 0, buttons: 1 }));
    view.dispatchEvent(new Event("scroll"));
  }

  public writes(): number {
    return this.count;
  }

  public moveTo(top: number): void {
    this.scrollTop.set?.call(this.view, top);
  }
}

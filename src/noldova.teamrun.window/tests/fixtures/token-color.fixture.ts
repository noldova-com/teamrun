/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Required } from "./required.fixture";

export class TokenColor {
  public static read(token: string, within: Element): string {
    const probe = within.appendChild(document.createElement("span"));
    probe.style.color = `var(${token})`;
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }

  public static paint(color: string): string {
    const canvas = document.createElement("canvas");
    const context = Required.of(canvas.getContext("2d"));
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `rgb(${red}, ${green}, ${blue})`;
  }
}

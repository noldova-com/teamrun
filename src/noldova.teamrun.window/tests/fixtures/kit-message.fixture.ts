/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required } from "./required.fixture";

export class KitMessage {
  public static of(reply: Element | undefined): Element {
    return Required.of(reply?.querySelector("nol-message"));
  }

  public static isContinuation(reply: Element | undefined): boolean {
    return KitMessage.of(reply).classList.contains("nol-message-continuation");
  }

  public static gapAboveBlocksOf(reply: Element | undefined): number {
    const message = KitMessage.of(reply);
    return Required.of(message.querySelector(":scope > .nol-message-main")).getBoundingClientRect().top - message.getBoundingClientRect().top;
  }

  public static partOffsetsOf(message: Element): number[] {
    const main = Required.of(message.querySelector(".nol-message-main"));

    return [".nol-message-header", ".nol-message-content"].flatMap(t => {
      const part = Required.of(main.querySelector(t)).getBoundingClientRect();

      return [part.top - message.getBoundingClientRect().top, part.left - message.getBoundingClientRect().left, part.width, part.height];
    });
  }
}

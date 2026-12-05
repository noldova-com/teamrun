/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class WaitingListEdges {
  public static lastReplyOf(root: Element): HTMLElement | undefined {
    return [...root.querySelectorAll<HTMLElement>("nol-teamrun-history-message")].at(-1);
  }

  public static replyTextOf(root: Element): HTMLElement | null {
    return WaitingListEdges.lastReplyOf(root)?.querySelector<HTMLElement>(".nol-message-content p") ?? null;
  }

  public static replyTextStartOf(root: Element): number {
    return WaitingListEdges.replyTextOf(root)?.getBoundingClientRect().left ?? Number.NaN;
  }

  public static replyColumnEndOf(root: Element): number {
    const column = WaitingListEdges.lastReplyOf(root);
    return Object.isUndefined(column) ? Number.NaN : column.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(column).paddingRight);
  }

  public static startsOf(root: Element, selector: string): number[] {
    return [...root.querySelectorAll(selector)].map(t => t.getBoundingClientRect().left);
  }

  public static endsOf(root: Element, selector: string): number[] {
    return [...root.querySelectorAll(selector)].map(t => t.getBoundingClientRect().right);
  }
}

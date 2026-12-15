/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class FooterFocus {
  private readonly row: HTMLElement;
  private readonly kind: string;

  public readonly messageId: string;

  public constructor(messageId: string, row: HTMLElement, kind: string) {
    this.messageId = messageId;
    this.row = row;
    this.kind = kind;
  }

  public static heldIn(messageId: string, row: HTMLElement): FooterFocus | null {
    const focused = row.ownerDocument.activeElement;
    const kind = Resources.footerButtonSelectors.find(t => FooterFocus.buttonOf(row, t) === focused);
    return Object.isUndefined(kind) ? null : new FooterFocus(messageId, row, kind);
  }

  public restoreIn(holder: HTMLElement): void {
    const focused = this.row.ownerDocument.activeElement;
    if (focused !== this.row.ownerDocument.body && focused !== this.row.closest(Resources.replyArticleSelector))
      return;
    const button = [this.kind, ...Resources.footerButtonSelectors].map(t => FooterFocus.buttonOf(holder, t)).find(t => !Object.isUndefined(t));
    (button ?? holder.closest<HTMLElement>(Resources.replyArticleSelector))?.focus({ preventScroll: true });
  }

  private static buttonOf(row: HTMLElement, kind: string): HTMLElement | undefined {
    return [...row.querySelectorAll<HTMLElement>(`${Resources.messageFooterSelector} ${kind}`)].find(t => t.closest(Resources.messageIdSelector) === row);
  }
}

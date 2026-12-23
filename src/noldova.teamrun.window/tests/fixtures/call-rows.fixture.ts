/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CallRows {
  public static readonly listed: string = "nol-teamrun-activity-block:not(.live-step-card)";
  private static readonly rowSelector: string = ".calls > li > .call-row";
  private static readonly titleSelector: string = ".call-title";
  private static readonly toggleSelector: string = ".calls > li > button.call-row";
  private static readonly endingSelector: string = ".call-ending";
  private readonly root: ParentNode;
  private readonly scope: string;

  public constructor(root: ParentNode, scope: string = String.empty) {
    this.root = root;
    this.scope = scope;
  }

  public rows(): readonly HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>(`${this.scope} ${CallRows.rowSelector}`)];
  }

  public titles(): readonly string[] {
    return this.rows().map(t =>
      [...t.querySelector(CallRows.titleSelector)?.childNodes ?? []].find(n => n.nodeType !== Node.COMMENT_NODE)?.textContent?.trim() ?? String.empty);
  }

  public toggles(): readonly HTMLButtonElement[] {
    return [...this.root.querySelectorAll<HTMLButtonElement>(`${this.scope} ${CallRows.toggleSelector}`)];
  }

  public opened(): readonly (string | null)[] {
    return this.rows().map(t => t.getAttribute("aria-expanded"));
  }

  public endings(): readonly string[] {
    return this.rows().map(t => t.querySelector(CallRows.endingSelector)?.textContent?.replace(" · ", String.empty) ?? String.empty);
  }

  public toggle(index: number): HTMLButtonElement | null {
    const row = this.rows()[index];
    return row instanceof HTMLButtonElement ? row : null;
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class SecondClick {
  private static readonly count: number = 2;
  private static readonly mainButton: number = 0;

  private readonly action: () => void;
  private readonly watching: AbortController = new AbortController();
  private isTaken: boolean = false;

  private constructor(action: () => void) {
    this.action = action;
  }

  public static watch(page: Document, action: () => void): void {
    const second = new SecondClick(action);
    const options: AddEventListenerOptions = { capture: true, signal: second.watching.signal };
    page.addEventListener("mousedown", t => second.press(t), options);
    page.addEventListener("mouseup", t => second.release(t), options);
    page.addEventListener("click", t => second.click(t), options);
  }

  private press(event: MouseEvent): void {
    if (event.detail !== SecondClick.count)
      this.watching.abort();
  }

  private release(event: MouseEvent): void {
    if (event.detail === SecondClick.count && event.button === SecondClick.mainButton)
      this.take();
  }

  private click(event: MouseEvent): void {
    this.watching.abort();
    if (event.detail !== SecondClick.count)
      return;
    event.preventDefault();
    event.stopPropagation();
    this.take();
  }

  private take(): void {
    if (this.isTaken)
      return;
    this.isTaken = true;
    this.action();
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, Directive, ElementRef, inject, input, type InputSignal, signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";
import { ClockService } from "../services/clock.service";

@Directive({
  selector: "[nolTeamrunTextClick]",
  host: {
    "[class.opens]": "line() !== null", "[class.on-words]": "isPointed()", "(mousemove)": "point($event)", "(mouseleave)": "isPointed.set(false)",
    "(mousedown)": "stopWaiting()", "(click)": "click($event)"
  }
})
export class TextClickDirective {
  private readonly clock: ClockService = inject(ClockService);
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private waiting: () => void = () => undefined;

  public readonly line: InputSignal<HTMLElement | null> = input.required<HTMLElement | null>({ alias: "nolTeamrunTextClick" });
  public readonly selectable: InputSignal<boolean> = input<boolean>(false);

  protected readonly isPointed: WritableSignal<boolean> = signal(false);

  public constructor() {
    inject(DestroyRef).onDestroy(() => this.stopWaiting());
  }

  protected stopWaiting(): void {
    this.waiting();
  }

  protected point(event: MouseEvent): void {
    this.isPointed.set(!Object.isNull(this.line()) && this.isOnWords(event));
  }

  protected click(event: MouseEvent): void {
    const line = this.line();
    if (Object.isNull(line) || this.isOnOwnControl(event) || !this.isOnWords(event) || event.detail !== 2 && this.isSelected())
      return;
    if (!this.selectable())
      this.press(line);
    else if (event.detail === 1)
      this.waiting = this.clock.after(Resources.secondClickMilliseconds, () => this.press(line));
  }

  private press(line: HTMLElement): void {
    const [button] = line.querySelectorAll<HTMLElement>(Resources.resizesRowSelector);
    if (!Object.isUndefined(button))
      button.click();
  }

  private isOnWords(event: MouseEvent): boolean {
    return !this.selectable() || [event.target].some(t => t instanceof Element && this.hasWordsAt(t, event));
  }

  private hasWordsAt(element: Element, event: MouseEvent): boolean {
    const words = this.host.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = this.host.ownerDocument.createRange();
    while (words.nextNode()) {
      range.selectNodeContents(words.currentNode);
      if ([...range.getClientRects()].some(t => this.isInside(t, event)))
        return true;
    }
    return false;
  }

  private isInside(line: DOMRect, event: MouseEvent): boolean {
    const gap = line.height / 4;
    return event.clientX >= line.left && event.clientX <= line.right && event.clientY >= line.top - gap && event.clientY <= line.bottom + gap;
  }

  private isOnOwnControl(event: MouseEvent): boolean {
    return event.target instanceof Element && !Object.isNull(event.target.closest(Resources.textControlSelector));
  }

  private isSelected(): boolean {
    const selection = getSelection();
    return !Object.isNull(selection) && !selection.isCollapsed && selection.containsNode(this.host, true);
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type InputSignal, type Signal, type WritableSignal, afterNextRender, inject, input, signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { ButtonComponent, ButtonVariant, MarkdownSelection } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import { QuotePlace } from "../../models/quote-place";
import { CommandTargetsService } from "../../services/command-targets.service";

@Component({
  selector: "nol-teamrun-quote-button",
  imports: [ButtonComponent],
  templateUrl: "./quote-button.component.html",
  styleUrl: "./quote-button.component.css"
})
export class QuoteButtonComponent {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly shownPlace: WritableSignal<QuotePlace | null> = signal(null);
  private isPressed: boolean = false;
  private hasMenu: boolean = false;

  protected readonly resources: typeof Resources = Resources;
  protected readonly variant: ButtonVariant = ButtonVariant.Secondary;
  protected readonly place: Signal<QuotePlace | null> = this.shownPlace.asReadonly();

  public readonly area: InputSignal<HTMLElement> = input.required<HTMLElement>();
  public readonly conversationId: InputSignal<string> = input.required<string>();

  public constructor() {
    const listening = new AbortController();
    const options: AddEventListenerOptions = { capture: true, signal: listening.signal };
    inject(DestroyRef).onDestroy(() => listening.abort());
    afterNextRender(() => {
      document.addEventListener(Resources.selectionChangeEvent, () => {
        this.hasMenu = false;
        this.follow();
      }, options);
      document.addEventListener(Resources.pointerDownEvent, () => {
        this.isPressed = true;
        this.hasMenu = false;
      }, options);
      document.addEventListener(Resources.contextMenuEvent, () => {
        this.hasMenu = true;
        this.follow();
      }, options);
      for (const name of [Resources.pointerUpEvent, Resources.pointerCancelEvent])
        document.addEventListener(name, () => {
          this.isPressed = false;
          this.follow();
        }, options);
      this.area().addEventListener(Resources.scrollEvent, () => this.follow(), options);
      const sizes = new ResizeObserver(() => this.follow());
      sizes.observe(this.area());
      listening.signal.addEventListener(Resources.abortEvent, () => sizes.disconnect());
    });
  }

  protected quote(): void {
    const range = this.selected();
    if (!Object.isNull(range))
      this.quoteText(this.textOf(range));
  }

  private quoteText(text: string): void {
    if (text.length > 0)
      CommandTargetsService.of(this.context).quote(this.conversationId(), text);
  }

  private textOf(range: Range): string {
    const { commonAncestorContainer: node } = range;
    const copied = new DataTransfer();
    const copy = new ClipboardEvent(Resources.copyEvent, { clipboardData: copied, bubbles: true, cancelable: true });
    return node.dispatchEvent(copy) ? MarkdownSelection.textOf(range) : copied.getData(Resources.copiedMarkdownType);
  }

  private follow(): void {
    const range = this.isPressed || this.hasMenu ? null : this.selected();
    this.shownPlace.set(Object.isNull(range) ? null : QuotePlace.of(range, this.area()));
  }

  private selected(): Range | null {
    const selection = document.getSelection();
    if (Object.isNull(selection) || selection.isCollapsed || selection.rangeCount === 0)
      return null;
    const range = selection.getRangeAt(0);
    const isInMessages = this.area().contains(range.commonAncestorContainer)
      && [...this.area().querySelectorAll(Resources.messageTextSelector)].some(t => range.intersectsNode(t));
    return isInMessages && !String.isNullOrWhitespace(selection.toString()) ? range : null;
  }
}

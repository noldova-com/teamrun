/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterRenderEffect, Component, computed, DestroyRef, effect, ElementRef, inject, input, type InputSignal, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { Page } from "@noldova/teamrun.protocol";
import { SpinnerComponent, TooltipDirective } from "@noldova/ui.components.angular";

import type { ICopiedLine } from "../../../interfaces/i-copied-line";
import { CopiedPart } from "../../../models/copied-part";
import { PageStep } from "../../../models/pages/page-step";
import { ChatPages } from "../../../services/pages/chat-pages";
import { ChatPagesResources } from "../../../services/pages/chat-pages-resources";
import { PagesClock } from "../../../services/pages/pages-clock";

@Component({
  selector: "nol-teamrun-page-card",
  imports: [SpinnerComponent, TooltipDirective],
  providers: [ChatPages.provider],
  host: { "[class.empty]": "current() === null" },
  templateUrl: "./page-card.component.html",
  styleUrl: "./page-card.component.css"
})
export class PageCardComponent implements ICopiedLine {
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly store: ChatPages = inject(ChatPages);
  private readonly now: Signal<number> = PagesClock.ticking();

  public readonly chatId: InputSignal<string> = input.required<string>();
  public readonly pageId: InputSignal<string> = input.required<string>();
  public readonly page: InputSignal<Page | null> = input<Page | null>(null);
  public readonly byline: InputSignal<string | null> = input<string | null>(null);

  protected readonly resources: typeof ChatPagesResources = ChatPagesResources;
  protected readonly hiddenParts: WritableSignal<number> = signal(0);
  private readonly layout: WritableSignal<number> = signal(0);
  private readonly observed: WeakSet<Element> = new WeakSet();
  protected readonly current: Signal<Page | null> = computed(() => {
    const page = this.page();
    return Object.isNull(page) ? this.store.find(this.chatId(), this.pageId()) : this.store.latest(page);
  });
  protected readonly isOpen: Signal<boolean> = computed(() => this.store.isOpen(this.pageId()));
  protected readonly editing: Signal<string | null> = computed(() => {
    const editor = this.editor();
    const page = this.current();
    return Object.isNull(editor) || Object.isNull(page) ? null : ChatPagesResources.formatEditing(editor, page.version);
  });
  protected readonly editor: Signal<string | null> = computed(() => this.store.editorOf(this.pageId()));
  protected readonly people: Signal<string | null> = computed(() => {
    const page = this.current();
    if (Object.isNull(page))
      return null;
    const made = page.madeBy.name;
    const edited = page.editedBy.name;
    const parts = [...made === this.byline() ? [] : [ChatPagesResources.formatMadeBy(made)],
      ...page.version > 1 && edited !== this.byline() && edited !== made ? [ChatPagesResources.formatEditedBy(edited)] : []];
    return parts.length === 0 ? null : parts.join(ChatPagesResources.separator);
  });
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => {
    const page = this.current();
    if (Object.isNull(page))
      return [];
    const editor = this.editor();
    const version = ChatPagesResources.formatVersion(page.version);
    const words = Object.isNull(editor) ? [page.title, version, this.people(), this.sinceOf(page)] : [page.title, ChatPagesResources.formatEditor(editor), version];
    return words.filter(t => !Object.isNull(t)).map(t => CopiedPart.words(t));
  });

  public constructor() {
    effect(() => this.store.watch(this.chatId()));
    const resizes = new ResizeObserver(() => this.layout.update(t => t + 1));
    inject(DestroyRef).onDestroy(() => resizes.disconnect());
    afterRenderEffect(() => {
      this.layout();
      for (const part of [this.host.nativeElement, ...this.host.nativeElement.children])
        if (!this.observed.has(part)) {
          this.observed.add(part);
          resizes.observe(part);
        }
      this.current();
      this.people();
      this.editing();
      this.now();
      this.hiddenParts.set(this.measureHiddenParts());
    });
  }

  public static stepOf(payload: JsonValue, text: string, result: string | null): { readonly pageId: string; readonly page: Page | null } | null {
    const step = PageStep.of(payload, text, result);
    const pageId = step?.pageId ?? null;
    return Object.isNull(step) || Object.isNull(pageId) ? null : { pageId, page: step.page };
  }

  public static stepTitleOf(payload: JsonValue, text: string, result: string | null, isRunning: boolean, isFailed: boolean): string | null {
    return PageStep.of(payload, text, result)?.title(isRunning, isFailed) ?? null;
  }

  public static showsPage(payload: JsonValue, text: string, result: string | null): boolean {
    return PageStep.shows(payload, text, result);
  }

  protected labelOf(page: Page): string {
    const meta = ChatPagesResources.formatMeta(page.version, page.madeBy.name, page.editedBy.name, this.sinceOf(page), true);
    return `${page.title}, ${this.editing() ?? meta}`;
  }

  protected sinceOf(page: Page): string {
    return PagesClock.formatSince(page.updatedAt, this.now());
  }

  protected openPage(page: Page): void {
    this.store.open(page);
  }

  private measureHiddenParts(): number {
    const row = this.host.nativeElement;
    const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
    const scale = row.offsetWidth / row.getBoundingClientRect().width;
    const widthOf = (part: string): number => (row.querySelector(part)?.getBoundingClientRect().width ?? 0) * scale;
    const left = row.clientWidth - widthOf(".glyph") - (row.querySelector(".title")?.scrollWidth ?? 0) - widthOf(".version") - gap * 2;
    const age = widthOf(".age");
    return left >= widthOf(".people") + age ? 0 : left >= age ? 1 : 2;
  }
}

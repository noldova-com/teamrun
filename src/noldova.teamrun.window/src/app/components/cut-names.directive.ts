/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, afterRenderEffect, DestroyRef, Directive, ElementRef, inject, input, type InputSignal, untracked } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Directive({ selector: "[nolTeamrunCutNames]" })
export class CutNamesDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);

  public readonly texts: InputSignal<readonly string[]> = input.required<readonly string[]>({ alias: "nolTeamrunCutNames" });
  public readonly beside: InputSignal<string> = input<string>(String.empty);

  public constructor() {
    afterRenderEffect(() => {
      this.texts();
      this.beside();
      untracked(() => this.fit());
    });
    afterNextRender(() => this.watch());
  }

  private watch(): void {
    const row = this.host.closest(Resources.cutNamesRowSelector);
    if (Object.isNull(row))
      return;
    const sizes = new ResizeObserver(() => this.fit());
    sizes.observe(row);
    this.destroyRef.onDestroy(() => sizes.disconnect());
  }

  private fit(): void {
    const heading = this.host.closest(Resources.headingSelector);
    for (const attribute of [Resources.namesLeftOutAttribute, Resources.countLeftOutAttribute])
      heading?.removeAttribute(attribute);
    const workers = [heading].filter(t => !Object.isNull(t)).flatMap(t => [...t.querySelectorAll<HTMLElement>(Resources.workerWordsSelector)]);
    workers.forEach(t => t.style.removeProperty("max-width"));
    for (const text of this.texts()) {
      this.host.textContent = text;
      if (this.host.scrollWidth <= this.host.clientWidth)
        break;
    }
    for (const attribute of [Resources.namesLeftOutAttribute, Resources.countLeftOutAttribute])
      heading?.toggleAttribute(attribute, [...heading.querySelectorAll(Resources.headingWordsSelector)].some(t => t.scrollWidth > t.clientWidth));
    workers.filter(t => t.scrollWidth > t.clientWidth).forEach(t => CutNamesDirective.closeGap(t));
  }

  private static widthOf(element: HTMLElement): number {
    return Number.parseFloat(getComputedStyle(element).width);
  }

  private static closeGap(words: HTMLElement): void {
    const room = CutNamesDirective.widthOf(words);
    const letters = [...words.textContent];
    const probe = document.createElement("span");
    probe.style.position = "absolute";
    words.append(probe);
    const widths = letters.map((_, index) => {
      probe.textContent = `${letters.slice(0, index + 1).join(String.empty)}${Resources.cutNamesMark}`;
      return Math.ceil(CutNamesDirective.widthOf(probe) * 64) / 64;
    });
    probe.remove();
    words.style.maxWidth = `${Math.max(...widths.filter(t => t <= room))}px`;
  }
}

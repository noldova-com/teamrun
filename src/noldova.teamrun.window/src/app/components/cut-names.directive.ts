/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, afterRenderEffect, DestroyRef, Directive, ElementRef, inject, input, type InputSignal, type OnInit, untracked } from "@angular/core";
import "@noldova/context.core";

import type { ICutLine } from "../interfaces/i-cut-line";
import { Resources } from "../../resources";
import { LineFitService } from "../services/line-fit.service";

@Directive({ selector: "[nolTeamrunCutNames]" })
export class CutNamesDirective implements ICutLine, OnInit {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly fits: LineFitService = inject(LineFitService);
  private cutAt: DOMRect = new DOMRect();
  private lineHeight: number = 0;

  public readonly texts: InputSignal<readonly string[]> = input.required<readonly string[]>({ alias: "nolTeamrunCutNames" });
  public readonly beside: InputSignal<string> = input<string>(String.empty);
  public readonly hasTime: InputSignal<boolean> = input<boolean>(false);

  public constructor() {
    afterRenderEffect({
      write: () => {
        this.texts();
        this.beside();
        this.hasTime();
        untracked(() => this.writeWhole());
      },
      read: () => {
        this.texts();
        this.beside();
        this.hasTime();
        untracked(() => this.cut());
      }
    });
    afterNextRender(() => this.watch());
  }

  public ngOnInit(): void {
    this.writeFirst();
  }

  public isCutFor(rowSize: DOMRect): boolean {
    return this.cutAt.width === rowSize.width && this.lineHeight === this.measureLine();
  }

  public writeWhole(): void {
    if (!this.hasTime())
      this.putBelow(false);
    const heading = this.host.closest(Resources.headingSelector);
    for (const attribute of [Resources.timeWrappedAttribute, Resources.namesLeftOutAttribute, Resources.countLeftOutAttribute])
      heading?.removeAttribute(attribute);
    heading?.querySelectorAll<HTMLElement>(Resources.workerWordsSelector).forEach(t => t.style.removeProperty("max-width"));
    this.writeFirst();
  }

  public cut(): void {
    const width = this.cutAt.width;
    this.cutWords();
    if (!this.hasTime())
      return;
    if (width > 0 && this.cutAt.width !== width)
      requestAnimationFrame(() => this.placeStep());
    else if (this.isTimeCut())
      this.placeStep();
  }

  private writeFirst(): void {
    this.texts().slice(0, 1).forEach(t => this.writeText(t));
  }

  private placeStep(): void {
    this.putBelow(false);
    this.writeWhole();
    this.cutWords();
    if (!this.hasTime() || !this.isTimeCut())
      return;
    this.putBelow(true);
    this.writeWhole();
    this.cutWords();
  }

  private putBelow(isBelow: boolean): void {
    this.host.closest(Resources.cutNamesRowSelector)?.toggleAttribute(Resources.workBelowAttribute, isBelow);
  }

  private isTimeCut(): boolean {
    return [this.host.closest(Resources.headingSelector)].filter(t => !Object.isNull(t))
      .some(heading => [...heading.querySelectorAll(Resources.timeWordsSelector)]
        .some(t => CutNamesDirective.isCut(t) || t.getBoundingClientRect().top > heading.getBoundingClientRect().bottom - 1));
  }

  private cutWords(): void {
    this.cutAt = this.host.closest(Resources.cutNamesRowSelector)?.getBoundingClientRect() ?? this.cutAt;
    this.lineHeight = this.measureLine();
    const heading = this.host.closest(Resources.headingSelector);
    for (const text of this.texts().slice(1)) {
      if (!CutNamesDirective.isCut(this.host))
        break;
      this.writeText(text);
    }
    for (const attribute of [Resources.namesLeftOutAttribute, Resources.countLeftOutAttribute])
      heading?.toggleAttribute(attribute, [...heading.querySelectorAll(Resources.headingWordsSelector)].some(t => CutNamesDirective.isCut(t)));
    const workers = [heading].filter(t => !Object.isNull(t)).flatMap(t => [...t.querySelectorAll<HTMLElement>(Resources.workerWordsSelector)]);
    workers.filter(t => CutNamesDirective.isCut(t)).forEach(t => CutNamesDirective.closeGap(t));
    if (!Object.isNull(heading) && !Object.isNull(heading.nextElementSibling))
      heading.toggleAttribute(Resources.timeWrappedAttribute, heading.nextElementSibling.getBoundingClientRect().top >= heading.getBoundingClientRect().bottom - 1);
  }

  private measureLine(): number {
    return (this.host.closest(Resources.cutNamesLineSelector) ?? this.host).getBoundingClientRect().height;
  }

  private writeText(text: string): void {
    if (!this.host.classList.contains(Resources.nameTextClass) || !text.includes(Resources.workSeparator)) {
      this.host.textContent = text;
      return;
    }
    const parts = text.split(Resources.workSeparator);
    const separators = [...this.host.children];
    this.host.replaceChildren(...parts.slice(0, 1));
    for (const [index, part] of parts.slice(1).entries()) {
      const separator = separators[index] ?? document.createElement("span");
      separator.textContent = Resources.workSeparator;
      this.host.append(separator, part);
    }
  }

  private watch(): void {
    const row = this.host.closest(Resources.cutNamesRowSelector);
    if (Object.isNull(row))
      return;
    this.fits.watchLine(this, row);
    this.destroyRef.onDestroy(() => this.fits.leaveLine(this, row));
  }

  private static isCut(element: Element): boolean {
    const words = document.createRange();
    words.selectNodeContents(element);
    return words.getBoundingClientRect().width - element.getBoundingClientRect().width > Resources.cutNamesSlack;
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

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createEnvironmentInjector, DestroyRef, EnvironmentInjector, inject, Injectable } from "@angular/core";
import "@noldova/context.core";
import { MarkdownLightText } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../resources";
import type { ILightRowModel } from "../interfaces/i-light-row-model";
import type { LightRowLook } from "../models/light-row-look";
import { LightRowShell } from "../models/light-row-shell";

@Injectable()
export class LightRowsService {
  private readonly injector: EnvironmentInjector = createEnvironmentInjector([MarkdownLightText], inject(EnvironmentInjector));
  private readonly models: Set<ILightRowModel> = new Set();
  private readonly shells: Map<string, LightRowShell> = new Map();
  private readonly looks: MutationObserver = new MutationObserver(() => this.shells.clear());
  private readonly sizes: ResizeObserver = new ResizeObserver(t => this.takeWidth(t));
  private readonly inputs: AbortController = new AbortController();
  private width: number = 0;
  private isSearched: boolean = false;

  public constructor() {
    this.looks.observe(document.documentElement, { attributes: true });
    inject(DestroyRef).onDestroy(() => {
      this.looks.disconnect();
      this.sizes.disconnect();
      this.inputs.abort();
      this.shells.clear();
      this.injector.destroy();
    });
  }

  public watch(list: Element): void {
    this.sizes.observe(list);
    const { signal } = this.inputs;
    Resources.scrollInputEvents.forEach(t => list.addEventListener(t, () => this.search(), { capture: true, passive: true, signal }));
  }

  public offer(model: ILightRowModel): () => void {
    this.models.add(model);
    return () => this.models.delete(model);
  }

  public draw(look: LightRowLook, labelId: string, placeClasses: readonly string[]): HTMLElement | null {
    this.search();
    const shell = this.shellOf(look);
    if (Object.isNull(shell))
      return null;
    this.hold(look.shape, shell);
    const text = Object.isNull(look.text) ? null : this.injector.get(MarkdownLightText).draw(look.text, look.options);
    return Object.isNull(text) && !Object.isNull(look.text) ? null : shell.draw(look, text, labelId, placeClasses);
  }

  private takeWidth(entries: readonly ResizeObserverEntry[]): void {
    const width = entries.reduce((_, t) => t.contentRect.width, this.width);
    if (width === this.width)
      return;
    this.width = width;
    this.shells.clear();
  }

  private hold(shape: string, shell: LightRowShell): void {
    this.shells.delete(shape);
    this.shells.set(shape, shell);
    [...this.shells.keys()].slice(0, -Resources.lightCopyLimit).forEach(t => this.shells.delete(t));
  }

  private shellOf(look: LightRowLook): LightRowShell | null {
    const shell = this.shells.get(look.shape);
    return shell?.isFor(look) === true ? shell : null;
  }

  private keep(model: ILightRowModel): void {
    const look = model.isLaidOut ? model.look() : null;
    if (Object.isNull(look) || !Object.isNull(this.shellOf(look)))
      return;
    const shell = LightRowShell.of(model.element, look);
    if (!Object.isNull(shell))
      this.hold(look.shape, shell);
  }

  private search(): void {
    if (this.isSearched)
      return;
    this.isSearched = true;
    requestAnimationFrame(() => this.isSearched = false);
    this.models.forEach(t => this.keep(t));
  }
}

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

import type { ILightRowModel } from "../interfaces/i-light-row-model";
import type { LightRowLook } from "../models/light-row-look";
import { LightRowShell } from "../models/light-row-shell";

@Injectable()
export class LightRowsService {
  private readonly injector: EnvironmentInjector = createEnvironmentInjector([MarkdownLightText], inject(EnvironmentInjector));
  private readonly models: Set<ILightRowModel> = new Set();
  private readonly shells: Map<string, LightRowShell> = new Map();
  private readonly missing: Set<string> = new Set();
  private readonly looks: MutationObserver = new MutationObserver(() => this.shells.clear());
  private readonly sizes: ResizeObserver = new ResizeObserver(() => this.shells.clear());

  public constructor() {
    this.looks.observe(document.documentElement, { attributes: true });
    inject(DestroyRef).onDestroy(() => {
      this.looks.disconnect();
      this.sizes.disconnect();
      this.injector.destroy();
    });
  }

  public watch(list: Element): void {
    this.sizes.observe(list);
  }

  public offer(model: ILightRowModel): () => void {
    this.models.add(model);
    return () => this.models.delete(model);
  }

  public draw(look: LightRowLook, labelId: string, placeClasses: readonly string[]): HTMLElement | null {
    const shell = this.shellFor(look);
    if (Object.isNull(shell))
      return null;
    const text = this.injector.get(MarkdownLightText).draw(look.text, look.options);
    return Object.isNull(text) ? null : shell.draw(look, text, labelId, placeClasses);
  }

  private shellFor(look: LightRowLook): LightRowShell | null {
    const known = this.shells.get(look.shape);
    if (known?.isFor(look) === true)
      return known;
    if (this.missing.has(look.shape))
      return null;
    for (const model of this.models) {
      const shown = model.isLaidOut ? model.look() : null;
      const shell = shown?.shape === look.shape && shown.hasAuthorOf(look) ? LightRowShell.of(model.element, shown) : null;
      if (Object.isNull(shell))
        continue;
      this.shells.set(look.shape, shell);
      return shell;
    }
    if (this.missing.size === 0)
      requestAnimationFrame(() => this.missing.clear());
    this.missing.add(look.shape);
    return null;
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterNextRender, Directive, ElementRef, inject, signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";

import { Resources } from "../../resources";

@Directive({ selector: "[nolTeamrunAloneImage]", host: { "[class.markdown-image-alone]": "isAlone()" } })
export class AloneImageDirective {
  private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly isAlone: WritableSignal<boolean> = signal(false);

  public constructor() {
    afterNextRender({ read: () => this.isAlone.set(this.standsAlone()) });
  }

  private standsAlone(): boolean {
    const paragraph = this.host.closest(Resources.markdownParagraphSelector);
    return !Object.isNull(paragraph) && paragraph.querySelectorAll(Resources.markdownImageSelector).length === 1
      && paragraph.textContent === this.host.textContent;
  }
}

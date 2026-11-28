/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, input } from "@angular/core";
import { MessageImageDirective } from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import type { DocsPage } from "../../models/docs-page";
import { DocsLinksDirective } from "../docs-links/docs-links.directive";

@Component({
  selector: "nol-docs-page",
  imports: [DocsLinksDirective, MarkdownViewComponent, MessageImageDirective],
  templateUrl: "./docs-page.component.html"
})
export class DocsPageComponent {
  private static readonly SHOT: RegExp = /\.png$/u;
  private static readonly DARK_SHOT: string = "-dark.png";
  private static readonly MISSING: string = "nol-docs-shot-missing";

  public readonly page = input.required<DocsPage>();

  // Each screenshot has a dark twin beside it, "<name>-dark.png", which the dark theme shows in its place.
  protected darkSource(source: string): string | null {
    return DocsPageComponent.SHOT.test(source) ? source.replace(DocsPageComponent.SHOT, DocsPageComponent.DARK_SHOT) : null;
  }

  // A dark twin not taken yet leaves the dark theme without the screenshot, never with the light one.
  protected hide(event: Event): void {
    if (event.target instanceof HTMLElement)
      event.target.classList.add(DocsPageComponent.MISSING);
  }
}

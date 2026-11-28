/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, computed, inject, input } from "@angular/core";
import { MessageImageDirective } from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";
import { SiteStageService } from "@noldova/ui.components.angular/site";

import { Resources } from "../../../resources";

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
  private static readonly LINK: RegExp = /\]\((https:\/\/[^)\s]+)\)/gu;

  private readonly stage: SiteStageService = inject(SiteStageService);

  public readonly page = input.required<DocsPage>();

  protected readonly text: Signal<string> = computed(() => this.page().text.replace(DocsPageComponent.LINK, (link: string, href: string) =>
    href.startsWith(Resources.siteLink) ? link : `](${this.stage.address(href)})`));

  protected darkSource(source: string): string | null {
    return DocsPageComponent.SHOT.test(source) ? source.replace(DocsPageComponent.SHOT, DocsPageComponent.DARK_SHOT) : null;
  }

  protected hide(image: HTMLImageElement): void {
    image.classList.add(DocsPageComponent.MISSING);
  }
}

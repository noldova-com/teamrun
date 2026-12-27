/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type Signal, computed, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router, RouterOutlet } from "@angular/router";
import { SiteFooterComponent, SiteHeaderComponent, SiteLink, SiteLinkGroup, SiteSocialLink, SiteStageService, SiteWordmarkSize } from "@noldova/ui.components.angular/site";
import { SiteDocsComponent, type SiteDocsGroup } from "@noldova/ui.components.angular/site/docs";
import { filter, map } from "rxjs";

import { releasedVersion } from "@docs-generated/release";

import { Resources } from "../../../resources";
import { DocsCatalog } from "../../models/docs-catalog";

@Component({
  selector: "nol-docs-root",
  imports: [RouterOutlet, SiteDocsComponent, SiteFooterComponent, SiteHeaderComponent],
  templateUrl: "./docs-shell.component.html",
  styleUrl: "./docs-shell.component.css"
})
export class DocsShellComponent {
  private static readonly ADDRESS_END: RegExp = /[?#]/u;

  private readonly router: Router = inject(Router);
  private readonly stage: SiteStageService = inject(SiteStageService);
  private readonly path: Signal<string> = toSignal(this.router.events.pipe(filter(t => t instanceof NavigationEnd), map(() => DocsShellComponent.pathOf(this.router.url))),
    { initialValue: DocsShellComponent.pathOf(this.router.url) });

  protected readonly resources: typeof Resources = Resources;
  protected readonly large: SiteWordmarkSize = SiteWordmarkSize.Large;
  protected readonly groups: readonly SiteDocsGroup[] = DocsCatalog.menuGroups;
  protected readonly version: string = Resources.formatVersion(releasedVersion);
  protected readonly changelogLink: string = DocsCatalog.changelog.link;
  protected readonly social: readonly SiteSocialLink[] = [
    new SiteSocialLink(Resources.repositoryLabel, Resources.repositoryLink, Resources.repositoryIcon),
    new SiteSocialLink(Resources.xLabel, Resources.xLink, Resources.xIcon)
  ];
  protected readonly downloadLink: string = this.stage.address(Resources.downloadLink);
  protected readonly links: Signal<readonly SiteLink[]> = computed(() => [
    new SiteLink(Resources.websiteLabel, Resources.websiteLink),
    new SiteLink(Resources.changelogTitle, this.changelogLink, this.path() === this.changelogLink)
  ].map(t => this.stage.link(t)));
  protected readonly footerGroups: Signal<readonly SiteLinkGroup[]> = computed(() => [
    new SiteLinkGroup(Resources.productGroupLabel, [
      new SiteLink(Resources.downloadLabel, Resources.downloadLink),
      new SiteLink(Resources.documentationLabel, Resources.homeLink, this.path() === Resources.homeLink),
      new SiteLink(Resources.changelogTitle, this.changelogLink, this.path() === this.changelogLink)
    ]),
    new SiteLinkGroup(Resources.connectGroupLabel, [
      new SiteLink(Resources.repositoryLabel, Resources.repositoryLink, false, Resources.repositoryIcon),
      new SiteLink(Resources.xLabel, Resources.xLink, false, Resources.xIcon, true),
      new SiteLink(Resources.privacyLabel, Resources.privacyLink)
    ])
  ].map(t => new SiteLinkGroup(t.title, t.links.map(u => this.stage.link(u)))));

  private static pathOf(url: string): string {
    const end = url.search(DocsShellComponent.ADDRESS_END);
    return end < 0 ? url : url.slice(0, end);
  }
}

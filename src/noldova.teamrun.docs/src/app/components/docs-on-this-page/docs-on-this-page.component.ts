/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DOCUMENT, DestroyRef, ElementRef, type Signal, type WritableSignal, afterNextRender, afterRenderEffect, inject, input, signal, viewChild } from "@angular/core";
import { NavigationEnd, Router, RouterLink } from "@angular/router";

import "@noldova/context.core";

import { Resources } from "../../../resources";
import { DocsOutline } from "../../models/docs-outline";
import type { DocsOutlineEntry } from "../../models/docs-outline-entry";
import { DocsScrollContainDirective } from "../docs-scroll-contain/docs-scroll-contain.directive";

@Component({
  selector: "nol-docs-on-this-page",
  imports: [DocsScrollContainDirective, RouterLink],
  templateUrl: "./docs-on-this-page.component.html",
  styleUrl: "./docs-on-this-page.component.css"
})
export class DocsOnThisPageComponent {
  private static readonly READING_EDGE: number = 1;
  private static readonly END_SLACK: number = 1;
  private static readonly READER_INPUTS: readonly string[] = ["wheel", "keydown", "pointerdown", "touchstart"];
  private static readonly MARKER_TOP: string = "--nol-docs-outline-marker-top";
  private static readonly MARKER_HEIGHT: string = "--nol-docs-outline-marker-height";
  private static readonly CURRENT_LINK: string = ".nol-docs-outline-current";
  private static readonly PIXELS: string = "px";

  private readonly document: Document = inject(DOCUMENT);
  private readonly router: Router = inject(Router);
  private fragmentToReach: string | null = null;
  private heldHeading: HTMLElement | null = null;

  protected readonly resources: typeof Resources = Resources;
  protected readonly entries: WritableSignal<readonly DocsOutlineEntry[]> = signal([]);
  protected readonly current: WritableSignal<DocsOutlineEntry | null> = signal(null);
  protected readonly pageLink: WritableSignal<string> = signal(Resources.homeLink);
  private readonly list: Signal<ElementRef<HTMLUListElement> | undefined> = viewChild("list", { read: ElementRef });
  private readonly marker: Signal<ElementRef<HTMLLIElement> | undefined> = viewChild("marker", { read: ElementRef });

  public readonly content = input.required<HTMLElement>();

  public constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const refresh = (): void => this.refresh();
      const markCurrent = (): void => this.markCurrent();
      const release = (): void => {
        this.heldHeading = null;
      };
      const observer = new MutationObserver(refresh);
      observer.observe(this.content(), { childList: true, subtree: true, characterData: true });
      const sizes = new ResizeObserver(refresh);
      sizes.observe(this.content());
      this.document.fonts.addEventListener("loadingdone", refresh);
      this.document.addEventListener("scroll", markCurrent, { passive: true });
      for (const name of DocsOnThisPageComponent.READER_INPUTS)
        this.document.addEventListener(name, release, { capture: true, passive: true });
      const navigations = this.router.events.subscribe(event => {
        if (event instanceof NavigationEnd)
          this.arrive(event.urlAfterRedirects);
      });
      destroyRef.onDestroy(() => {
        observer.disconnect();
        sizes.disconnect();
        this.document.fonts.removeEventListener("loadingdone", refresh);
        this.document.removeEventListener("scroll", markCurrent);
        for (const name of DocsOnThisPageComponent.READER_INPUTS)
          this.document.removeEventListener(name, release, { capture: true });
        navigations.unsubscribe();
      });
      this.arrive(this.router.url);
    });
    // The bar takes the current link's place and height once that link is drawn, so it slides there from the link it marked before.
    afterRenderEffect(() => {
      this.current();
      this.entries();
      this.placeMarker();
    });
    // A list drawn at a new width wraps its links to new heights, so the bar follows them.
    afterRenderEffect(onCleanup => {
      const list = this.list()?.nativeElement;
      if (Object.isUndefined(list))
        return;
      const sizes = new ResizeObserver(() => this.placeMarker());
      sizes.observe(list);
      onCleanup(() => sizes.disconnect());
    });
  }

  protected follow(entry: DocsOutlineEntry): void {
    this.fragmentToReach = entry.id;
    this.reachFragment();
  }

  private arrive(url: string): void {
    const tree = this.router.parseUrl(url);
    this.fragmentToReach = tree.fragment;
    this.heldHeading = null;
    tree.fragment = null;
    this.pageLink.set(this.router.serializeUrl(tree));
    this.refresh();
  }

  private refresh(): void {
    this.entries.set(DocsOutline.read(this.content()));
    this.heldHeading?.scrollIntoView();
    this.reachFragment();
    this.markCurrent();
  }

  private reachFragment(): void {
    const entry = this.entries().find(t => t.id === this.fragmentToReach);
    if (Object.isUndefined(entry))
      return;
    this.fragmentToReach = null;
    this.heldHeading = entry.heading;
    entry.heading.scrollIntoView();
  }

  private placeMarker(): void {
    const link = this.list()?.nativeElement.querySelector<HTMLElement>(DocsOnThisPageComponent.CURRENT_LINK) ?? null;
    const marker = this.marker()?.nativeElement;
    if (Object.isNull(link) || Object.isUndefined(marker))
      return;
    marker.style.setProperty(DocsOnThisPageComponent.MARKER_TOP, `${link.offsetTop}${DocsOnThisPageComponent.PIXELS}`);
    marker.style.setProperty(DocsOnThisPageComponent.MARKER_HEIGHT, `${link.offsetHeight}${DocsOnThisPageComponent.PIXELS}`);
  }

  private markCurrent(): void {
    const root = this.document.documentElement;
    const isAtEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - DocsOnThisPageComponent.END_SLACK;
    const readingEdge = parseFloat(getComputedStyle(root).scrollPaddingBlockStart) + DocsOnThisPageComponent.READING_EDGE;
    this.current.set(DocsOutline.currentOf(this.entries(), readingEdge, isAtEnd, root.clientHeight));
  }
}

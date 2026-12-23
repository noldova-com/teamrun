/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, DestroyRef, type ElementRef, type InputSignal, type Signal, type WritableSignal, afterRenderEffect, computed, effect, inject, input, signal,
  untracked, viewChild
} from "@angular/core";
import {
  ButtonComponent, ButtonVariant, MenuComponent, MenuGroupComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective, OverlayAlignment,
  OverlaySide, ToolbarButtonComponent, ToolbarDirective, ToolbarItemDirective, TooltipDirective
} from "@noldova/ui.components.angular";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { QualifiedName, type WebViewEvent, WebViewEventKind, WebViewPane } from "@noldova/desktop.protocol";
import { type IWebViewHandle, type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { type CanvasFrame, CanvasView, Page, PageEventName, PageMethodName, PageRequest } from "@noldova/teamrun.protocol";

import { CanvasDocumentResources } from "../../../services/pages/canvas-document-resources";
import { PageDocumentResources } from "../../../services/pages/page-document-resources";
import { PageKeys } from "../../../services/pages/page-keys";

@Component({
  selector: "nol-teamrun-canvas-document",
  imports: [ButtonComponent, MenuComponent, MenuGroupComponent, MenuItemComponent, MenuSeparatorComponent, MenuTriggerDirective, ToolbarButtonComponent,
    ToolbarDirective, ToolbarItemDirective, TooltipDirective],
  templateUrl: "./canvas-document.component.html",
  styleUrl: "./canvas-document.component.css",
  host: {
    "(keydown)": "pressKey($event)"
  }
})
export class CanvasDocumentComponent {
  protected readonly resources: typeof CanvasDocumentResources = CanvasDocumentResources;
  protected readonly primary: ButtonVariant = ButtonVariant.Primary;
  protected readonly quiet: ButtonVariant = ButtonVariant.Text;
  protected readonly below: OverlaySide = OverlaySide.below;
  protected readonly end: OverlayAlignment = OverlayAlignment.End;
  protected readonly platform: string = PageKeys.platformOf(navigator.platform);
  protected readonly isMac: boolean = this.platform === PageDocumentResources.macPlatform;
  protected readonly zoomInShortcut: string = PageDocumentResources.formatShortcut(PageDocumentResources.zoomInChord, this.isMac);
  protected readonly zoomOutShortcut: string = PageDocumentResources.formatShortcut(PageDocumentResources.zoomOutChord, this.isMac);
  protected readonly fitShortcut: string = PageDocumentResources.formatShortcut(CanvasDocumentResources.fitChord, this.isMac);
  protected readonly focusNextShortcut: string = PageDocumentResources.formatShortcut(CanvasDocumentResources.focusNextChord, this.isMac);

  public readonly instance: InputSignal<string> = input.required<string>();
  public readonly title: InputSignal<string> = input<string>(String.empty);

  protected readonly view: WritableSignal<CanvasView | null> = signal(null);
  protected readonly isCrashed: WritableSignal<boolean> = signal(false);
  protected readonly isSilent: WritableSignal<boolean> = signal(false);
  protected readonly isStopped: Signal<boolean> = computed(() => this.isCrashed() || this.isSilent());
  protected readonly isUnopened: WritableSignal<boolean> = signal(false);
  protected readonly isUnfocused: WritableSignal<boolean> = signal(false);
  protected readonly isCovered: Signal<boolean> = computed(() => this.isStopped() || this.isUnopened());
  protected readonly isPlaced: Signal<boolean> = computed(() => !this.isCrashed() && !this.isUnopened());
  protected readonly coverHeading: Signal<string> = computed(() => this.isStopped() ? CanvasDocumentResources.stoppedHeading
    : this.isUnfocused() ? CanvasDocumentResources.focusFailedHeading : CanvasDocumentResources.openFailedHeading);
  protected readonly coverDetail: Signal<string> = computed(() => this.isStopped() ? CanvasDocumentResources.stoppedDetail
    : this.isUnfocused() ? CanvasDocumentResources.focusFailedDetail : CanvasDocumentResources.openFailedDetail);
  protected readonly zoom: WritableSignal<number> = signal(PageDocumentResources.actualZoom);
  protected readonly zoomLabel: Signal<string> = computed(() => CanvasDocumentResources.formatZoom(this.zoom()));
  protected readonly focused: WritableSignal<string | null> = signal(null);
  protected readonly name: Signal<string> = computed(() => this.view()?.page.title ?? this.title());

  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly placeholder: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("placeholder");
  private readonly handle: WritableSignal<IWebViewHandle | null> = signal(null);
  private readonly restarts: WritableSignal<number> = signal(0);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private loading: number = 0;
  private opening: Promise<void> | null = null;
  private shown: string = String.empty;

  public constructor() {
    const releases = [
      this.context.onEvent(PageDocumentResources.formatMethod(PageEventName.PageUpdated), t => this.onUpdated(t)),
      this.context.onEvent(PageDocumentResources.formatMethod(PageEventName.PageStopped), t => this.onSilent(t, true)),
      this.context.onEvent(PageDocumentResources.formatMethod(PageEventName.PageAnswered), t => this.onSilent(t, false))
    ];
    this.destroyRef.onDestroy(() => {
      for (const release of releases)
        release();
      const handle = this.handle();
      if (!Object.isNull(handle) && !handle.isClosed)
        handle.close();
    });
    effect(() => {
      const instance = this.instance();
      untracked(() => void this.openOnceAsync(instance));
    });
    afterRenderEffect(onCleanup => {
      const handle = this.handle();
      const placeholder = this.placeholder();
      this.restarts();
      if (Object.isNull(handle) || handle.isClosed || Object.isUndefined(placeholder) || this.isCovered())
        return;
      handle.mount(placeholder.nativeElement);
      handle.show();
      onCleanup(() => {
        if (!handle.isClosed)
          handle.hide();
      });
    });
    effect(() => {
      const view = this.view();
      if (!Object.isNull(view))
        untracked(() => this.context.updateDocument(CanvasDocumentResources.documentName, this.instance(), { title: view.page.title }));
    });
  }

  protected async reload(): Promise<void> {
    const handle = this.handle();
    if (this.isSilent()) {
      this.placeholder()?.nativeElement.replaceChildren();
      this.restarts.update(t => t + 1);
    }
    this.isCrashed.set(false);
    this.isSilent.set(false);
    this.isUnfocused.set(false);
    if (Object.isNull(handle))
      await this.openOnceAsync(this.instance());
    else
      await this.loadAsync(handle);
  }

  private openOnceAsync(instance: string): Promise<void> {
    this.opening ??= this.openAsync(instance).finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private async openAsync(instance: string): Promise<void> {
    let handle: IWebViewHandle;
    try {
      handle = await this.context.webViews.openAsync(new WebViewPane(QualifiedName.parse(CanvasDocumentResources.documentName), instance),
        CanvasDocumentResources.profileKey);
    }
    catch {
      this.isUnopened.set(true);
      return;
    }
    if (this.destroyRef.destroyed) {
      handle.close();
      return;
    }
    this.shown = String.empty;
    this.destroyRef.onDestroy(handle.subscribe(t => this.onViewEvent(t, handle)));
    this.handle.set(handle);
    this.zoom.set(await handle.getZoomAsync());
    await this.loadAsync(handle);
  }

  private async loadAsync(handle: IWebViewHandle): Promise<void> {
    const wasOpen = !this.isUnopened();
    const load = ++this.loading;
    let view: CanvasView;
    try {
      view = CanvasView.fromJson(await this.context.requestAsync(PageDocumentResources.formatMethod(PageMethodName.CanvasOpen),
        new PageRequest(this.instance(), null).toJson()));
    }
    catch {
      if (load === this.loading)
        this.isUnopened.set(true);
      return;
    }
    if (load !== this.loading || handle.isClosed)
      return;
    this.view.set(view);
    this.isCrashed.set(false);
    this.isSilent.set(false);
    this.isUnopened.set(false);
    this.isUnfocused.set(false);
    const isShown = wasOpen && PageDocumentResources.isSamePage(this.shown, view.address);
    await (isShown ? handle.reloadAsync() : handle.navigateAsync(view.address)).catch(() => this.isUnopened.set(true));
  }

  protected async zoomBy(change: number): Promise<void> {
    const handle = this.handle();
    this.focused.set(null);
    if (!Object.isNull(handle))
      this.zoom.set(await (change > 0 ? handle.zoomInAsync() : handle.zoomOutAsync()));
  }

  protected async zoomTo(factor: number): Promise<void> {
    const handle = this.handle();
    this.focused.set(null);
    if (!Object.isNull(handle))
      this.zoom.set(await handle.setZoomAsync(factor));
  }

  protected async fit(view: CanvasView): Promise<void> {
    const area = this.placeholder();
    if (!Object.isUndefined(area) && !this.isCovered()) {
      const bounds = area.nativeElement.getBoundingClientRect();
      await this.zoomTo(CanvasDocumentResources.zoomOf(Math.min(bounds.width / view.width, bounds.height / view.height)));
    }
  }

  protected async focus(view: CanvasView, frame: CanvasFrame): Promise<void> {
    const area = this.placeholder();
    const handle = this.handle();
    if (!Object.isUndefined(area) && !Object.isNull(handle) && !this.isCovered()) {
      const bounds = area.nativeElement.getBoundingClientRect();
      const margin = 2 * CanvasDocumentResources.focusMargin;
      await this.zoomTo(CanvasDocumentResources.zoomOf(Math.min(bounds.width / (frame.width + margin), bounds.height / (frame.height + margin))));
      this.focused.set(frame.artboardId);
      await handle.navigateAsync(CanvasDocumentResources.formatFocusAddress(view.address, frame.anchor)).catch(() => this.cannotFocus());
    }
  }

  private cannotFocus(): void {
    this.isUnfocused.set(true);
    this.isUnopened.set(true);
  }

  protected pressKey(event: KeyboardEvent): void {
    if (event.isComposing || event.repeat)
      return;
    const name = PageKeys.find(event, this.platform);
    if (!Object.isNull(name)) {
      event.preventDefault();
      this.onKey(name);
    }
  }

  private onKey(name: string): void {
    const view = this.view();
    if (Object.isNull(view))
      return;
    switch (name) {
      case PageDocumentResources.reloadKey:
        void this.reload();
        break;
      case PageDocumentResources.zoomInKey:
        void this.zoomBy(1);
        break;
      case PageDocumentResources.zoomOutKey:
        void this.zoomBy(-1);
        break;
      case PageDocumentResources.actualSizeKey:
        void this.zoomTo(PageDocumentResources.actualZoom);
        break;
      case CanvasDocumentResources.fitKey:
        void this.fit(view);
        break;
      case CanvasDocumentResources.focusNextKey:
        this.focusNextOf(view);
        break;
      default:
        break;
    }
  }

  protected focusNextOf(view: CanvasView): void {
    const at = view.frames.findIndex(t => t.artboardId === this.focused());
    const next = view.frames.slice(at + 1).concat(view.frames).slice(0, 1);
    for (const frame of next)
      void this.focus(view, frame);
  }

  private onViewEvent(event: WebViewEvent, handle: IWebViewHandle): void {
    if (event.kind === WebViewEventKind.State)
      this.keepInPlace(handle, JsonReader.fromValue(event.details).readString("address"));
    else if (event.kind === WebViewEventKind.Crashed)
      this.isCrashed.set(true);
    else if (event.kind === WebViewEventKind.Closed) {
      this.handle.set(null);
      this.isUnopened.set(true);
    }
    else if (event.kind === WebViewEventKind.Key)
      this.onKey(JsonReader.fromValue(event.details).readString("name"));
  }

  private keepInPlace(handle: IWebViewHandle, address: string): void {
    const view = this.view();
    if (address === String.empty)
      return;
    this.shown = address;
    if (!Object.isNull(view) && !PageDocumentResources.isSamePage(address, view.address))
      void handle.navigateAsync(view.address).catch(() => this.isUnopened.set(true));
  }

  private onUpdated(payload: unknown): void {
    if (CanvasDocumentComponent.idOf(payload) === this.instance())
      void this.reload();
  }

  private onSilent(payload: unknown, isSilent: boolean): void {
    if (CanvasDocumentComponent.idOf(payload) === this.instance())
      this.isSilent.set(isSilent);
  }

  private static idOf(payload: unknown): string | null {
    try {
      return Page.fromJson(payload).id;
    }
    catch {
      return null;
    }
  }
}

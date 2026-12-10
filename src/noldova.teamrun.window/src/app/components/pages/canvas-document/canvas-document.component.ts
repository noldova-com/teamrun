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
import { ButtonComponent, ButtonVariant } from "@noldova/ui.components.angular";

import "@noldova/context.core";
import { QualifiedName, type WebViewEvent, WebViewEventKind, WebViewPane } from "@noldova/desktop.protocol";
import { type IWebViewHandle, type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { CanvasView, Page, PageEventName, PageMethodName, PageRequest } from "@noldova/teamrun.protocol";

import { CanvasDocumentResources } from "../../../services/pages/canvas-document-resources";
import { PageDocumentResources } from "../../../services/pages/page-document-resources";

@Component({
  selector: "nol-teamrun-canvas-document",
  imports: [ButtonComponent],
  templateUrl: "./canvas-document.component.html",
  styleUrl: "./canvas-document.component.css"
})
export class CanvasDocumentComponent {
  protected readonly resources: typeof CanvasDocumentResources = CanvasDocumentResources;
  protected readonly primary: ButtonVariant = ButtonVariant.Primary;

  public readonly instance: InputSignal<string> = input.required<string>();
  public readonly title: InputSignal<string> = input<string>(String.empty);

  protected readonly view: WritableSignal<CanvasView | null> = signal(null);
  protected readonly isStopped: WritableSignal<boolean> = signal(false);
  protected readonly isUnopened: WritableSignal<boolean> = signal(false);
  protected readonly isCovered: Signal<boolean> = computed(() => this.isStopped() || this.isUnopened());

  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly placeholder: Signal<ElementRef<HTMLElement> | undefined> = viewChild<ElementRef<HTMLElement>>("placeholder");
  private readonly handle: WritableSignal<IWebViewHandle | null> = signal(null);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private loading: number = 0;
  private opening: Promise<void> | null = null;

  public constructor() {
    const releases = [
      this.context.onEvent(PageDocumentResources.formatMethod(PageEventName.PageUpdated), t => this.onUpdated(t)),
      this.context.onEvent(PageDocumentResources.formatMethod(PageEventName.PageStopped), t => this.onStopped(t))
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
      if (Object.isNull(handle) || handle.isClosed || Object.isUndefined(placeholder))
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
    this.isStopped.set(false);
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
    this.destroyRef.onDestroy(handle.subscribe(t => this.onViewEvent(t)));
    this.handle.set(handle);
    await this.loadAsync(handle);
  }

  private async loadAsync(handle: IWebViewHandle): Promise<void> {
    const previous = this.isUnopened() ? null : this.view();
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
    this.isStopped.set(false);
    this.isUnopened.set(false);
    const isSame = !Object.isNull(previous) && previous.address === view.address;
    await (isSame ? handle.reloadAsync() : handle.navigateAsync(view.address)).catch(() => this.isUnopened.set(true));
  }

  private onViewEvent(event: WebViewEvent): void {
    if (event.kind === WebViewEventKind.Crashed)
      this.isStopped.set(true);
    else if (event.kind === WebViewEventKind.Closed) {
      this.handle.set(null);
      this.isUnopened.set(true);
    }
  }

  private onUpdated(payload: unknown): void {
    if (CanvasDocumentComponent.idOf(payload) === this.instance())
      void this.reload();
  }

  private onStopped(payload: unknown): void {
    if (CanvasDocumentComponent.idOf(payload) === this.instance())
      this.isStopped.set(true);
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

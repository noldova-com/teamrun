/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";
import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";

import { CanvasDocumentComponent } from "../../src/app/components/pages/canvas-document/canvas-document.component";
import { Listed } from "./listed.fixture";
import { PartReads } from "./part-reads.fixture";
import { PagesWindow, type PagesWindowContext } from "./pages-window.fixture";
import type { RecordingWebView } from "./recording-web-view.fixture";
import { Wait } from "./wait.fixture";

export class CanvasTab {
  public readonly fixture: ComponentFixture<CanvasDocumentComponent>;
  private readonly context: PagesWindowContext;

  private constructor(fixture: ComponentFixture<CanvasDocumentComponent>, context: PagesWindowContext) {
    this.fixture = fixture;
    this.context = context;
  }

  public get element(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get view(): RecordingWebView {
    return Listed.at(this.context.pageViews.opened, this.context.pageViews.opened.length - 1);
  }

  public get heading(): string | undefined {
    return PartReads.text(this.element, ".nol-teamrun-canvas-state-heading");
  }

  public get name(): string | undefined {
    return PartReads.text(this.element, ".nol-teamrun-canvas-name");
  }

  public get zoomLabel(): string | undefined {
    return PartReads.text(this.element, "button[data-action=\"zoom\"]");
  }

  public get zoomName(): string | null {
    return this.button("zoom").getAttribute("aria-label");
  }

  public get detail(): string | undefined {
    return PartReads.text(this.element, ".nol-teamrun-canvas-state-detail");
  }

  public get zooms(): readonly string[] {
    return this.view.calls.filter(t => t.startsWith("zoom"));
  }

  public get area(): DOMRect {
    return PartReads.one(this.element, ".nol-teamrun-canvas-view").getBoundingClientRect();
  }

  public static withMod(init: KeyboardEventInit): KeyboardEventInit {
    return navigator.platform.startsWith("Mac") ? { ...init, metaKey: true } : { ...init, ctrlKey: true };
  }

  public get opens(): number {
    return this.context.requests.filter(t => t.method === "teamrun.canvasOpen").length;
  }

  public static create(context: PagesWindowContext): CanvasTab {
    const fixture = TestBed.createComponent(CanvasDocumentComponent);
    fixture.componentRef.setInput("instance", PagesWindow.canvasId);
    PartReads.elementOf(fixture.nativeElement).style.cssText = "position: fixed; left: 0; top: 0; width: 40rem; height: 30rem";
    fixture.autoDetectChanges();
    return new CanvasTab(fixture, context);
  }

  public static async openAsync(context: PagesWindowContext): Promise<CanvasTab> {
    const tab = CanvasTab.create(context);
    await Wait.until(() => expect(context.pageViews.opened.length).toBe(1));
    await Wait.until(() => expect(tab.view.navigations.length).toBe(1));
    return tab;
  }

  public static menuItem(label: string): HTMLButtonElement {
    return PartReads.buttonOf([...document.querySelectorAll("button[nol-menu-item]")].find(t => String(t.textContent).includes(label)));
  }

  public button(action: string): HTMLButtonElement {
    return PartReads.buttonOf(this.element.querySelector(`button[data-action="${action}"]`));
  }

  public press(init: KeyboardEventInit): boolean {
    const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true });
    this.element.dispatchEvent(event);
    return event.defaultPrevented;
  }

  public async chooseAsync(label: string): Promise<void> {
    this.button("zoom").click();
    await Wait.until(() => expect(document.querySelectorAll("button[nol-menu-item]").length).toBeGreaterThan(0));
    CanvasTab.menuItem(label).click();
    await this.fixture.whenStable();
  }

  public async focusedAsync(): Promise<string> {
    await this.fixture.whenStable();
    this.button("zoom").click();
    await Wait.until(() => expect(document.querySelectorAll("button[nol-menu-item]").length).toBeGreaterThan(0));
    const checked = PartReads.texts(document, "nol-menu-group button[nol-menu-item][aria-checked=\"true\"] .nol-menu-item-label").join();
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await Wait.until(() => expect(document.querySelectorAll("button[nol-menu-item]").length).toBe(0));
    return checked;
  }

  public async reloadAsync(): Promise<void> {
    PartReads.buttonOf(this.element.querySelector("button[data-action=\"restart\"]")).click();
    await this.fixture.whenStable();
  }
}

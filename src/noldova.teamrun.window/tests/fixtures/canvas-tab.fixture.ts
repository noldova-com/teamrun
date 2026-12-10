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

  public async reloadAsync(): Promise<void> {
    PartReads.buttonOf(this.element.querySelector("button[data-action=\"restart\"]")).click();
    await this.fixture.whenStable();
  }
}

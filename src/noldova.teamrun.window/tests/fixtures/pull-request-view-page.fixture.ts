/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type Type } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";

import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { Wait } from "./wait.fixture";

export class PullRequestViewPage<T> {
  public readonly fixture: ComponentFixture<T>;

  private constructor(fixture: ComponentFixture<T>) {
    this.fixture = fixture;
  }

  public get element(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async renderAsync<T>(component: Type<T>, context: FakeWindowPartContext,
    shown: Signal<boolean> = signal(true)): Promise<PullRequestViewPage<T>> {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: shown }] });
    const fixture = TestBed.createComponent(component);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    return new PullRequestViewPage(fixture);
  }

  public texts(selector: string): string[] {
    return [...this.element.querySelectorAll(selector)].map(t => t.textContent.trim().replace(/\s+/gu, " "));
  }

  public rows(selector: string): string[] {
    return [...this.element.querySelectorAll(selector)].map(t => [...t.children].map(u => u.textContent.trim()).join(" | "));
  }

  public groups(): string[] {
    return [...this.element.querySelectorAll(".group")].map(t => `${t.getAttribute("data-state") ?? ""} ${t.textContent.trim()}`.trim());
  }

  public openCards(): HTMLElement {
    PartReads.one(this.element, ".icons").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    return PartReads.one(document, ".cards");
  }
}

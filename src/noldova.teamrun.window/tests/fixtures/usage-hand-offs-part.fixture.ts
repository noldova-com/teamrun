/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, InjectionToken, type WritableSignal, inject, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { MethodName, type Teammate } from "@noldova/teamrun.protocol";

import { UsageHandOffsComponent } from "../../src/app/components/usage-hand-offs/usage-hand-offs.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { TeammateFixture } from "./teammate.fixture";
import { Wait } from "./wait.fixture";

@Component({
  selector: "nol-test-usage-hand-offs",
  imports: [UsageHandOffsComponent],
  template: `
    <div style="inline-size: 50rem">
      <nol-teamrun-usage-hand-offs [store]="store" teammateId="t0" [disabled]="disabled()" [unavailableReasonId]="reasonId()" [refusal]="refusal()"
        [(handOffs)]="handOffs" />
    </div>
  `
})
export class UsageHandOffsHost {
  public static readonly storeToken: InjectionToken<ChatStoreService> = new InjectionToken<ChatStoreService>("UsageHandOffsHost.store");
  public readonly store: ChatStoreService = inject(UsageHandOffsHost.storeToken);
  public readonly disabled: WritableSignal<boolean> = signal(false);
  public readonly reasonId: WritableSignal<string | null> = signal(null);
  public readonly refusal: WritableSignal<string | null> = signal(null);
  public readonly handOffs: WritableSignal<readonly string[]> = signal([]);
}

export class UsageHandOffsPart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<UsageHandOffsHost>;

  private constructor(context: FakeWindowPartContext, fixture: ComponentFixture<UsageHandOffsHost>) {
    this.context = context;
    this.fixture = fixture;
  }

  public get host(): UsageHandOffsHost {
    return this.fixture.componentInstance;
  }

  public get root(): HTMLElement {
    return PartReads.one(PartReads.elementOf(this.fixture.nativeElement), "nol-teamrun-usage-hand-offs");
  }

  public get rows(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>("tr.nol-teamrun-usage-hand-off")];
  }

  public get add(): HTMLButtonElement {
    return PartReads.buttonOf(this.one(".nol-teamrun-add-usage-hand-off"));
  }

  public static async createAsync(handOffs: readonly string[] = [], extra: readonly Teammate[] = []): Promise<UsageHandOffsPart> {
    const context = SampleData.createContext().answer(MethodName.TeammateList, () => [TeammateFixture.plain("t0", "Self"), TeammateFixture.plain("t1", "Alice"),
      TeammateFixture.plain("t2", "Bob"), ...extra].map(t => t.toJson()));
    TestBed.configureTestingModule({ providers: [{ provide: UsageHandOffsHost.storeToken, useFactory: () => ChatStoreService.of(context) }] });
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.teammates().length]).toEqual([true, 3 + extra.length]));
    const fixture = TestBed.createComponent(UsageHandOffsHost);
    fixture.componentInstance.handOffs.set(handOffs);
    fixture.autoDetectChanges();
    const part = new UsageHandOffsPart(context, fixture);
    await Wait.until(() => expect(part.root.querySelector("table, .nol-teamrun-usage-hand-offs-off")).not.toBeNull());
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public choice(row: number): HTMLElement {
    return PartReads.elementOf(this.rows[row]?.querySelector("nol-select.nol-teamrun-usage-hand-off-teammate .nol-select-button"));
  }

  public button(row: number, selector: string): HTMLButtonElement {
    return PartReads.buttonOf(this.rows[row]?.querySelector(selector));
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}

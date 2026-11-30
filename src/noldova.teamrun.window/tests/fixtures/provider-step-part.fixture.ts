/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AuthStatus, MethodName, Provider, ProviderKind } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";

import { ProviderStepComponent } from "../../src/app/components/provider-step/provider-step.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { DeferredResponse } from "./deferred-response.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ProviderStepPart {
  public static readonly grok: ProviderKind = new ProviderKind("grok", "Grok", true, true);
  public readonly context: FakeWindowPartContext;
  public readonly signIn: DeferredResponse = new DeferredResponse();
  public readonly reports: string[] = [];
  public readonly fixture: ComponentFixture<ProviderStepComponent>;

  private constructor(context: FakeWindowPartContext, store: ChatStoreService, provider: Provider) {
    this.context = context;
    this.fixture = TestBed.createComponent(ProviderStepComponent);
    this.fixture.componentRef.setInput("store", store);
    this.fixture.componentRef.setInput("provider", provider);
    this.fixture.componentRef.setInput("report", (message: string) => this.reports.push(message));
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public get labels(): string[] {
    return PartReads.texts(this.root, "button");
  }

  public get clipboard(): ClipboardWriterFixture {
    const found = TestBed.inject(ClipboardWriter);
    if (!(found instanceof ClipboardWriterFixture))
      throw new Error("The clipboard isn't the fixture's.");
    return found;
  }

  public static provider(status: AuthStatus, lastError: string | null = null): Provider {
    return new Provider("a1", "grok", "Desk", "D:\\profiles\\grok", status, null, "1.0", SampleData.timestamp, lastError, SampleData.timestamp, true, false,
      "D:\\bin\\grok");
  }

  public static async createAsync(provider: Provider): Promise<ProviderStepPart> {
    const context = SampleData.createContext().answer(MethodName.ProviderList, () => [provider.toJson()])
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), ProviderStepPart.grok.toJson()]);
    let part: ProviderStepPart | null = null;
    context.answer(MethodName.ProviderSignIn, () => part?.signIn.promise ?? null).answer(MethodName.ProviderSignInCancel, () => null);
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect([store.loaded(), store.providers().length]).toEqual([true, 1]));
    part = new ProviderStepPart(context, store, provider);
    await part.fixture.whenStable();
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}

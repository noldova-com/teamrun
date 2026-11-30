/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AuthStatus, MethodName, Provider, ProviderKind, type ProviderKindInstallation, ProviderProfile } from "@noldova/teamrun.protocol";
import { ClipboardWriter } from "@noldova/ui.components.angular";
import { ClipboardWriterFixture } from "@noldova/ui.components.angular/testing";

import { ProviderStepComponent } from "../../src/app/components/provider-step/provider-step.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { DeferredResponse } from "./deferred-response.fixture";
import { FakeTerminalLauncher } from "./fake-terminal-launcher.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class ProviderStepPart {
  public static readonly grok: ProviderKind = new ProviderKind("grok", "Grok", true, true);
  public static readonly inTerminal: ProviderKind = new ProviderKind("claude", "Claude Code", true, false, null,
    new ProviderProfile("CLAUDE_CONFIG_DIR", "claude auth login"));
  public readonly context: FakeWindowPartContext;
  public readonly terminals: FakeTerminalLauncher;
  public readonly store: ChatStoreService;
  public readonly signIn: DeferredResponse = new DeferredResponse();
  public readonly reports: string[] = [];
  public readonly fixture: ComponentFixture<ProviderStepComponent>;
  public terminalsShown: number = 0;

  private constructor(context: FakeWindowPartContext, terminals: FakeTerminalLauncher, store: ChatStoreService, provider: Provider) {
    this.context = context;
    this.terminals = terminals;
    this.store = store;
    this.fixture = TestBed.createComponent(ProviderStepComponent);
    this.fixture.componentRef.setInput("store", store);
    this.fixture.componentRef.setInput("provider", provider);
    this.fixture.componentRef.setInput("report", (message: string) => this.reports.push(message));
    this.fixture.componentInstance.terminalShown.subscribe(() => this.terminalsShown++);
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

  public static provider(status: AuthStatus, lastError: string | null = null, kind: string = "grok", enabled: boolean = true,
    binaryPath: string | null = "D:\\bin\\grok"): Provider {
    return new Provider("a1", kind, "Desk", "D:\\profiles\\grok", status, null, "1.0", SampleData.timestamp, lastError, SampleData.timestamp, enabled, false,
      binaryPath);
  }

  public static async createAsync(provider: Provider, kind: ProviderKind = ProviderStepPart.grok, clipboard: boolean = true,
    installations: readonly ProviderKindInstallation[] = []): Promise<ProviderStepPart> {
    const context = SampleData.createContext().answer(MethodName.ProviderList, () => [provider.toJson()])
      .answer(MethodName.ProviderKindInstallationList, () => installations.map(t => t.toJson()))
      .answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), kind.toJson()])
      .answer(MethodName.ProviderSignInCommand, () => null)
      .answer(MethodName.ProviderCheck, () => provider.toJson());
    let part: ProviderStepPart | null = null;
    context.answer(MethodName.ProviderSignIn, () => part?.signIn.promise ?? null).answer(MethodName.ProviderSignInCancel, () => null);
    const terminals = new FakeTerminalLauncher();
    TestBed.configureTestingModule(clipboard ? {} : { providers: [{ provide: ClipboardWriter, useValue: null }] });
    const store = ChatStoreService.of(context, terminals);
    await Wait.until(() => expect([store.loaded(), store.providers().length, store.kinds().length]).toEqual([true, 1, 2]));
    part = new ProviderStepPart(context, terminals, store, provider);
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

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChangeDetectionStrategy, Component, signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { AuthStatus, ChatIdParams, ChatResponder, EventName, MethodName, Provider, ProviderListModelsParams, ProviderModel, RequestedSettings } from "@noldova/teamrun.protocol";
import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import { ComposerComponent } from "../../../../src/app/components/composer/composer.component";
import { ConversationMembersComponent } from "../../../../src/app/components/conversation-members/conversation-members.component";
import { ComposerSettings } from "../../../../src/app/models/composer-settings";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ComposerChoicesService } from "../../../../src/app/services/composer-choices.service";
import { ComposerDefaultService } from "../../../../src/app/services/composer-default.service";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

@Component({
  selector: "nol-teamrun-composer-release-host",
  template: "@if (isOpen()) { <nol-teamrun-conversation-members conversationId=\"c1\" /><nol-teamrun-composer conversationId=\"c1\" /> }",
  imports: [ComposerComponent, ConversationMembersComponent],
  providers: [ChatStoreService.provider],
  changeDetection: ChangeDetectionStrategy.OnPush
})
class ComposerReleaseHostComponent {
  public readonly isOpen: WritableSignal<boolean> = signal(true);
}

describe("a closed chat's message box whose provider hasn't listed its models yet", () => {
  const personal = new Provider("a3", "codex", "Personal", "D:/personal", AuthStatus.LoggedIn, null, null, null, null, "t");
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let fixture: ComponentFixture<ComposerReleaseHostComponent>;
  let list: DeferredResponse;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const weakly = (selector: string): WeakRef<Element> => new WeakRef(Required.of(element().querySelector(selector)));
  const click = async (found: HTMLElement | null | undefined): Promise<void> => {
    Required.of(found).click();
    await fixture.whenStable();
  };
  const catalog = (model: string): JsonValue => SampleData.catalog([new ProviderModel(model, model, "", ["high"], true, null, true)]);
  const asked = (): (string | null)[] => context.requests.filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ProviderModelCatalog))
    .map(t => ProviderListModelsParams.fromJson(t.parameters).providerId);
  const close = async (): Promise<void> => {
    fixture.componentInstance.isOpen.set(false);
    await fixture.whenStable();
  };
  const choosePersonal = async (): Promise<void> => {
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-composer-loading")?.textContent).toBe(""));
    await click(element().querySelector<HTMLButtonElement>(".nol-teamrun-composer-picker"));
    await click(document.querySelector<HTMLButtonElement>(".nol-teamrun-provider-row"));
    await click([...document.querySelectorAll<HTMLButtonElement>("button[nol-menu-item]")].find(t => t.textContent?.includes("Personal") === true));
    await Wait.until(() => expect(asked()).toContain("a3"));
  };
  const responder = (): ChatResponder | null | undefined => store.conversation("c1")?.responder;
  const open = async (): Promise<void> => {
    TestBed.inject(ComposerChoicesService).remember("c1", new ComposerSettings("codex", "gpt-5", "high", "a1"));
    fixture = TestBed.createComponent(ComposerReleaseHostComponent);
    await fixture.whenStable();
  };

  const writesAfter = async (change: () => void): Promise<readonly unknown[]> => {
    await open();
    await choosePersonal();
    await close();
    const writes = context.count(MethodName.ChatResponderSet);
    change();
    await store.modelCatalogs.load("codex", "a3");
    await fixture.whenStable();
    return [context.count(MethodName.ChatResponderSet) - writes, responder()?.requested];
  };

  beforeEach(async () => {
    list = new DeferredResponse();
    context = SampleData.createContext();
    context.answer(MethodName.ProviderList, () => [SampleData.provider.toJson(), personal.toJson()])
      .answer(MethodName.ProviderModelCatalog, t => ProviderListModelsParams.fromJson(t).providerId === "a3" ? list.promise : catalog("gpt-5"));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
  });

  afterEach(() => {
    ChatStoreService.release(context);
    ComposerDefaultService.release(context);
    localStorage.clear();
  });

  it("leaves memory, with the chat's members", async () => {
    context.answer(MethodName.ProviderModelCatalog, () => list.promise);
    await open();
    expect(asked().length).toBeGreaterThan(0);
    const held = [weakly("nol-teamrun-composer"), weakly("nol-teamrun-conversation-members")];

    await close();

    await Wait.until(async () => {
      await cdp().send("HeapProfiler.collectGarbage");
      expect(held.map(t => Object.isUndefined(t.deref()))).toEqual([true, true]);
    }, { timeout: 10_000 });
    list.resolve(catalog("gpt-5"));
  });

  it("still takes the model its new provider doesn't have out of the chat's choice once the list comes", async () => {
    await open();
    await choosePersonal();
    await close();
    const before = responder()?.requested;

    list.resolve(catalog("gpt-6"));
    await Wait.until(() => expect(responder()?.requested).toEqual(new RequestedSettings("codex", null, null)));

    expect([before, responder()?.providerId]).toEqual([new RequestedSettings("codex", "gpt-5", "high"), "a3"]);
  });

  it("leaves the chat's choice when its new provider lists the model", async () => {
    expect(await writesAfter(() => list.resolve(catalog("gpt-5")))).toEqual([0, new RequestedSettings("codex", "gpt-5", "high")]);
  });

  it("leaves the chat's choice when its new provider's list fails", async () => {
    expect(await writesAfter(() => list.reject(new Error("Personal is offline.")))).toEqual([0, new RequestedSettings("codex", "gpt-5", "high")]);
  });

  it("leaves a choice made meanwhile", async () => {
    const other = new ChatResponder(null, new RequestedSettings("codex", "gpt-5", "low"), "a1");

    expect(await writesAfter(() => {
      void store.setResponder("c1", other, true);
      list.resolve(catalog("gpt-6"));
    })).toEqual([1, other.requested]);
  });

  it("saves nothing for a chat deleted meanwhile", async () => {
    expect(await writesAfter(() => {
      context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
      list.resolve(catalog("gpt-6"));
    })).toEqual([0, undefined]);
  });
});

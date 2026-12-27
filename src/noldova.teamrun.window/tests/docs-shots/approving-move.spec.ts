/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type WritableSignal, signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  DetailKind,
  Message,
  MessageAuthor,
  MessageDetail,
  MessageStatus,
  MethodName,
  ObservedSettings,
  Provenance,
  ProviderKind,
  RequestedSettings
} from "@noldova/teamrun.protocol";
import { AppearanceFixture, CodeHighlightingFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { FakeClock } from "../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../fixtures/markdown-wait.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationComponent } from "../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../src/app/services/chat-details";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { PagesClock } from "../../src/app/services/pages/pages-clock";
import { Resources } from "../../src/resources";

describe("the approving page's docs shot", () => {
  const asked = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "Start the dev server so I can check the new page.")], null, SampleData.timestamp, null, SampleData.timestamp);
  const running = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Running,
    [new MessageDetail(0, DetailKind.Command, "> npm run dev", { tool: "Bash", toolUseId: "tool-1", movable: true, title: "Run npm run dev" },
      SampleData.timestamp)],
    new Provenance("a1", new RequestedSettings("claude", null, null), new ObservedSettings("claude", null, null, null), "s1", false),
    SampleData.timestamp, SampleData.timestamp, null, [], "builder", "Builder");
  const clock = new FakeClock(Date.parse(SampleData.timestamp) + 12_000);
  const claude = new ProviderKind("claude", "Claude Code", true, false, null, null, false, null, false, null, false, null, SampleData.abilities());
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;
  let shown: WritableSignal<boolean>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    DocsShot.showColumn();
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [claude.toJson()])
      .answer(MethodName.ApprovalList, () => [])
      .answer(MethodName.TeammateList, () => [TeammateFixture.plain("builder", "Builder").toJson()])
      .answer(MethodName.MessagePage, () => SampleData.page([asked, running], false, false).toJson());
    context.changeSetting(Resources.showLastTextOnlySetting, true);
    ChatDetails.register(context);
    shown = signal(false);
    TestBed.configureTestingModule({
      imports: [ConversationComponent],
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: WindowPartTokens.shown, useValue: shown.asReadonly() },
        CodeHighlightingFixture.sharedShiki, { provide: ClockService, useValue: clock }, { provide: PagesClock, useValue: clock }]
    });
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "Trail notes");
    element().style.width = "426px";
    element().style.height = "640px";
    element().style.zoom = "2";
    fixture.detectChanges();
  });

  afterEach(() => {
    DocsShot.hideColumn();
    ChatDetails.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a running npm run dev step with Move to background under it, in a conversation, in light and dark", async () => {
    const reply = (): HTMLElement | undefined => [...element().querySelectorAll<HTMLElement>("nol-teamrun-history-message")].at(-1);
    const shownIn = (selector: string): Element | null => {
      fixture.detectChanges();
      return reply()?.querySelector(selector) ?? null;
    };
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await Wait.until(() => expect(store.kinds().map(t => t.id)).toEqual(["claude"]));
    shown.set(true);
    await Wait.until(() => expect(store.selectedConversationId()).toBe("c1"));
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message").length).toBe(2), MarkdownWait.coldImport);
    await Wait.until(() => expect(shownIn(".activity-toggle")).not.toBeNull(), MarkdownWait.coldImport);
    reply()?.querySelector<HTMLButtonElement>(".activity-toggle")?.click();
    await Wait.until(() => expect(shownIn(".step-move, .step-move-live")?.textContent?.trim()).toBe("Move to background"), MarkdownWait.coldImport);
    expect(reply()?.textContent ?? "").toContain("npm run dev");
    const framed = reply();
    expect(framed).toBeDefined();
    if (!Object.isUndefined(framed))
      await DocsShot.takeAsync("approving-move", DocsShot.rowOf(framed), true);
  });
});

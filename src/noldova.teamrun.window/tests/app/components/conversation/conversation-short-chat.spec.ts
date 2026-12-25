/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatListParams, MethodName, NotPutBackList, NotPutBackNotice } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, CodeHighlightingFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ConversationComponent } from "../../../../src/app/components/conversation/conversation.component";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../../fixtures/sample-flags.fixture";
import { ShortChat } from "../../../fixtures/short-chat.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ConversationComponent's height", () => {
  const smallestWindow = 300;
  const flags = [...Array.from({ length: 6 }, (_, t) => SampleFlags.at(`2026-09-10T08:${t + 10}:00.000Z`, `f${t + 1}`)),
    ...Array.from({ length: 20 }, (_, t) => SampleFlags.at(`2026-09-10T09:${t + 10}:00.000Z`, `o${t + 1}`, "alice", "c2"))];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const part = (selector: string): HTMLElement => Required.of(element().querySelector<HTMLElement>(`nol-teamrun-person-flags ${selector}`));
  const scrolls = (selector: string): boolean => part(selector).scrollHeight > part(selector).clientHeight;
  const show = async (height: number): Promise<void> => {
    fixture = TestBed.createComponent(ConversationComponent);
    fixture.componentRef.setInput("instance", "c1");
    fixture.componentRef.setInput("title", "First");
    Object.assign(element().style, { width: "560px", height: `${height}px` });
    fixture.autoDetectChanges();
    await Wait.until(() => expect(element().querySelector("nol-teamrun-person-flags .elsewhere .line")).not.toBeNull());
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-history-message")).toHaveLength(1));
    await fixture.whenStable();
  };
  const press = async (selector: string): Promise<void> => {
    part(selector).click();
    await fixture.whenStable();
  };

  beforeEach(() => {
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    new TeammateFixture(context);
    context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1"
      ? [SampleData.conversation, new Chat("c2", "p1", "Icon set", SampleData.timestamp, SampleData.timestamp)].map(u => u.toJson()) : [])
      .answer(MethodName.MessagePage, () => SampleData.page([SampleData.userMessage], false, false).toJson());
    SampleFlags.listIn(context, ...flags);
    ChatDetails.register(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, CodeHighlightingFixture.sharedShiki] });
  });

  afterEach(() => {
    ChatDetails.release(context);
    ChatStoreService.release(context);
    localStorage.removeItem(Resources.composerChoicesStorageKey);
    AppearanceFixture.reset();
  });

  it.each([350, smallestWindow])("keeps the message box and Send in a chat %d px high while both lists of flags are open, and scrolls the lists earlier", async height => {
    await show(height);
    await press(".more");
    await press(".elsewhere-more");

    ShortChat.expectSendInside(element());
    expect([scrolls(".others") || scrolls(".flags"), scrolls(".elsewhere")]).toEqual([true, true]);
  });

  it("keeps them there with a large number set and nothing opened", async () => {
    context.changeSetting(Resources.otherChatFlagsSetting, 20);
    await show(smallestWindow);

    ShortChat.expectSendInside(element());
    expect([element().querySelector(".elsewhere-more"), scrolls(".elsewhere")]).toEqual([null, true]);
  });

  it("keeps them there with the lines of many folders a restore couldn't put files back in, and scrolls those", async () => {
    const notices = Array.from({ length: 12 }, (_, t) => `Files not put back ${t + 2}`)
      .map(t => new NotPutBackNotice("p1", `/work/trail-site/${t}`, t, ["menu.html"]));
    context.answer(MethodName.NotPutBackList, () => new NotPutBackList(notices).toJson());
    await show(smallestWindow);
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-not-put-back .row")).toHaveLength(notices.length));
    await fixture.whenStable();
    const lines = Required.of(element().querySelector("nol-teamrun-not-put-back .flags"));

    ShortChat.expectSendInside(element());
    expect([lines.scrollHeight > lines.clientHeight, lines.clientHeight > 0]).toEqual([true, true]);
  });

  it("gives an open list its eight and a half lines where the chat has room", async () => {
    await show(600);
    await press(".elsewhere-more");

    ShortChat.expectSendInside(element());
    AppearanceFixture.expectPixels(part(".elsewhere").getBoundingClientRect().height, 8.5 * part(".elsewhere .row").getBoundingClientRect().height);
    expect(scrolls(".flags")).toBe(false);
  });
});

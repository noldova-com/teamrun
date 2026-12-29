/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatArchive, ChatListPart, MethodName, Project } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, PointerFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { ArchivedChatsViewComponent } from "../../src/app/components/archived-chats-view/archived-chats-view.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { Listed } from "../fixtures/listed.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the chats page's docs shot of the archived chats", () => {
  const now = new Date(2026, 11, 28, 15, 0).getTime();
  const project = new Project("p1", "trail-notes", "/home/ada/trail-notes", SampleData.timestamp);
  const archivedOf = (id: string, title: string, projectId: string | null, hours: number, hasNews: boolean = false): Chat => {
    const at = new Date(now - hours * 3_600_000).toISOString();
    return new Chat(id, projectId, title, SampleData.timestamp, SampleData.timestamp).withArchive(new ChatArchive(at, at, hasNews));
  };
  const chats = [archivedOf("a1", "Huts map", "p1", 0), archivedOf("a2", "Trail notes", "p1", 3, true), archivedOf("a3", "Packing list", null, 26),
    archivedOf("a4", "GPX export", "p1", 72), archivedOf("a5", "First sketches", "p1", 380)];
  const width = window.innerWidth;
  const height = window.innerHeight;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ArchivedChatsViewComponent>;
  let frame: HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    await page.viewport(1500, 700);
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext()
      .answer(MethodName.ProjectList, () => [SampleData.listed(project)])
      .answer(MethodName.ChatListArchived, () => new ChatListPart(chats, null).toJson());
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(ArchivedChatsViewComponent);
    frame = document.createElement("div");
    frame.style.boxSizing = "border-box";
    frame.style.width = "720px";
    frame.style.height = "300px";
    frame.style.zoom = "2";
    document.body.append(frame);
    frame.append(PartReads.elementOf(fixture.nativeElement));
    fixture.autoDetectChanges();
  });

  afterEach(async () => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    frame.remove();
    vi.useRealTimers();
    await page.viewport(width, height);
  });

  it("shows five archived chats, one with an ended reply and one with its buttons under the pointer, in light and dark", async () => {
    await Wait.until(() => expect(frame.querySelectorAll(".chat").length).toBe(chats.length));
    const row = Listed.at([...frame.querySelectorAll<HTMLElement>(".chat")], 2);
    await PointerFixture.hoverAsync(row);
    await DocsShot.takeAsync("chats-archived", frame);

    expect([...frame.querySelectorAll(".chat")].map(t => t.querySelectorAll(".cell")[2]?.textContent?.trim()))
      .toEqual(["Just now", "3 hours ago", "Yesterday", "3 days ago", "Dec 12, 2026"]);
  });
});

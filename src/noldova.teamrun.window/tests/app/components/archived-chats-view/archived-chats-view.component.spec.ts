/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatArchive, ChatIdParams, ChatListPart, ChatListParams, MethodName } from "@noldova/teamrun.protocol";
import { AppearanceFixture, PointerFixture } from "@noldova/ui.components.angular/testing";

import { ArchivedChatsViewComponent } from "../../../../src/app/components/archived-chats-view/archived-chats-view.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Listed } from "../../../fixtures/listed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ArchivedChatsViewComponent", () => {
  const archivedOf = (id: string, projectId: string | null, title: string, at: string, hasNews: boolean = false): Chat =>
    new Chat(id, projectId, title, SampleData.timestamp, SampleData.timestamp).withArchive(new ChatArchive(at, at, hasNews));
  const huts = archivedOf("a1", "p1", "Huts map", "2026-11-03T08:00:00.000Z");
  const photos = archivedOf("a2", null, "Photo import", "2026-11-04T08:00:00.000Z", true);
  const long = archivedOf("a3", "p1", "A title that is much longer than its column, so that it ends before the time and the buttons ".repeat(3), "2026-11-02T08:00:00.000Z");
  let archived: Chat[];
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ArchivedChatsViewComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const rows = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".chat")];
  const row = (index: number): HTMLElement => Listed.at(rows(), index);
  const cells = (index: number): string[] => [...row(index).querySelectorAll(".cell")].map(t => t.textContent?.trim() ?? "");
  const titles = (): string[] => rows().map((_, t) => Listed.at(cells(t), 0));
  const button = (index: number, name: string): HTMLButtonElement => PartReads.buttonOf(Required.of(row(index).querySelector<HTMLElement>(`.${name}`)));
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const create = async (height: number = 600, clock: ClockService = new ClockService()): Promise<void> => {
    context = SampleData.createContext()
      .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1" ? [SampleData.conversation.toJson()] : [])
      .answer(MethodName.ChatListArchived, () => new ChatListPart(archived, null).toJson())
      .answer(MethodName.ChatUnarchive, t => Required.of(archived.find(u => u.id === ChatIdParams.fromJson(t).chatId)).withArchive(null).toJson())
      .answer(MethodName.ChatFolderCount, () => 0)
      .answer(MethodName.ChatDelete, () => null);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(ArchivedChatsViewComponent);
    element().style.height = `${height}px`;
    element().style.width = "800px";
    fixture.autoDetectChanges();
    await Wait.until(() => expect(rows().length).toBe(Math.min(archived.length, Resources.archivedChatsShown)));
    await settle();
  };

  beforeEach(() => {
    archived = [huts, photos, long];
  });

  afterEach(() => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("lists the archived chats of every project, the one archived last first, with their project, and marks unread ones by their text alone", async () => {
    await create();

    expect(titles()).toEqual([photos, huts, long].map(t => t.title.trim()));
    expect(rows().map((_, t) => Listed.at(cells(t), 1))).toEqual([Resources.noProjectLabel, "repo", "repo"]);
    expect(cells(0)[2]).not.toBe("");
    expect(rows().map(t => t.classList.contains("unread"))).toEqual([true, false, false]);
    expect(row(0).querySelector(".title")?.getAttribute("aria-label")).toBe("Photo import, new reply");
    expect(Number.parseInt(getComputedStyle(row(0)).fontWeight, 10)).toBeGreaterThan(Number.parseInt(getComputedStyle(row(1)).fontWeight, 10));
    expect(element().querySelector(".search")).toBeNull();
  });

  it("keeps a row's text, project and time in place while the pointer is on it, ends a long title before the buttons, and shows them only then or with the keyboard on the row", async () => {
    AppearanceFixture.apply();
    await create();
    const boxes = (): number[][] => rows().flatMap(t => [...t.querySelectorAll(".cell, .title")]).map(t => t.getBoundingClientRect()).map(t => [t.left, t.top, t.width, t.height]);
    const shown = (): string[] => rows().map(t => getComputedStyle(Required.of(t.querySelector(".actions"))).opacity);
    const before = [boxes(), rows().map(t => t.getBoundingClientRect().height)];
    const hidden = shown();

    await PointerFixture.hoverAsync(row(2));
    const hovered = [boxes(), rows().map(t => t.getBoundingClientRect().height)];
    const onPointer = shown();
    button(1, "unarchive").focus();
    await settle();

    expect(hidden).toEqual(["0", "0", "0"]);
    expect(hovered).toEqual(before);
    expect(onPointer).toEqual(["0", "0", "1"]);
    expect(shown()[1]).toBe("1");
    const cut = Required.of(row(2).querySelector<HTMLElement>(".title"));
    expect(cut.scrollWidth).toBeGreaterThan(cut.clientWidth);
    expect(cut.getBoundingClientRect().right).toBeLessThanOrEqual(Required.of(row(2).querySelector(".actions")).getBoundingClientRect().left);
  });

  it("shows the buttons of only the row under the pointer once a delete in another row is canceled with the mouse, and of the row the keyboard goes into", async () => {
    AppearanceFixture.apply();
    await create();
    const shown = (): string[] => rows().map(t => getComputedStyle(Required.of(t.querySelector(".actions"))).opacity);

    await userEvent.click(button(0, "delete"));
    await userEvent.click(await Wait.until(() => Required.of(document.querySelector("nol-teamrun-confirm-dialog .nol-teamrun-cancel"))));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog")).toBeNull());
    const isFocused = row(0).contains(document.activeElement);
    await userEvent.hover(row(2));
    await Wait.until(() => expect(shown()).toEqual(["0", "0", "1"]));
    await userEvent.tab();

    expect([isFocused, row(1).contains(document.activeElement)]).toEqual([true, true]);
    expect(shown()).toEqual(["0", "1", "1"]);
  });

  it("opens the chat anywhere on its row", async () => {
    await create();
    const box = row(1).getBoundingClientRect();

    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    PartReads.elementOf(hit).click();

    expect(context.openedDocuments.map(t => [t.name, t.instance])).toEqual([[Resources.conversationDocumentName, "a1"]]);
  });

  it("takes a chat back at once and keeps the focus on the row that follows", async () => {
    await create();

    button(0, "unarchive").click();
    await Wait.until(() => expect(titles()).toEqual([huts, long].map(t => t.title.trim())));

    await Wait.until(() => expect(document.activeElement).toBe(row(0).querySelector(".title")));
    expect(context.parametersOf(MethodName.ChatUnarchive)).toEqual({ chatId: "a2" });
    expect(ChatStoreService.of(context).conversationsOf(null).map(t => t.id)).toEqual(["a2"]);
  });

  it("keeps the row and the focus when the chat can't be taken back", async () => {
    await create();
    context.fail(MethodName.ChatUnarchive, "The disk is full.");

    button(0, "unarchive").focus();
    button(0, "unarchive").click();
    await Wait.until(() => expect(context.noticeText()).toBe("The disk is full."));
    await settle();

    expect(titles()).toEqual([photos, huts, long].map(t => t.title.trim()));
    expect(document.activeElement).toBe(button(0, "unarchive"));
  });

  it("tells how long ago a chat was archived anew as time passes", async () => {
    const clock = new FakeClock(Date.parse("2026-11-04T08:05:00.000Z"));
    await create(600, clock);

    const before = cells(0)[2];
    clock.advance(10 * Resources.minuteMilliseconds);
    await settle();

    expect([before, cells(0)[2]]).toEqual([5, 15].map(t => Resources.formatSentenceStart(Resources.formatSince(t * Resources.minuteMilliseconds))));
  });

  it("deletes a chat only after the person confirms, and says when none is left", async () => {
    archived = [huts];
    await create();

    button(0, "delete").click();
    const asked = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);
    const kept = context.count(MethodName.ChatDelete);
    button(0, "delete").click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(rows()).toEqual([]));

    expect(asked.text).toContain(Resources.formatDeleteText("Huts map"));
    expect([kept, context.count(MethodName.ChatDelete)]).toEqual([0, 1]);
    expect(element().querySelector(".none")?.textContent).toBe(Resources.noArchivedChats);
  });

  it("offers to move a chat's files to a folder instead of deleting them, and asks nothing when they can't be counted", async () => {
    archived = [photos];
    await create();
    context.answer(MethodName.ChatFolderCount, () => 3);

    button(0, "delete").click();
    await ConfirmDialogPart.openedAsync();
    ConfirmDialogPart.answerOther();
    await Wait.until(() => expect(context.folderChoices).toBe(1));
    context.fail(MethodName.ChatFolderCount, "The folder can't be read.");
    button(0, "delete").click();
    await Wait.until(() => expect(context.noticeText()).toBe("The folder can't be read."));

    expect([ConfirmDialogPart.isOpen, context.count(MethodName.ChatDelete)]).toEqual([false, 0]);
  });

  it("shows the search field once the list is longer than the view, keeps it while it holds words, and finds by title and project", async () => {
    archived = Array.from({ length: 40 }, (_, t) => archivedOf(`n${t}`, t === 7 ? null : "p1", `Chat ${t}`, `2026-10-01T08:00:${String(t).padStart(2, "0")}.000Z`));
    await create(300);
    const search = await Wait.until(() => Required.of(element().querySelector<HTMLInputElement>(".search")));

    await userEvent.fill(search, " chat 12 ");
    await Wait.until(() => expect(titles()).toEqual(["Chat 12"]));
    const isKept = element().querySelector(".search") === search;
    fixture.debugElement.query(By.css(".search")).triggerEventHandler("input", { target: document.createElement("div") });
    await settle();
    const kept = titles();
    await userEvent.fill(search, Resources.noProjectLabel);
    await Wait.until(() => expect(titles()).toEqual(["Chat 7"]));
    await userEvent.fill(search, "nothing like it");
    await Wait.until(() => expect(titles()).toEqual([]));

    expect([isKept, kept]).toEqual([true, ["Chat 12"]]);
    expect(element().querySelector(".none")?.textContent).toBe(Resources.noArchivedChatsFound);
  });

  it("shows the first of very many chats, and more once asked", async () => {
    archived = Array.from({ length: Resources.archivedChatsShown + 3 }, (_, t) => archivedOf(`n${t}`, "p1", `Chat ${t}`, `2026-10-01T08:00:00.${String(t).padStart(3, "0")}Z`));
    await create();
    const more = PartReads.buttonOf(Required.of(element().querySelector<HTMLElement>(".more")));

    const label = more.textContent;
    const [box, last] = [more.getBoundingClientRect(), Listed.at(rows(), rows().length - 1).getBoundingClientRect()];
    const gap = Listed.at(rows(), 1).getBoundingClientRect().top - Listed.at(rows(), 0).getBoundingClientRect().bottom;
    const isInTable = Object.isNull(more.closest("[role='table']")) === false;
    more.click();
    await Wait.until(() => expect(rows().length).toBe(archived.length));

    expect(label).toBe(Resources.formatShowMore(3));
    expect(isInTable).toBe(false);
    expect([box.left, box.width]).toEqual([last.left, last.width]);
    expect(box.top - last.bottom).toBeCloseTo(gap, 1);
    expect(element().querySelector(".more")).toBeNull();
  });

  it("keeps every control visible under forced colours, and names each and reaches it by keyboard", async () => {
    await create();

    await AccessibilityFixture.expectVisibleForcedAsync(element());

    expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
    expect(AccessibilityFixture.expectNamed(element())).toBeGreaterThan(0);
  });

  it("neither cuts, crosses nor loses a control at 200% zoom", async () => {
    archived = [huts, photos];
    await create();

    await AccessibilityFixture.expectFitsZoomedAsync(element(), settle);
  });
});

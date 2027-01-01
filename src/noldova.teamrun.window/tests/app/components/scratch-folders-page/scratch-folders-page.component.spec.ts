/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { onTestFinished } from "vitest";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatListParams, EventName, MessageStatus, MethodName, OrganizationChat, ScratchRules, UnusedCheckpoints } from "@noldova/teamrun.protocol";

import { ListNotArrayException } from "../../../../src/app/exceptions/list-not-array.exception";
import { ScratchFoldersPageComponent } from "../../../../src/app/components/scratch-folders-page/scratch-folders-page.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { OrganizationCatalog } from "../../../../src/app/services/organization-catalog";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FirstLine } from "../../../fixtures/first-line.fixture";
import { HeldCall } from "../../../fixtures/held-call.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { RowInView } from "../../../fixtures/row-in-view.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { ScratchChat } from "../../../fixtures/scratch-chat.fixture";
import { ScratchDialogPart } from "../../../fixtures/scratch-dialog-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ScratchFoldersPageComponent", () => {
  const used = "2026-03-05T10:00:00";
  let context: FakeWindowPartContext;
  let chat: ScratchChat;
  let fixture: ComponentFixture<ScratchFoldersPageComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const read = (selector: string): string | undefined => PartReads.text(element(), selector);
  const rows = (): string[] => [...element().querySelectorAll(".nol-teamrun-scratch-chat")].map(t =>
    ["title", "place", "size", "used"].map(u => PartReads.text(t, `.nol-teamrun-scratch-chat-${u}`) ?? "-").join(" | "));
  const createAsync = async (chats: readonly Chat[], configure: () => void): Promise<void> => {
    chat = new ScratchChat();
    context = SampleData.createContext().answer(MethodName.ChatList,
      t => chats.filter(u => u.projectId === ChatListParams.fromJson(t).projectId).map(u => u.toJson()));
    chat.answerOn(context);
    configure();
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(ScratchFoldersPageComponent);
    fixture.autoDetectChanges();
  };

  afterEach(() => {
    fixture.destroy();
    OrganizationCatalog.release(context);
    ChatStoreService.release(context);
  });

  it("lists each chat's folder, biggest first, with its project, size and last use, and all of them together", async () => {
    const today = new Date().toISOString();
    await createAsync([new Chat("c1", SampleData.project.id, "Trail notes", used, used), new Chat("c2", null, "Booking form", used, used),
      new Chat("c3", SampleData.project.id, "Newsletter", used, today)], () => {
      chat.uses = new Map([["c2", today]]);
      chat.chats = new Map([["c1", 3 * ScratchChat.megabyte], ["c2", 2048 * ScratchChat.megabyte], ["c3", 0], ["gone", 7]]);
      context.answer(MethodName.MessageListOpen, () => [SampleData.withStatus(SampleData.reply, MessageStatus.Running).toJson()]);
    });
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("2 GB in 2 chats"));

    expect(rows()).toEqual(["Booking form | - | 2 GB | Today", `Trail notes | ${SampleData.project.name} | 3 MB | Reply running`]);
    expect(chat.counted).toEqual(["c1", "c2", "c3", "gone"]);
    const row = PartReads.elementOf(element().querySelectorAll(".nol-teamrun-scratch-chat")[1]);
    FirstLine.expectShared(row, ".nol-teamrun-scratch-chat-size", [".nol-teamrun-scratch-chat-used"]);
    FirstLine.expectButtonOn(row, ".nol-teamrun-scratch-chat-title", ".nol-button-label");
  });

  it("keeps every chat's words and Show contents in view as the page narrows to Settings' least width and widens again, also with long words", async () => {
    const title = "Trailnoteswithoutasinglespaceanywhere";
    PointedRow.applyLook();
    onTestFinished(() => TimeFormatService.release(context));
    await createAsync([new Chat("c1", SampleData.project.id, "Trail notes", used, used), new Chat("c2", null, title, used, used)], () => {
      TimeFormatService.register(context);
      context.changeSetting(Resources.dateTimeFormatSetting, "'Pacific time (LosAngelesCaliforniaUnitedStates): 'MMMM d, yyyy HH:mm");
      chat.chats = new Map([["c1", 3 * ScratchChat.megabyte], ["c2", 2048 * ScratchChat.megabyte]]);
      context.answer(MethodName.MessageListOpen, () => [SampleData.withStatus(SampleData.reply, MessageStatus.Running).toJson()]);
    });
    await Wait.until(() => expect(rows()).toEqual([`${title} | - | 2 GB | Pacific time (LosAngelesCaliforniaUnitedStates): March 5`,
      `Trail notes | ${SampleData.project.name} | 3 MB | Reply running`]));

    await RowInView.expectResizedAsync(element(), () => [...element().querySelectorAll(".nol-teamrun-scratch-chat")],
      ".nol-teamrun-scratch-chat-title", ".nol-teamrun-scratch-chat-facts", [1, 1]);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    PointedRow.applyLook();
    await createAsync([new Chat("c1", SampleData.project.id, "Trail notes", used, used), new Chat("c2", null, "Booking form", used, used)], () => {
      chat.chats = new Map([["c1", 3 * ScratchChat.megabyte], ["c2", 2048 * ScratchChat.megabyte]]);
    });
    await Wait.until(() => expect(rows()).toHaveLength(2));

    for (const row of element().querySelectorAll<HTMLElement>(".nol-teamrun-scratch-chat"))
      expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("moves the focus to the chats once the last file without a chat is gone", async () => {
    await createAsync([], () => {
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/trail-notes", 1024)];
    });
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-unused-row button")).not.toBeNull());

    PartReads.buttonOf(element().querySelector(".nol-teamrun-unused-row button")).focus();
    PartReads.buttonOf(element().querySelector(".nol-teamrun-unused-row button")).click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(document.activeElement).toBe(element().querySelector(".nol-teamrun-scratch-chats")));

    expect(document.activeElement?.getAttribute("aria-label")).toBe(Resources.scratchFoldersTitle);
    expect(element().querySelector(".nol-teamrun-unused-row")).toBeNull();
  });

  it("shows when a chat was last used, not when it was renamed or moved, and reads it again once a reply ends", async () => {
    const today = new Date().toISOString();
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Running);
    await createAsync([new Chat("c1", null, "Trail notes", used, used), new Chat("c2", null, "Booking form", used, today)], () => {
      chat.chats = new Map([["c1", 5], ["c2", 4]]);
      context.answer(MethodName.MessageListOpen, () => [reply.toJson()]);
    });
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("9 B in 2 chats"));
    const during = rows();
    chat.uses = new Map([["c1", today]]);

    context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(rows()).toEqual(["Trail notes | - | 5 B | Today", "Booking form | - | 4 B | Mar 5"]));

    expect(during).toEqual(["Trail notes | - | 5 B | Reply running", "Booking form | - | 4 B | Mar 5"]);
    expect(chat.counted).toEqual(["c1", "c2"]);
  });

  it("names an Organization chat's whole title and organization, none for one that is gone, and puts folders of one size in their titles' order", async () => {
    const chatOf = (id: string, title: string, organizationId: string): Chat => new Chat(id, null, title, used, used, false, null, null, false, null, false, [], false,
      false, null, new OrganizationChat(organizationId, "alice"));
    const organization = SampleData.organizationOf([], []);
    await createAsync([chatOf("c1", "Organization · Alice", organization.id), chatOf("c2", "Booking form", "gone")], () => {
      chat.chats = new Map([["c1", 5], ["c2", 5]]);
      context.answer(MethodName.OrganizationList, () => [organization.toJson()]);
    });

    await Wait.until(() => expect(rows()).toEqual(["Booking form | - | 5 B | Mar 5", `Organization · Alice | ${organization.name} | 5 B | Mar 5`]));
  });

  it("keeps the last use of a folder that is empty by the time the uses are read again", async () => {
    const today = new Date().toISOString();
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Running);
    await createAsync([new Chat("c1", null, "Trail notes", used, used), new Chat("c2", null, "Booking form", used, used)], () => {
      chat.chats = new Map([["c1", 5], ["c2", 4]]);
      context.answer(MethodName.MessageListOpen, () => [reply.toJson()]);
    });
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("9 B in 2 chats"));
    chat.chats = new Map([["c1", 5]]);
    chat.uses = new Map([["c1", today]]);

    context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());

    await Wait.until(() => expect(rows()).toEqual(["Trail notes | - | 5 B | Today", "Booking form | - | 4 B | Mar 5"]));
  });

  it("stops reading the folders when it closes, and says when the answer is no list", async () => {
    await createAsync([], () => context.answer(MethodName.ChatScratchList, () => new Promise(() => undefined)));
    await Wait.until(() => expect(context.count(MethodName.ChatScratchList)).toBe(1));
    fixture.destroy();
    await Wait.until(() => expect(context.cancelled.map(t => t.method)).toEqual(["teamrun.chatScratchList"]));
    OrganizationCatalog.release(context);
    ChatStoreService.release(context);
    TestBed.resetTestingModule();

    await createAsync([], () => context.answer(MethodName.ChatScratchList, () => null));

    await Wait.until(() => expect(read(".nol-teamrun-error-text")).toBe(new ListNotArrayException(Resources.formatValueKind(null)).message));
    expect(element().querySelector("table")).toBeNull();
  });

  it("says why the last uses couldn't be read again", async () => {
    const reply = SampleData.withStatus(SampleData.reply, MessageStatus.Running);
    await createAsync([new Chat("c1", null, "Trail notes", used, used)], () => {
      chat.chats = new Map([["c1", 5]]);
      context.answer(MethodName.MessageListOpen, () => [reply.toJson()]);
    });
    await Wait.until(() => expect(rows()).toEqual(["Trail notes | - | 5 B | Reply running"]));
    context.fail(MethodName.ChatScratchList, "The runtime is restarting.");

    context.emit(EventName.MessageUpdated, SampleData.withStatus(reply, MessageStatus.Completed).toJson());

    await Wait.until(() => expect(read(".nol-teamrun-error-text")).toBe("The runtime is restarting."));
    expect(rows()).toEqual(["Trail notes | - | 5 B | Mar 5"]);
  });

  it("shows the ten biggest folders and the rest on Show more, counting them one after another until it closes", async () => {
    const chats = Array.from({ length: 12 }, (_, t) => new Chat(`n${t}`, null, `Chat ${t}`, used, used));
    const held = new HeldCall();
    await createAsync(chats, () => {
      chat.chats = new Map(chats.map((t, index) => [t.id, 1000 - index]));
      chat.holdAsync = t => t === "n11" ? held.promise : Promise.resolve();
    });
    await Wait.until(() => expect(chat.counted.length).toBe(12));
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("11 KB so far in 12 chats"));
    const first = [rows().length, read(".nol-teamrun-scratch-show-more")];
    PartReads.one(element(), ".nol-teamrun-scratch-show-more").click();
    await Wait.until(() => expect(rows().length).toBe(12));
    const last = rows().at(-1);

    fixture.destroy();
    await Wait.until(() => expect(context.cancelled.length).toBe(1));

    expect(first).toEqual([10, "Show 2 more"]);
    expect(last).toBe("Chat 11 | - | Counting… | Mar 5");
  });

  it("opens a chat's contents and counts that chat alone again once they close, dropping it when it is empty", async () => {
    await createAsync([new Chat("c1", null, "Trail notes", used, used), new Chat("c2", null, "Booking form", used, used)], () => {
      chat.chats = new Map([["c1", 5], ["c2", 4]]);
      chat.items = [ScratchChat.file("a.txt", 5)];
    });
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("9 B in 2 chats"));
    PartReads.one(element(), `button[aria-label="${Resources.formatRowAction(Resources.scratchShowContentsLabel, "Trail notes")}"]`).click();
    await ScratchDialogPart.countedAsync();
    const path = ScratchDialogPart.read(".nol-teamrun-scratch-path");
    chat.chats = new Map([["c1", 0], ["c2", 40]]);

    ScratchDialogPart.button("cancel").click();
    await Wait.until(() => expect(rows()).toEqual(["Booking form | - | 4 B | Mar 5"]));

    expect(path).toBe(ScratchChat.path);
    expect(ScratchDialogPart.isOpen).toBe(false);
    expect(chat.counted).toEqual(["c1", "c2", "c1"]);
  });

  it("reads what the rules would move again after a cleaning that emptied the last folder", async () => {
    await createAsync([new Chat("c1", null, "Trail notes", used, used)], () => {
      chat.rules = new ScratchRules(true, 30, false, 30, false);
      chat.chats = chat.planned = new Map([["c1", 5]]);
      chat.onRan = () => {
        chat.chats = chat.planned = new Map();
      };
    });
    const cleanNow = (): HTMLButtonElement => PartReads.buttonOf(PartReads.one(element(), ".nol-teamrun-scratch-clean-now"));
    await Wait.until(() => expect(cleanNow().disabled).toBe(false));

    cleanNow().click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(read(".nol-teamrun-scratch-none")).toBe(Resources.scratchFoldersEmpty));
    await Wait.until(() => expect(read(".nol-teamrun-scratch-now .nol-teamrun-scratch-rule-text")).toBe(Resources.scratchNothingPlannedText));

    expect(cleanNow().disabled).toBe(true);
    expect(chat.ran).toEqual([["c1"]]);
  });

  it("says when no folder holds anything, and when they can't be read, and reads again on Retry", async () => {
    await createAsync([], () => context.fail(MethodName.ChatScratchList, "The runtime is restarting."));
    await Wait.until(() => expect(read(".nol-teamrun-error-text")).toBe("The runtime is restarting."));
    expect(element().querySelector("table")).toBeNull();
    chat.answerOn(context);

    PartReads.one(element(), ".nol-teamrun-retry-read").click();
    await Wait.until(() => expect(read(".nol-teamrun-scratch-none")).toBe(Resources.scratchFoldersEmpty));

    expect(element().querySelector(".nol-teamrun-error")).toBeNull();
    expect(element().querySelector(".nol-teamrun-scratch-foot")).toBeNull();
  });

  it("counts the folders after one whose count fails, and says nothing of a chat deleted meanwhile", async () => {
    await createAsync([new Chat("c1", null, "Trail notes", used, used), new Chat("c2", null, "Booking form", used, used)], () => {
      chat.chats = new Map([["gone", 7], ["c1", 5], ["c2", 4]]);
      chat.holdAsync = t => t === "gone" ? Promise.reject(new Error("The chat wasn't found.")) : Promise.resolve();
    });
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("9 B in 2 chats"));
    const afterDeleted = element().querySelector(".nol-teamrun-error-text");
    fixture.destroy();
    ChatStoreService.release(context);
    TestBed.resetTestingModule();

    await createAsync([new Chat("c1", null, "Trail notes", used, used), new Chat("c2", null, "Booking form", used, used)], () => {
      chat.chats = new Map([["c1", 5], ["c2", 4]]);
      chat.holdAsync = t => t === "c1" ? Promise.reject(new Error("The count failed.")) : Promise.resolve();
    });
    await Wait.until(() => expect(chat.counted).toEqual(["c1", "c2"]));
    await Wait.until(() => expect(rows().toSorted()).toEqual(["Booking form | - | 4 B | Mar 5", "Trail notes | - | Unknown | Mar 5"]));

    expect(afterDeleted).toBeNull();
    expect(read(".nol-teamrun-error-text")).toBe("The count failed.");
  });

  it("leaves a folder's size unknown when its count fails", async () => {
    await createAsync([new Chat("c1", null, "Trail notes", used, used)], () => {
      chat.chats = new Map([["c1", 5]]);
      chat.holdAsync = () => Promise.reject(new Error("The count failed."));
    });

    await Wait.until(() => expect(read(".nol-teamrun-error-text")).toBe("The count failed."));
    await Wait.until(() => expect(rows()).toEqual(["Trail notes | - | Unknown | Mar 5"]));
  });
});

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { page, userEvent } from "vitest/browser";

import "@noldova/context.core";
import { ChatScratchCleanParams, ChatScratchCleanResult, ErrorCode, EventName, LinkTargetKind, Message, MessageAuthor, MessageStatus,
  MethodName, ScratchItem, ScratchItemKind } from "@noldova/teamrun.protocol";
import { AnnouncementPoliteness, Announcer, DefaultTheme, DialogService, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ScratchDialogComponent } from "../../../../src/app/components/scratch-dialog/scratch-dialog.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FirstLine } from "../../../fixtures/first-line.fixture";
import { HeldCall } from "../../../fixtures/held-call.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { ScratchChat } from "../../../fixtures/scratch-chat.fixture";
import { ScratchDialogPart } from "../../../fixtures/scratch-dialog-part.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ScratchDialogComponent", () => {
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let chat: ScratchChat;
  let close: () => void;
  let closes: number;

  const fill = (): void => {
    chat.items = [ScratchChat.file("notes.md", 12 * 1024), ScratchChat.link("website"), ScratchChat.folder("map-builds"),
      ScratchChat.file("visitors.csv", 212 * ScratchChat.megabyte), ScratchChat.folder("photos")];
    chat.folderSizes = new Map([["map-builds", 14.8 * 1024 * ScratchChat.megabyte], ["photos", 6.1 * 1024 * ScratchChat.megabyte]]);
  };
  const createAsync = async (configure: () => void = fill, isRunning: boolean = false): Promise<void> => {
    chat = new ScratchChat();
    configure();
    context = SampleData.createContext();
    chat.answerOn(context);
    if (isRunning)
      context.answer(MethodName.MessageListOpen, () => [SampleData.withStatus(SampleData.reply, MessageStatus.Running).toJson()]);
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    const dialog = TestBed.inject(DialogService).open(ScratchDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("context", context);
    dialog.componentRef?.setInput("store", store);
    dialog.componentRef?.setInput("conversationId", "c1");
    closes = 0;
    dialog.componentInstance?.closed.subscribe(() => closes++);
    close = () => dialog.close();
  };
  const cleaned = (): readonly (readonly string[])[] => context.allParametersOf(MethodName.ChatScratchClean).map(t => ChatScratchCleanParams.fromJson(t).names);

  afterEach(() => {
    close();
    ChatStoreService.release(context);
  });

  it("lists what the folder holds, biggest first and links last, each with its size and last change, and chooses nothing", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();

    expect(ScratchDialogPart.rows()).toEqual(["map-builds | 14.8 GB | Mar 1, 4:40 PM", "photos | 6.1 GB | Mar 1, 4:40 PM", "visitors.csv | 212 MB | Mar 2, 9:12 AM",
      "notes.md | 12 KB | Mar 2, 9:12 AM", "website | Shortcut | Feb 12, 10:05 AM"]);
    expect(ScratchDialogPart.read(".nol-teamrun-scratch-summary")).toBe("5 items, 21.1 GB");
    expect(ScratchDialogPart.read(".nol-teamrun-scratch-line")).toBe("Shortcut to …/trail-site/website. Moving it leaves that folder alone.");
    expect(ScratchDialogPart.read(".nol-teamrun-scratch-path")).toBe(ScratchChat.path);
    expect([ScratchDialogPart.button("scratch-move").disabled, ScratchDialogPart.button("scratch-move-all").disabled]).toEqual([true, false]);
    expect(chat.counted).toEqual(["map-builds", "photos"]);
  });

  it("says where each shortcut goes and what moving it does, with the whole path in its tooltip", async () => {
    await createAsync(() => {
      chat.items = [ScratchChat.link("a", "/home/ada/work/context/_build"), ScratchChat.link("b", "C:\\work\\old\\notes.txt", LinkTargetKind.File),
        ScratchChat.link("c", "/home/ada/old/notes.txt", LinkTargetKind.Gone), ScratchChat.link("d", "\\\\files\\team\\plans", LinkTargetKind.Unknown),
        new ScratchItem("e", ScratchItemKind.Link, 12, "2026-02-12T10:05:00"), ScratchChat.link("f", "/srv/site")];
    });
    await ScratchDialogPart.countedAsync();
    const shortcuts = [...ScratchDialogPart.element().querySelectorAll(".nol-teamrun-scratch-shortcut")];

    await userEvent.hover(Required.of(shortcuts[0]));
    await Wait.until(() => expect(PartReads.text(document, "nol-tooltip")).toBe("/home/ada/work/context/_build"));

    expect(shortcuts.map(t => t.textContent)).toEqual([
      "Shortcut to …/context/_build. Moving it leaves that folder alone.",
      "Shortcut to …\\old\\notes.txt. Moving it leaves that file alone.",
      "Shortcut to …/old/notes.txt, which isn't there any more.",
      "Shortcut to …\\team\\plans. Moving it leaves that place alone.",
      "Shortcut to /srv/site. Moving it leaves that folder alone."
    ]);
    expect(ScratchDialogPart.rows().map(t => t.split(" | ")[1])).toEqual(Array.from({ length: 6 }, () => "Shortcut"));
  });

  it("shows a shortcut to a folder with a folder's icon, and any other with a file's", async () => {
    await createAsync(() => {
      chat.items = [ScratchChat.folder("a"), ScratchChat.file("b", 1), ScratchChat.link("c"), ...[LinkTargetKind.File, LinkTargetKind.Gone, LinkTargetKind.Unknown]
        .map((t, index) => ScratchChat.link(`d${index}`, "/home/ada/work/notes", t))];
      chat.folderSizes = new Map([["a", ScratchChat.megabyte]]);
    });
    await ScratchDialogPart.countedAsync();
    const [folder, file, ...links] = [...ScratchDialogPart.element().querySelectorAll("nol-file-badge")].map(t => t.textContent.trim());

    expect(folder).not.toBe(file);
    expect(links).toEqual([folder, file, file, file]);
  });

  it("says a change of today by its time, and shows a name's unseen characters", async () => {
    const now = new Date();
    now.setHours(9, 14, 0, 0);
    await createAsync(() => {
      chat.items = [ScratchChat.file("a\u202Eb.txt", 1, now.toISOString())];
    });
    await ScratchDialogPart.countedAsync();

    expect(ScratchDialogPart.rows()).toEqual([`${ScratchDialogPart.read(".nol-teamrun-scratch-label")} | 1 B | Today, 9:14 AM`]);
    expect(ScratchDialogPart.read(".nol-teamrun-scratch-label")).not.toContain("\u202E");
  });

  it("shows the folders it still counts, one after another, and stops when it closes", async () => {
    const first = new HeldCall();
    await createAsync(() => {
      fill();
      chat.holdAsync = t => t === "map-builds" ? first.promise : new Promise(() => undefined);
    });
    await Wait.until(() => expect(chat.counted).toEqual(["map-builds"]));
    await Wait.until(() => expect(ScratchDialogPart.rows()[0]).toBe("map-builds | Counting… | Mar 1, 4:40 PM"));
    const before = ScratchDialogPart.read(".nol-teamrun-scratch-summary");
    first.release();
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-summary")).toBe("5 items, 15 GB so far"));

    close();
    await Wait.until(() => expect(context.cancelled.map(t => t.method)).toEqual(["teamrun.chatScratchMeasure"]));

    expect(before).toBe("5 items, 212 MB so far");
  });

  it("moves the chosen items after a question that names them and their size, says so, and lists what stayed without counting it again", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();
    const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
    await ScratchDialogPart.pickAsync("photos", "map-builds", "notes.md", "notes.md");
    const summary = ScratchDialogPart.read(".nol-teamrun-scratch-summary");
    const label = ScratchDialogPart.read(".nol-teamrun-scratch-move");

    ScratchDialogPart.button("scratch-move").click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(ScratchDialogPart.rows().length).toBe(3));
    await ScratchDialogPart.countedAsync();

    expect([summary, label]).toEqual(["2 of 5 items, 20.9 GB of 21.1 GB", `Move 2 items to ${Resources.trashName}…`]);
    expect(question.title).toBe(`Move 2 items to the ${Resources.trashName}?`);
    expect(question.text).toContain(`map-builds and photos, 20.9 GB, go to the ${Resources.trashName}, where you can put them back. Their space comes free once you empty the ${Resources.trashName}.`);
    expect(cleaned()).toEqual([["map-builds", "photos"]]);
    expect(announce).toHaveBeenCalledWith(`Moved 2 items to the ${Resources.trashName}.`, AnnouncementPoliteness.Polite);
    expect(chat.counted).toEqual(["map-builds", "photos"]);
    expect(ScratchDialogPart.read(".nol-teamrun-scratch-move")).toBe(`Move to ${Resources.trashName}…`);
  });

  it("moves nothing when the question is cancelled", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();

    ScratchDialogPart.button("scratch-move-all").click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);

    expect(question.title).toBe(Resources.scratchMoveAllTitle);
    expect(question.text).toContain(Resources.formatScratchMoveAllText(5, "21.1 GB"));
    expect(cleaned()).toEqual([]);
  });

  it("chooses and leaves everything by Choose all, and says the folder is empty once all of it moved", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();
    await ScratchDialogPart.pickAsync(Resources.scratchChooseAllLabel);
    const all = ScratchDialogPart.read(".nol-teamrun-scratch-move");
    await ScratchDialogPart.pickAsync(Resources.scratchChooseAllLabel);
    const none = ScratchDialogPart.read(".nol-teamrun-scratch-move");

    ScratchDialogPart.button("scratch-move-all").click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-empty")).toBe(Resources.scratchEmpty));

    expect([all, none]).toEqual([`Move 5 items to ${Resources.trashName}…`, `Move to ${Resources.trashName}…`]);
    expect(cleaned()).toEqual([["map-builds", "photos", "visitors.csv", "notes.md", "website"]]);
    await Wait.until(() => expect(ScratchDialogPart.button("scratch-move-all").disabled).toBe(true));
  });

  it("keeps an item the Trash refused, chosen and marked, and says nothing was deleted", async () => {
    await createAsync();
    chat.refused.add("map-builds");
    await ScratchDialogPart.countedAsync();
    await ScratchDialogPart.pickAsync("photos", "map-builds");

    ScratchDialogPart.button("scratch-move").click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(ScratchDialogPart.rows().length).toBe(4));

    expect(ScratchDialogPart.read(".nol-teamrun-scratch-error")).toBe(`1 of 2 items couldn't be moved to the ${Resources.trashName} and is still here. Nothing was deleted.`);
    expect(ScratchDialogPart.read(".nol-teamrun-scratch-refused")).toBe(Resources.scratchItemRefused);
    expect(ScratchDialogPart.box("map-builds").checked).toBe(true);
  });

  it("shows why a cleaning was refused and keeps every item", async () => {
    await createAsync();
    context.refuse(MethodName.ChatScratchClean, ErrorCode.Conflict, "A reply is using this chat's scratch folder.");
    await ScratchDialogPart.countedAsync();

    ScratchDialogPart.button("scratch-move-all").click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-error")).toBe("A reply is using this chat's scratch folder."));

    expect(ScratchDialogPart.rows().length).toBe(5);
  });

  it("chooses and moves nothing while a reply runs, says who replies, and reads the folder again once the reply ends", async () => {
    await createAsync(fill, true);
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-running"))
      .toBe(Resources.formatScratchRunning(Resources.scratchUnnamedTeammate)));
    await ScratchDialogPart.countedAsync();
    const boxes = [...ScratchDialogPart.element().querySelectorAll("input[type=checkbox]")].map(t => t.getAttribute("aria-disabled"));
    const buttons = [ScratchDialogPart.button("scratch-move").disabled, ScratchDialogPart.button("scratch-move-all").disabled];
    chat.items = [ScratchChat.file("new.txt", 5)];

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(ScratchDialogPart.rows().map(t => t.split(" | ")[0])).toEqual(["new.txt"]));

    expect(new Set(boxes)).toEqual(new Set(["true"]));
    expect(buttons).toEqual([true, true]);
    expect(ScratchDialogPart.read(".nol-teamrun-scratch-running")).toBeUndefined();
    expect(ScratchDialogPart.button("scratch-move-all").disabled).toBe(false);
  });

  it("chooses and leaves an item by a click anywhere in its row, once for a click on its box, with the focus on the box, and nothing by a click in the header", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();
    const box = ScratchDialogPart.box("photos");
    const row = box.closest<HTMLElement>(".nol-teamrun-scratch-item")!;
    const inRow = (selector: string): HTMLElement => PartReads.one(row, selector);
    const checked = (): string[] => [...ScratchDialogPart.element().querySelectorAll<HTMLInputElement>("input:checked")].map(t => t.getAttribute("aria-label") ?? "");

    for (const [index, part] of [".nol-teamrun-scratch-label", ".nol-teamrun-scratch-size", ".nol-teamrun-scratch-changed", ".nol-teamrun-scratch-name"].entries()) {
      await userEvent.click(inRow(part));
      await Wait.until(() => expect(checked(), part).toEqual(index % 2 === 0 ? ["photos"] : []));
      expect(document.activeElement, part).toBe(box);
    }
    box.click();
    await Wait.until(() => expect(checked()).toEqual(["photos"]));
    await userEvent.keyboard(" ");
    await Wait.until(() => expect(checked()).toEqual([]));

    await userEvent.click(PartReads.one(ScratchDialogPart.element(), ".nol-teamrun-scratch-summary"));
    expect(checked()).toEqual([]);
    expect([row, PartReads.one(ScratchDialogPart.element(), ".nol-teamrun-scratch-head")].map(t => getComputedStyle(t).cursor === "pointer")).toEqual([true, false]);
    expect([...ScratchDialogPart.element().querySelectorAll<HTMLElement>(".nol-teamrun-scratch-item, .nol-teamrun-scratch-item *")].filter(t => t.tabIndex === 0))
      .toEqual([...ScratchDialogPart.element().querySelectorAll(".nol-teamrun-scratch-item input")]);
  });

  it("takes no click in a row while a reply runs", async () => {
    await createAsync(fill, true);
    await ScratchDialogPart.countedAsync();
    const row = ScratchDialogPart.box("photos").closest<HTMLElement>(".nol-teamrun-scratch-item")!;

    await userEvent.click(PartReads.one(row, ".nol-teamrun-scratch-label"));

    expect(ScratchDialogPart.box("photos").checked).toBe(false);
    expect(document.activeElement).not.toBe(ScratchDialogPart.box("photos"));
    expect(getComputedStyle(row).cursor).not.toBe("pointer");
  });

  it("doesn't read the folder again when a reply starts, only once it ends", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();

    context.emit(EventName.MessageCreated, SampleData.withStatus(SampleData.reply, MessageStatus.Running).toJson());
    await Wait.until(() => expect(ScratchDialogPart.button("scratch-move-all").disabled).toBe(true));
    const during = [context.count(MethodName.ChatScratchRead), ScratchDialogPart.rows().length];
    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(context.count(MethodName.ChatScratchRead)).toBe(2));

    expect(during).toEqual([1, 5]);
  });

  it("goes on with its count while replies of another chat start, change and end", async () => {
    const first = new HeldCall();
    await createAsync(() => {
      fill();
      chat.holdAsync = t => t === "map-builds" ? first.promise : Promise.resolve();
    });
    await Wait.until(() => expect(chat.counted).toEqual(["map-builds"]));
    const other = new Message("m9", "c2", 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);

    context.emit(EventName.MessageCreated, other.toJson());
    await Wait.until(() => expect(store.isWorking("c2")).toBe(true));
    TestBed.tick();
    context.emit(EventName.MessageUpdated, SampleData.withStatus(other, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(store.isWorking("c2")).toBe(false));
    TestBed.tick();
    first.release();
    await ScratchDialogPart.countedAsync();

    expect(chat.counted).toEqual(["map-builds", "photos"]);
    expect([context.count(MethodName.ChatScratchRead), context.cancelled]).toEqual([1, []]);
  });

  it("keeps the sizes it has when a reply ends, counts the rest first, and then brings the others up to date", async () => {
    const second = new HeldCall();
    await createAsync(() => {
      fill();
      chat.holdAsync = t => t === "photos" && chat.counted.length === 2 ? second.promise : Promise.resolve();
    }, true);
    await Wait.until(() => expect(chat.counted).toEqual(["map-builds", "photos"]));
    await Wait.until(() => expect(ScratchDialogPart.rows()[1]).toBe("map-builds | 14.8 GB | Mar 1, 4:40 PM"));
    chat.items = [...chat.items, ScratchChat.folder("a-new-one")];
    chat.folderSizes = new Map([["map-builds", 7 * ScratchChat.megabyte], ["photos", 6 * ScratchChat.megabyte], ["a-new-one", 5 * ScratchChat.megabyte]]);

    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(ScratchDialogPart.rows().length).toBe(6));
    const kept = ScratchDialogPart.rows().filter(t => t.startsWith("map-builds"));
    second.release();
    await Wait.until(() => expect(chat.counted.length).toBe(5));
    await Wait.until(() => expect(ScratchDialogPart.rows().slice(1, 4).map(t => t.split(" | ").slice(0, 2).join(" "))).toEqual(["map-builds 7 MB", "photos 6 MB", "a-new-one 5 MB"]));

    expect(kept).toEqual(["map-builds | 14.8 GB | Mar 1, 4:40 PM"]);
    expect(chat.counted.slice(0, 3)).toEqual(["map-builds", "photos", "a-new-one"]);
    expect([...chat.counted.slice(3)].sort()).toEqual(["map-builds", "photos"]);
    expect(context.cancelled).toEqual([]);
  });

  it("leaves the sizes it has while a new reply runs, and brings them up to date once that one ends", async () => {
    await createAsync(fill, true);
    await ScratchDialogPart.countedAsync();
    const held = new HeldCall();
    chat.holdAsync = () => held.promise;
    context.emit(EventName.MessageUpdated, SampleData.withStatus(SampleData.reply, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(chat.counted.length).toBe(3));
    const next = new Message("m9", "c1", 2, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null);

    context.emit(EventName.MessageCreated, next.toJson());
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-running")).toBeDefined());
    chat.folderSizes = new Map([["map-builds", 7 * ScratchChat.megabyte], ["photos", 6 * ScratchChat.megabyte]]);
    held.release();
    await Wait.until(() => expect(ScratchDialogPart.rows().filter(t => t.startsWith("map-builds | 7 MB")).length).toBe(1));
    const during = chat.counted.length;
    context.emit(EventName.MessageUpdated, SampleData.withStatus(next, MessageStatus.Completed).toJson());
    await Wait.until(() => expect(chat.counted.length).toBe(5));

    expect(during).toBe(3);
    expect(new Set(chat.counted.slice(3))).toEqual(new Set(["map-builds", "photos"]));
  });

  it("reads nothing more once it closes, whether it was reading or moving", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();
    const moving = new HeldCall();
    context.answer(MethodName.ChatScratchClean, async t => {
      await moving.promise;
      return new ChatScratchCleanResult(ChatScratchCleanParams.fromJson(t).names, []).toJson();
    });
    const announce = vi.spyOn(TestBed.inject(Announcer), "announce");
    ScratchDialogPart.button("scratch-move-all").click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(cleaned().length).toBe(1));
    close();
    moving.release();
    await Wait.until(() => expect(announce).toHaveBeenCalledWith(`Moved 5 items to the ${Resources.trashName}.`, AnnouncementPoliteness.Polite));
    const reads = context.count(MethodName.ChatScratchRead);
    ChatStoreService.release(context);

    await createAsync();
    context.answer(MethodName.ChatScratchRead, () => new Promise(() => undefined));
    await Wait.until(() => expect(context.count(MethodName.ChatScratchRead)).toBe(1));
    close();
    await Wait.until(() => expect(context.cancelled.map(t => t.method)).toEqual(["teamrun.chatScratchRead"]));

    expect(reads).toBe(1);
  });

  it("shows the folder in its place, says when that or a read fails, and leaves an uncounted folder's size unknown", async () => {
    await createAsync();
    await ScratchDialogPart.countedAsync();
    ScratchDialogPart.button("scratch-show").click();
    await Wait.until(() => expect(context.shownInFolder).toEqual([ScratchChat.path]));
    context.showInFolderFailure = "Not shown";
    ScratchDialogPart.button("scratch-show").click();
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-error")).toBe("Not shown"));
    close();
    ChatStoreService.release(context);

    await createAsync(() => {
      fill();
      chat.holdAsync = () => Promise.reject(new Error("The count failed."));
    });
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-error")).toBe("The count failed."));
    await Wait.until(() => expect(ScratchDialogPart.rows()[0]).toBe("map-builds | Unknown | Mar 1, 4:40 PM"));
    context.fail(MethodName.ChatScratchRead, "The folder can't be read.");
    ScratchDialogPart.button("scratch-move-all").click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-error")).toBe("The folder can't be read."));

    expect(question.text).toContain(Resources.formatScratchMoveAllText(5, null));
  });

  it("counts the folders after one whose count fails", async () => {
    await createAsync(() => {
      fill();
      chat.holdAsync = t => t === "map-builds" ? Promise.reject(new Error("The count failed.")) : Promise.resolve();
    });
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-error")).toBe("The count failed."));
    await ScratchDialogPart.countedAsync();

    expect(chat.counted).toEqual(["map-builds", "photos"]);
    expect(ScratchDialogPart.rows().filter(t => t.includes("Unknown"))).toEqual(["map-builds | Unknown | Mar 1, 4:40 PM"]);
  });

  it("shows the first 200 of many items and the rest on Show more, and closes by Close", async () => {
    await createAsync(() => {
      chat.items = Array.from({ length: 203 }, (_, t) => ScratchChat.file(`${t}.txt`, 1000 - t));
    });
    await ScratchDialogPart.countedAsync();
    const first = [ScratchDialogPart.rows().length, ScratchDialogPart.read(".nol-teamrun-scratch-more")];

    ScratchDialogPart.button("scratch-more").click();
    await Wait.until(() => expect(ScratchDialogPart.rows().length).toBe(203));
    ScratchDialogPart.button("cancel").click();

    expect(first).toEqual([200, "Show 3 more"]);
    expect(closes).toBe(1);
  });

  describe("in windows of different heights", () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const part = (selector: string): HTMLElement => PartReads.one(ScratchDialogPart.element(), selector);
    const box = (selector: string): DOMRect => part(selector).getBoundingClientRect();
    const ink = (selector: string): DOMRect => {
      const range = document.createRange();
      range.selectNodeContents(part(selector));
      return range.getBoundingClientRect();
    };
    const openItemsAsync = async (configure: () => void = fill, height: number = 700, size: number = 13): Promise<void> => {
      await page.viewport(1100, height);
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light, size);
      await createAsync(configure);
      await ScratchDialogPart.countedAsync();
    };
    const openAsync = (count: number, height: number, size: number = 13): Promise<void> => openItemsAsync(() => {
      chat.items = Array.from({ length: count }, (_, t) => ScratchChat.file(`${t}.txt`, 1000 - t));
    }, height, size);
    const expectInside = (selector: string): void => {
      const [inner, outer] = [box(selector), box("nol-dialog")];
      expect(inner.top, selector).toBeGreaterThanOrEqual(outer.top);
      expect(inner.bottom, selector).toBeLessThanOrEqual(outer.bottom);
    };

    afterEach(async () => {
      AppearanceFixture.reset();
      await page.viewport(viewport.width, viewport.height);
    });

    for (const [height, limit] of [[1200, 640], [700, 560], [480, 384]] as const)
      it(`takes at most ${limit}px of a ${height}px window, and only its list scrolls, under the list's own header`, async () => {
        await openAsync(75, height);
        const list = part(".nol-teamrun-scratch-list");
        const body = part(".nol-dialog-body");
        const head = box(".nol-teamrun-scratch-head").top;

        list.scrollTop = list.scrollHeight;
        await AccessibilityFixture.framesAsync(2);

        AppearanceFixture.expectPixels(box("nol-dialog").height, limit);
        expect(body.scrollHeight).toBeLessThanOrEqual(body.clientHeight);
        expect(list.scrollTop).toBeGreaterThan(0);
        AppearanceFixture.expectPixels(box(".nol-teamrun-scratch-head").top, head);
        AppearanceFixture.expectPixels(box(".nol-teamrun-scratch-item:last-child").bottom, box(".nol-teamrun-scratch-list").bottom);
        for (const selector of [".nol-dialog-title", ".nol-teamrun-scratch-path", ".nol-teamrun-scratch-head", ".nol-teamrun-scratch-item:last-child", ".nol-teamrun-scratch-move"])
          expectInside(selector);
      });

    for (const mode of [ThemeMode.Light, ThemeMode.Dark])
      for (const width of [1100, 420])
        it(`stands every part of a row on its first line in a ${width}px window (${mode})`, async () => {
          await page.viewport(width, 700);
          AppearanceFixture.apply(DefaultTheme.theme, mode);
          await createAsync();
          await ScratchDialogPart.countedAsync();
          const rows = [...ScratchDialogPart.element().querySelectorAll<HTMLElement>(".nol-teamrun-scratch-item")];
          const [oneLine, twoLines] = [Required.of(rows[0]), Required.of(rows.at(-1))];

          expect(twoLines.getBoundingClientRect().height).toBeGreaterThan(oneLine.getBoundingClientRect().height + 8);
          for (const row of rows)
            FirstLine.expectShared(row, ".nol-teamrun-scratch-label", ["input", "nol-file-badge", ".nol-teamrun-scratch-size", ".nol-teamrun-scratch-changed"]);
          FirstLine.expectSameSpace(twoLines, oneLine, ".nol-teamrun-scratch-label", ".nol-teamrun-scratch-shortcut", 0.1);
        });

    it("stays as short as three items need, and scrolls nothing", async () => {
      await openAsync(3, 700);
      const list = part(".nol-teamrun-scratch-list");

      expect(box("nol-dialog").height).toBeLessThan(350);
      expect(list.scrollHeight).toBeLessThanOrEqual(list.clientHeight);
    });

    it("scrolls as a whole in a window too low for its texts and one row", async () => {
      await openAsync(75, 260);
      const body = part(".nol-dialog-body");

      expect(box("nol-dialog").height).toBeLessThanOrEqual(208);
      expect(body.scrollHeight).toBeGreaterThan(body.clientHeight);
      expect(box(".nol-teamrun-scratch-list").height).toBeGreaterThan(box(".nol-teamrun-scratch-head").height + box(".nol-teamrun-scratch-item").height);
      expectInside(".nol-teamrun-scratch-move");
    });

    it("shows a row the keyboard reaches backwards under the list's header, not behind it", async () => {
      await openAsync(75, 700);
      const rows = [...ScratchDialogPart.element().querySelectorAll<HTMLElement>(".nol-teamrun-scratch-item")];
      const list = part(".nol-teamrun-scratch-list");
      list.scrollTop = list.scrollHeight;

      ScratchDialogPart.box("40.txt").focus();
      await AccessibilityFixture.framesAsync(2);

      expect(rows[40]?.querySelector("input")?.getBoundingClientRect().top).toBeGreaterThanOrEqual(box(".nol-teamrun-scratch-head").bottom);
    });

    for (const size of [13, 18])
      for (const count of [3, 75])
        it(`lines ${count} rows up with the texts and the buttons around them at a text size of ${size}`, async () => {
          await openAsync(count, 700, size);
          const [left, right] = [box(".nol-teamrun-scratch-path").left, box(".nol-teamrun-scratch-move").right];
          const list = part(".nol-teamrun-scratch-list");

          expect(list.scrollHeight > list.clientHeight).toBe(count === 75);
          AppearanceFixture.expectPixels(ink(".nol-dialog-title").left, left);
          for (const row of [".nol-teamrun-scratch-head", ".nol-teamrun-scratch-item"]) {
            AppearanceFixture.expectPixels(box(`${row} input`).left, left);
            AppearanceFixture.expectPixels(ink(`${row} .nol-teamrun-scratch-changed`).right, right);
            expect(ink(`${row} .nol-teamrun-scratch-changed`).left).toBeGreaterThanOrEqual(box(`${row} .nol-teamrun-scratch-changed`).left);
          }
          AppearanceFixture.expectPixels(ink(".nol-teamrun-scratch-show .nol-button-face").right, right);
          AppearanceFixture.expectPixels(box(".nol-teamrun-scratch-item").height, 32 * size / 13);
        });

    it("keeps its columns in place whether its list scrolls or not", async () => {
      const columns = (): number[] => [".nol-teamrun-scratch-item input", ".nol-teamrun-scratch-label", ".nol-teamrun-scratch-item .nol-teamrun-scratch-size",
        ".nol-teamrun-scratch-item .nol-teamrun-scratch-changed"].flatMap(t => [box(t).left, part(t).parentElement?.getBoundingClientRect().right ?? 0])
        .map(t => t - box("nol-dialog").left);
      await openAsync(75, 700);
      const list = part(".nol-teamrun-scratch-list");
      const scrolled = [list.scrollHeight > list.clientHeight, columns()];
      close();
      ChatStoreService.release(context);

      await openAsync(3, 700);

      expect(scrolled).toEqual([true, columns()]);
    });

    it("draws no lines, and tells the row under the pointer and a chosen row apart by their backgrounds", async () => {
      await openAsync(3, 700);
      const dialog = ScratchDialogPart.element();
      const [first, second, third] = [...dialog.querySelectorAll<HTMLElement>(".nol-teamrun-scratch-item")];
      const fillOf = (row: HTMLElement | undefined): string => getComputedStyle(row!, "::before").backgroundColor;

      await ScratchDialogPart.pickAsync("1.txt");
      await userEvent.hover(first!);

      for (const element of [part(".nol-teamrun-scratch-list"), part(".nol-teamrun-scratch-head"), first!, second!, part(".nol-teamrun-scratch-show")])
        expect(getComputedStyle(element).borderWidth, element.className).toBe("0px");
      expect([first, second, third].map(fillOf)).toEqual([TokenColor.read("--nol-hover", dialog), TokenColor.read("--nol-selected", dialog), "rgba(0, 0, 0, 0)"]);
      const [top, bottom] = [getComputedStyle(first!, "::before").top, getComputedStyle(second!, "::before").bottom];
      expect([top, bottom]).toEqual(["1px", "1px"]);
    });

    it("tells the row under the pointer and a chosen row apart under forced colours", async () => {
      await openAsync(3, 700);
      const rows = [...ScratchDialogPart.element().querySelectorAll<HTMLElement>(".nol-teamrun-scratch-item")];
      await ScratchDialogPart.pickAsync("1.txt");
      await userEvent.hover(rows[0]!);

      await EmulatedMediaFixture.emulateAsync("forced-colors", "active");
      try {
        expect(rows.map(t => getComputedStyle(t, "::before")).map(t => `${t.outlineStyle} ${t.outlineWidth}`)).toEqual(["dashed 1px", "solid 2px", expect.stringMatching(/^none/u)]);
      }
      finally {
        await EmulatedMediaFixture.resetAsync();
      }
    });

    it.each([
      "across a name", "across one letter", "from the name to the size", "from the date to the name", "from the box to the name",
      "three clicks that select the name", "Shift and a click that select a part of the name"
    ])("leaves a clear and a ticked box as it is at the end of a drag in its row or of a selection, and takes the next click: %s", async name => {
      await openItemsAsync();
      const box = ScratchDialogPart.box("photos");
      const row = box.closest<HTMLElement>(".nol-teamrun-scratch-item")!;
      const inRow = (selector: string): HTMLElement => PartReads.one(row, selector);
      const label = inRow(".nol-teamrun-scratch-label");
      const letter = document.createRange();
      letter.setStart(document.createTreeWalker(label, NodeFilter.SHOW_TEXT).nextNode()!, 0);
      letter.setEnd(letter.startContainer, 1);
      const middle = letter.getBoundingClientRect().left + letter.getBoundingClientRect().width / 2 - label.getBoundingClientRect().left;
      const dragAsync = (from: string, fromX: number, to: string, toX: number): Promise<void> =>
        userEvent.dragAndDrop(inRow(from), inRow(to), { sourcePosition: { x: fromX, y: 8 }, targetPosition: { x: toX, y: 8 } });
      const gestures = new Map<string, () => Promise<void>>([
        ["across a name", () => dragAsync(".nol-teamrun-scratch-label", 1, ".nol-teamrun-scratch-label", label.getBoundingClientRect().width - 2)],
        ["across one letter", () => dragAsync(".nol-teamrun-scratch-label", middle - 1.5, ".nol-teamrun-scratch-label", middle + 1.5)],
        ["from the name to the size", () => dragAsync(".nol-teamrun-scratch-label", 1, ".nol-teamrun-scratch-size", 20)],
        ["from the date to the name", () => dragAsync(".nol-teamrun-scratch-changed", 20, ".nol-teamrun-scratch-label", 10)],
        ["from the box to the name", () => dragAsync("input", 8, ".nol-teamrun-scratch-label", 10)],
        ["three clicks that select the name", () => userEvent.tripleClick(label, { delay: 50 })],
        ["Shift and a click that select a part of the name", () => {
          getSelection()!.collapse(letter.startContainer, 1);
          return userEvent.click(label, { modifiers: ["Shift"] });
        }]]);

      for (const isTicked of [false, true]) {
        await Required.of(gestures.get(name))();
        expect(box.checked).toBe(isTicked);
        await userEvent.click(label);
        await Wait.until(() => expect(box.checked).toBe(!isTicked));
      }
    });

    it("leaves a clear and a ticked box as it is after three clicks on the name that come faster than the page is drawn", async () => {
      await openItemsAsync();
      const box = ScratchDialogPart.box("photos");
      const label = PartReads.one(Required.of(box.closest<HTMLElement>(".nol-teamrun-scratch-item")), ".nol-teamrun-scratch-label");
      const click = (detail: number): void =>
        ["mousedown", "click"].forEach(t => label.dispatchEvent(new MouseEvent(t, { bubbles: true, detail })));

      for (const isTicked of [false, true]) {
        await AccessibilityFixture.framesAsync(2);
        click(1);
        click(2);
        Required.of(getSelection()).selectAllChildren(label);
        click(3);
        await AccessibilityFixture.framesAsync(2);

        expect([box.checked, ScratchDialogPart.button("scratch-move").disabled]).toEqual([isTicked, !isTicked]);
        await userEvent.click(label);
        await Wait.until(() => expect(box.checked).toBe(!isTicked));
      }
    });

    it("takes a click whose pointer moves a little in its row, and one without a pointer after a drag", async () => {
      await openItemsAsync();
      const box = ScratchDialogPart.box("photos");
      const name = PartReads.one(box.closest<HTMLElement>(".nol-teamrun-scratch-item")!, ".nol-teamrun-scratch-name");
      const end = name.getBoundingClientRect().width;
      const dragAsync = (from: number, to: number): Promise<void> =>
        userEvent.dragAndDrop(name, name, { sourcePosition: { x: from, y: 8 }, targetPosition: { x: to, y: 8 } });

      await dragAsync(end - 8, end - 6);
      await Wait.until(() => expect(box.checked).toBe(true));
      getSelection()!.removeAllRanges();
      await userEvent.click(name, { modifiers: ["Shift"], position: { x: end - 8, y: 8 } });
      await Wait.until(() => expect(box.checked).toBe(false));
      await userEvent.click(name);
      await Wait.until(() => expect(box.checked).toBe(true));
      await dragAsync(end - 30, end - 6);
      expect(box.checked).toBe(true);
      name.click();
      await Wait.until(() => expect(box.checked).toBe(false));
    });

    it("writes the folder's path in the dialog's own font", async () => {
      await openAsync(3, 700);

      expect(getComputedStyle(part(".nol-teamrun-scratch-path")).fontFamily).toBe(getComputedStyle(part("nol-dialog")).fontFamily);
    });
  });

  it("names every control, reaches each by the keyboard, and stays visible under forced colours and whole at 200% zoom", async () => {
    await createAsync();
    chat.refused.add("photos");
    await ScratchDialogPart.countedAsync();
    await ScratchDialogPart.pickAsync("photos");

    expect(AccessibilityFixture.expectNamed(ScratchDialogPart.element())).toBe(5);
    await AccessibilityFixture.expectKeyboardAsync(ScratchDialogPart.element());
    await AccessibilityFixture.expectVisibleForcedAsync(ScratchDialogPart.element());
    await AccessibilityFixture.expectFitsZoomedAsync(ScratchDialogPart.element(), () => AccessibilityFixture.framesAsync(2),
      ["nol-file-badge", ".nol-teamrun-scratch-path", ".nol-teamrun-scratch-label"]);
  });
});

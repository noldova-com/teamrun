/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { onTestFinished } from "vitest";
import { page } from "vitest/browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ErrorCode, FilesNotPutBack, MethodName, UnusedCheckpoints, UnusedCheckpointsFinishOutcome, UnusedCheckpointsFinishResult,
  UnusedCheckpointsOutcome, UnusedFilesCleanParams, UnusedFilesKind } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { UnusedFilesComponent } from "../../../../src/app/components/unused-files/unused-files.component";
import { ListNotArrayException } from "../../../../src/app/exceptions/list-not-array.exception";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FirstLine } from "../../../fixtures/first-line.fixture";
import { HeldCall } from "../../../fixtures/held-call.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RowInView } from "../../../fixtures/row-in-view.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { ScratchChat } from "../../../fixtures/scratch-chat.fixture";
import { ScratchDialogPart } from "../../../fixtures/scratch-dialog-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("UnusedFilesComponent", () => {
  let context: FakeWindowPartContext;
  let chat: ScratchChat;
  let fixture: ComponentFixture<UnusedFilesComponent>;

  const element = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const read = (selector: string): string | undefined => PartReads.text(element(), selector);
  const rows = (): string[] => [...element().querySelectorAll(".nol-teamrun-unused-row")].map(t =>
    ["title", "place", "size", "used"].map(u => PartReads.text(t, `.nol-teamrun-scratch-chat-${u}`) ?? "-").join(" | "));
  const deleteButton = (index: number): HTMLButtonElement =>
    PartReads.buttonOf([...element().querySelectorAll(".nol-teamrun-scratch-chat-action button")].filter(t => t.textContent?.trim() === "Delete…")[index] ?? null);
  const isDeleting = (index: number): boolean => deleteButton(index).getAttribute("aria-disabled") === "true";
  const confirmDeleteAsync = async (index: number): Promise<ConfirmDialogPart> => {
    deleteButton(index).focus();
    deleteButton(index).click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    return question;
  };
  const actionButton = (index: number = 0): HTMLButtonElement =>
    PartReads.buttonOf([...element().querySelectorAll(".nol-teamrun-scratch-chat-action button")][index] ?? null);
  const settleAsync = async (): Promise<void> => {
    await Wait.until(() => expect(element().querySelector("[aria-disabled=true]")).toBeNull());
    await fixture.whenStable();
  };
  const noteOf = (index: number = 0): string | undefined =>
    PartReads.text(PartReads.one(element(), `.nol-teamrun-unused-row:nth-child(${index + 1})`), ".nol-teamrun-unused-note");
  const createStoppedAsync = async (path: string | null = "/work/trail-site"): Promise<void> => {
    create(() => {
      chat.checkpoints = [new UnusedCheckpoints("p1", path, 212 * ScratchChat.megabyte, true)];
    });
    await Wait.until(() => expect(rows().length).toBe(1));
  };
  const finishAsync = async (result: UnusedCheckpointsFinishResult): Promise<ConfirmDialogPart> => {
    chat.finished = result;
    actionButton().focus();
    actionButton().click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    return question;
  };
  const create = (configure: () => void): void => {
    chat = new ScratchChat();
    context = SampleData.createContext();
    chat.answerOn(context);
    configure();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    fixture = TestBed.createComponent(UnusedFilesComponent);
    fixture.autoDetectChanges();
  };
  const readAll = async (): Promise<void> => {
    await Wait.until(() => expect(context.allParametersOf(MethodName.UnusedCheckpointsList).length).toBeGreaterThan(0));
    await fixture.whenStable();
  };

  afterEach(() => {
    fixture.destroy();
    ChatStoreService.release(context);
  });

  it("shows nothing when every file belongs to a chat", async () => {
    create(() => undefined);
    await readAll();

    expect(chat.unusedReads).toEqual(Object.values(UnusedFilesKind));
    expect(element().textContent?.trim()).toBe("");
  });

  it("shows a row for each kind that holds something, with its size and last change, a row for each folder's checkpoints, and all together", async () => {
    create(() => {
      chat.unused = new Map([
        [UnusedFilesKind.Pages, [ScratchChat.unusedOf("c9", 2048, 2, "2026-03-04T10:00:00")]],
        [UnusedFilesKind.Attachments, [ScratchChat.unusedOf("a.png", 3 * ScratchChat.megabyte, 1, "2026-02-12T10:05:00"),
          ScratchChat.unusedOf("b.png", ScratchChat.megabyte, 1, "2026-03-02T09:12:00"), ScratchChat.unusedOf("c.png", ScratchChat.megabyte, 1, "2026-01-02T09:12:00")]]
      ]);
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/trail-notes", 300 * ScratchChat.megabyte), new UnusedCheckpoints("p2", null, ScratchChat.megabyte)];
    });
    await Wait.until(() => expect(rows().length).toBe(4));

    expect(rows()).toEqual(["Message files | - | 5 MB | Mar 2", "Pages | - | 2 KB | Mar 4", "Checkpoints | /work/trail-notes | 300 MB | -", "Checkpoints | Folder not known | 1 MB | -"]);
    expect(read("h2")).toBe("Files without a chat");
    expect(element().textContent).toContain(Resources.unusedFilesExplanation);
    expect(read(".nol-teamrun-scratch-total")).toBe("5 MB in 5 files, 301 MB in checkpoints");
    expect(element().querySelectorAll(".nol-teamrun-scratch-chat-action button").length).toBe(4);
  });

  it("counts on while it reads, and shows the first ten rows until asked for all", async () => {
    const pages = new HeldCall();
    create(() => {
      chat.holdAsync = name => name === UnusedFilesKind.Pages ? pages.promise : Promise.resolve();
      chat.unused = new Map([[UnusedFilesKind.Scratch, [ScratchChat.unusedOf("c9", 2048, 2)]]]);
      chat.checkpoints = Array.from({ length: 11 }, (_, index) => new UnusedCheckpoints(`p${index}`, `/work/${index}`, 1024));
    });
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("2 KB so far in 2 files"));

    pages.release();
    await Wait.until(() => expect(read(".nol-teamrun-scratch-total")).toBe("2 KB in 2 files, 11 KB in checkpoints"));
    const first = rows().length;
    PartReads.buttonOf(element().querySelector(".nol-teamrun-scratch-show-more")).click();
    await Wait.until(() => expect(rows().length).toBe(12));

    expect(first).toBe(10);
  });

  it("shows a kind's contents, asks with the number of files, moves the chosen ones and goes once nothing is left", async () => {
    create(() => {
      chat.unused = new Map([[UnusedFilesKind.ChatFolders, [ScratchChat.unusedOf("c8", 3 * ScratchChat.megabyte, 40), ScratchChat.unusedOf("c9", ScratchChat.megabyte, 8)]]]);
    });
    await Wait.until(() => expect(rows().length).toBe(1));

    PartReads.buttonOf(element().querySelector(".nol-teamrun-scratch-chat-action button")).click();
    await ScratchDialogPart.countedAsync();
    const listed = ScratchDialogPart.rows();
    const text = ScratchDialogPart.element().textContent;
    ScratchDialogPart.button("scratch-move-all").click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(ScratchDialogPart.read(".nol-teamrun-scratch-empty")).toBe(Resources.scratchEmpty));
    ScratchDialogPart.button("cancel").click();
    await Wait.until(() => expect(rows().length).toBe(0));

    expect(listed).toEqual(["c8 | 3 MB | Mar 2, 9:12 AM", "c9 | 1 MB | Mar 2, 9:12 AM"]);
    expect(text).toContain("Work folders");
    expect(text).toContain(Resources.unusedFilesExplanation);
    expect(question.title).toBe(`Move 48 files to the ${Resources.trashName}?`);
    expect(question.text).toContain(`48 files, 4 MB, go to the ${Resources.trashName}, where you can put them back. They may be all that is left of a chat.`);
    expect(context.allParametersOf(MethodName.UnusedFilesClean).map(t => UnusedFilesCleanParams.fromJson(t)))
      .toEqual([new UnusedFilesCleanParams(UnusedFilesKind.ChatFolders, ["c8", "c9"])]);
  });

  it("deletes a folder's checkpoints for good once the person agrees, and leaves the others", async () => {
    const held = new HeldCall();
    create(() => {
      chat.holdAsync = name => name === "p1" ? held.promise : Promise.resolve();
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/trail-notes", 300 * ScratchChat.megabyte), new UnusedCheckpoints("p2", null, ScratchChat.megabyte)];
    });
    await Wait.until(() => expect(rows().length).toBe(2));

    deleteButton(0).click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);
    const asked = context.allParametersOf(MethodName.UnusedCheckpointsDelete).length;
    await confirmDeleteAsync(0);
    await Wait.until(() => expect(isDeleting(0)).toBe(true));
    const isOtherOff = isDeleting(1);
    deleteButton(0).click();
    const isAskedAgain = ConfirmDialogPart.isOpen;
    held.release();
    await Wait.until(() => expect(rows()).toEqual(["Checkpoints | Folder not known | 1 MB | -"]));

    expect(question.title).toBe("Delete these checkpoints?");
    expect(question.text).toContain("This deletes 300 MB of checkpoints of the folder “trail-notes” for good. You can't go back to earlier versions of these files after that. Your files as they are now don't change.");
    expect(question.confirmLabel).toBe("Delete");
    expect(question.isOpenedOnCancel).toBe(true);
    expect(asked).toBe(0);
    expect(isOtherOff).toBe(false);
    expect(isAskedAgain).toBe(false);
    expect(context.allParametersOf(MethodName.UnusedCheckpointsDelete)).toEqual([{ id: "p1" }]);
    expect(read(".nol-teamrun-unused-notice")).toBeUndefined();
  });

  it("says why checkpoints stay, and nothing about it once a later delete worked", async () => {
    create(() => {
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/trail-notes", 300), new UnusedCheckpoints("p2", null, 200)];
    });
    await Wait.until(() => expect(rows().length).toBe(2));
    const deleteAsync = async (index: number, notice: string | undefined, count: number): Promise<ConfirmDialogPart> => {
      const question = await confirmDeleteAsync(index);
      await Wait.until(() => {
        expect(read(".nol-teamrun-unused-notice")).toBe(notice);
        expect(rows().length).toBe(count);
        expect(element().querySelector("[aria-disabled=true]")).toBeNull();
      });
      return question;
    };

    chat.deleteOutcome = UnusedCheckpointsOutcome.HeldUp;
    await deleteAsync(0, "TeamRun didn't delete the checkpoints of the folder “trail-notes”. It stopped while putting files back, and some of those files may be only in these checkpoints.", 2);
    chat.deleteOutcome = UnusedCheckpointsOutcome.Kept;
    const unknown = await deleteAsync(1, "TeamRun didn't delete these checkpoints. A project or a chat may use them now.", 2);
    chat.deleteOutcome = UnusedCheckpointsOutcome.Deleted;
    await deleteAsync(1, undefined, 1);
    context.refuse(MethodName.UnusedCheckpointsDelete, ErrorCode.Unavailable, "The disk didn't answer.");
    await deleteAsync(0, "The disk didn't answer.", 1);

    expect(unknown.text).toContain("This deletes 200 B of checkpoints for good. You can't go back to earlier versions of these files after that. Your files as they are now don't change.");
    expect(rows()).toEqual(["Checkpoints | /work/trail-notes | 300 B | -"]);
  });

  it("says where a restore stopped, finishes it once the person agrees, and tells on the row how it ended", async () => {
    const held = new HeldCall();
    create(() => {
      chat.holdAsync = name => name === "p1" ? held.promise : Promise.resolve();
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/trail-site", 300, true), new UnusedCheckpoints("p2", "/work/old-trail-site", 200)];
    });
    await Wait.until(() => expect(rows().length).toBe(2));
    const before = [noteOf(0), noteOf(1), actionButton(0).textContent?.trim(), actionButton(1).textContent?.trim()];

    const question = await finishAsync(new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Finished));
    await Wait.until(() => expect(actionButton(0).getAttribute("aria-disabled")).toBe("true"));
    actionButton(0).click();
    const isAskedAgain = ConfirmDialogPart.isOpen;
    held.release();
    await settleAsync();

    expect(before).toEqual(["TeamRun stopped while putting files back here", undefined, "Finish…", "Delete…"]);
    expect([question.title, question.confirmLabel, question.otherLabel, question.isOpenedOnCancel])
      .toEqual(["Finish putting files back?", "Finish", undefined, true]);
    expect(question.text).toContain("TeamRun stopped while putting files back in the folder “trail-site”. Some files there may be missing or old. TeamRun can put back the rest now. If it can't, it undoes what it had started. Files you changed since then stay as they are.");
    expect(isAskedAgain).toBe(false);
    expect(context.allParametersOf(MethodName.UnusedCheckpointsFinish)).toEqual([{ id: "p1" }]);
    expect([noteOf(0), noteOf(1)]).toEqual(["All files are put back. You can delete these checkpoints now.", undefined]);
    expect(actionButton(0).textContent?.trim()).toBe("Delete…");
    expect(document.activeElement).toBe(actionButton(0));
  });

  it("tells an undone restore, one that ended meanwhile, a folder in use again and a busy one apart", async () => {
    await createStoppedAsync();
    await finishAsync(new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Kept));
    await settleAsync();
    const kept = [read(".nol-teamrun-unused-notice"), noteOf()];
    context.refuse(MethodName.UnusedCheckpointsFinish, ErrorCode.Conflict, "A reply is still running in /work/trail-site.");
    await finishAsync(chat.finished);
    await settleAsync();
    const busy = read(".nol-teamrun-unused-notice");
    chat.answerOn(context);
    await finishAsync(new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.NotStopped));
    await settleAsync();
    const ended = [read(".nol-teamrun-unused-notice"), noteOf(), actionButton().textContent?.trim()];
    fixture.destroy();
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
    await createStoppedAsync();
    await finishAsync(new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Undone, [], [new FilesNotPutBack("Files not put back", ["menu.html"])]));
    await settleAsync();

    expect(kept).toEqual(["TeamRun didn't finish putting files back in the folder “trail-site”. A project or a chat may use it now.",
      Resources.unusedRestoreStopped]);
    expect(busy).toBe("A reply is still running in /work/trail-site.");
    expect(ended).toEqual([undefined, undefined, "Delete…"]);
    expect(noteOf()).toBe("TeamRun couldn't put back all files, so it undid what it had started. Another version of menu.html is in the folder “Files not put back”. You can delete these checkpoints now.");
    expect(ConfirmDialogPart.isOpen).toBe(false);
  });

  it("says why it couldn't finish, tries again, and deletes anyway only after a second question", async () => {
    await createStoppedAsync();
    chat.notPutBack = [new FilesNotPutBack("Files not put back", ["menu.html", "images/map.png"])];

    await finishAsync(new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Blocked, ["menu.html", "images/map.png"]));
    const blocked = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    const again = await ConfirmDialogPart.openedAsync();
    ConfirmDialogPart.answerOther();
    await Wait.until(() => expect(PartReads.text(document, ".nol-dialog-title")).toBe(Resources.unusedGiveUpTitle));
    const question = await ConfirmDialogPart.openedAsync();
    const deletedBefore = context.allParametersOf(MethodName.UnusedCheckpointsDelete).length;
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(rows()).toEqual([]));

    expect([blocked.title, blocked.confirmLabel, blocked.otherLabel, blocked.isOpenedOnCancel])
      .toEqual(["TeamRun couldn't finish", "Try again", "Delete anyway…", true]);
    expect(again.text).toBe(blocked.text);
    expect([question.confirmLabel, question.otherLabel, question.isOpenedOnCancel]).toEqual(["Delete", undefined, true]);
    expect(context.allParametersOf(MethodName.UnusedCheckpointsFinish).length).toBe(2);
    expect(deletedBefore).toBe(0);
    expect(context.allParametersOf(MethodName.UnusedCheckpointsDelete)).toEqual([{ id: "p1", givesUpRestore: true }]);
    expect(read(".nol-teamrun-unused-status")).toBe("Checkpoints deleted. Other versions of menu.html and images/map.png are in the folder “Files not put back”.");
  });

  it("offers to delete anyway after an error too, and says what helps when a program uses a file it had moved aside", async () => {
    await createStoppedAsync();
    context.refuse(MethodName.UnusedCheckpointsFinish, ErrorCode.Internal, "The disk didn't answer.");
    await finishAsync(chat.finished);
    const failed = await ConfirmDialogPart.openedAsync();
    const noticed = read(".nol-teamrun-unused-notice");
    chat.deleteOutcome = UnusedCheckpointsOutcome.HeldUp;
    ConfirmDialogPart.answerOther();
    await Wait.until(() => expect(PartReads.text(document, ".nol-dialog-title")).toBe(Resources.unusedGiveUpTitle));
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await settleAsync();

    expect([failed.title, failed.confirmLabel, failed.otherLabel]).toEqual(["TeamRun couldn't finish", "Try again", "Delete anyway…"]);
    expect(failed.text).toContain("The disk didn't answer.");
    expect(noticed).toBeUndefined();
    expect(question.text).toContain("The folder “trail-site” stays as it is now, with only some files put back.");
    expect(context.allParametersOf(MethodName.UnusedCheckpointsDelete)).toEqual([{ id: "p1", givesUpRestore: true }]);
    expect(read(".nol-teamrun-unused-notice")).toBe("TeamRun didn't delete the checkpoints of the folder “trail-site”. It can't move the files it had put aside there. Close the programs that use them. Then try again.");
  });

  it("names the folders that may still hold what was moved aside, once checkpoints with notes it can't read are deleted", async () => {
    const texts: (string | undefined)[] = [];
    for (const leftFolders of [[".~0123456789abcdef"], [".~0123456789abcdef", ".~fedcba9876543210"]]) {
      await createStoppedAsync();
      chat.leftFolders = leftFolders;
      await finishAsync(new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Unreadable));
      await ConfirmDialogPart.openedAsync();
      ConfirmDialogPart.answerOther();
      await Wait.until(() => expect(PartReads.text(document, ".nol-dialog-title")).toBe(Resources.unusedGiveUpTitle));
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect(rows()).toEqual([]));
      texts.push(read(".nol-teamrun-unused-status"));
      fixture.destroy();
      ChatStoreService.release(context);
      TestBed.resetTestingModule();
    }

    expect(texts).toEqual(["Checkpoints deleted. TeamRun had moved some of your files aside. They may still be in the folder “.~0123456789abcdef”.",
      "Checkpoints deleted. TeamRun had moved some of your files aside. They may still be in the folders “.~0123456789abcdef” and “.~fedcba9876543210”."]);
  });

  it("offers only to delete when it can't read its notes, and asks nothing once the page is left", async () => {
    await createStoppedAsync(null);
    await finishAsync(new UnusedCheckpointsFinishResult(UnusedCheckpointsFinishOutcome.Unreadable));
    const unreadable = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);
    const held = new HeldCall();
    chat.holdAsync = () => held.promise;
    await finishAsync(chat.finished);
    fixture.destroy();
    held.release();
    await held.promise;
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    expect([unreadable.confirmLabel, unreadable.otherLabel]).toEqual([undefined, "Delete anyway…"]);
    expect(unreadable.text).toContain("TeamRun can't read its notes about this folder, so it can't finish.");
    expect(ConfirmDialogPart.isOpen).toBe(false);
    expect(context.allParametersOf(MethodName.UnusedCheckpointsDelete)).toEqual([]);
  });

  it("keeps the focus on a row's button while its checkpoints are deleted, then moves it to the next row's, and says when none is left", async () => {
    const held = new HeldCall();
    let emptied = 0;
    create(() => {
      chat.holdAsync = name => name === "p2" ? held.promise : Promise.resolve();
      chat.checkpoints = ["p1", "p2", "p3"].map(t => new UnusedCheckpoints(t, `/work/${t}`, 1024));
    });
    fixture.componentInstance.emptied.subscribe(() => emptied++);
    await Wait.until(() => expect(rows().length).toBe(3));
    const focused = (): string | null | undefined => document.activeElement?.getAttribute("aria-label");

    await confirmDeleteAsync(1);
    await Wait.until(() => expect(isDeleting(1)).toBe(true));
    const during = focused();
    held.release();
    await Wait.until(() => expect(rows().length).toBe(2));
    await Wait.until(() => expect(focused()).toBe("Delete… Checkpoints /work/p3"));
    await confirmDeleteAsync(1);
    await Wait.until(() => expect(focused()).toBe("Delete… Checkpoints /work/p1"));
    const emptiedBefore = emptied;
    await confirmDeleteAsync(0);
    await Wait.until(() => expect(emptied).toBe(1));

    expect(during).toBe("Delete… Checkpoints /work/p2");
    expect(emptiedBefore).toBe(0);
    expect(rows()).toEqual([]);
  });

  it("deletes two folders' checkpoints at once and never lists again what an earlier read still had", async () => {
    const first = new HeldCall();
    const second = new HeldCall();
    const read = new HeldCall();
    create(() => {
      chat.holdAsync = name => name === "p1" ? first.promise : name === "p2" ? second.promise : Promise.resolve();
      chat.checkpoints = ["p1", "p2", "p3"].map(t => new UnusedCheckpoints(t, `/work/${t}`, 1024));
    });
    await Wait.until(() => expect(rows().length).toBe(3));

    await confirmDeleteAsync(0);
    await confirmDeleteAsync(1);
    await Wait.until(() => expect([0, 1, 2].map(isDeleting)).toEqual([true, true, false]));
    const stale = chat.checkpoints.slice(1).map(t => t.toJson());
    const reads = context.allParametersOf(MethodName.UnusedCheckpointsList).length;
    context.answer(MethodName.UnusedCheckpointsList, async () => {
      await read.promise;
      return stale;
    });
    first.release();
    await Wait.until(() => expect(context.allParametersOf(MethodName.UnusedCheckpointsList).length).toBe(reads + 1));
    const isSecondOff = isDeleting(0);
    context.answer(MethodName.UnusedCheckpointsList, () => chat.checkpoints.map(t => t.toJson()));
    second.release();
    await Wait.until(() => expect(rows()).toEqual(["Checkpoints | /work/p3 | 1 KB | -"]));
    read.release();
    await read.promise;
    await fixture.whenStable();

    expect(isSecondOff).toBe(true);
    expect(rows()).toEqual(["Checkpoints | /work/p3 | 1 KB | -"]);
  });

  it("keeps the kinds it could read when another can't be, says why, and reads again when asked", async () => {
    create(() => {
      chat.unused = new Map([[UnusedFilesKind.Pages, [ScratchChat.unusedOf("c9", 2048, 1)]]]);
      context.refuse(MethodName.UnusedCheckpointsList, ErrorCode.Unavailable, "The disk didn't answer.");
    });
    await Wait.until(() => expect(read(".nol-teamrun-error-text")).toBe("The disk didn't answer."));
    const during = rows();
    context.answer(MethodName.UnusedCheckpointsList, () => "none");
    PartReads.buttonOf(element().querySelector(".nol-teamrun-retry-read")).click();
    await Wait.until(() => expect(read(".nol-teamrun-error-text")).toBe(new ListNotArrayException("string").message));
    context.answer(MethodName.UnusedCheckpointsList, () => []);
    PartReads.buttonOf(element().querySelector(".nol-teamrun-retry-read")).click();
    await Wait.until(() => expect(read(".nol-teamrun-error-text")).toBeUndefined());

    expect(during).toEqual(["Pages | - | 2 KB | Mar 2"]);
  });

  it("reads nothing more once the page closes", async () => {
    const first = new HeldCall();
    create(() => {
      chat.holdAsync = () => first.promise;
    });
    await Wait.until(() => expect(chat.unusedReads.length).toBe(1));

    fixture.destroy();
    first.release();
    await Promise.resolve();

    expect(chat.unusedReads).toEqual([UnusedFilesKind.Attachments]);
    expect(context.allParametersOf(MethodName.UnusedCheckpointsList)).toEqual([]);
  });

  describe("in Settings' page", () => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };

    afterEach(async () => {
      AppearanceFixture.reset();
      await page.viewport(viewport.width, viewport.height);
    });

    for (const mode of [ThemeMode.Light, ThemeMode.Dark])
      for (const width of [1100, 420])
        it(`stands every part of a row on its first line in a ${width}px window (${mode})`, async () => {
          await page.viewport(width, 700);
          AppearanceFixture.apply(DefaultTheme.theme, mode);
          create(() => {
            chat.checkpoints = [new UnusedCheckpoints("p1", "/home/ada/work/old-trail-site", 1024)];
          });
          await readAll();

          const row = PartReads.one(element(), ".nol-teamrun-unused-row");
          expect(PartReads.text(row, ".nol-teamrun-scratch-chat-place")).toBe("/home/ada/work/old-trail-site");
          RowInView.expect(element(), row, ".nol-teamrun-scratch-chat-title", ".nol-teamrun-scratch-chat-facts", 1);
          FirstLine.expectButtonOn(row, ".nol-teamrun-scratch-chat-title", ".nol-button-label");
        });

    it("keeps every row's words and buttons in view as the page narrows to Settings' least width and widens again", async () => {
      AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
      onTestFinished(() => TimeFormatService.release(context));
      create(() => {
        TimeFormatService.register(context);
        context.changeSetting(Resources.dateTimeFormatSetting, "'Pacific time (LosAngelesCaliforniaUnitedStates): 'MMMM d, yyyy HH:mm");
        chat.unused = new Map([[UnusedFilesKind.Pages, [ScratchChat.unusedOf("c9", 2048, 2, "2026-03-04T10:00:00")]]]);
        chat.checkpoints = [new UnusedCheckpoints("p1", "/home/ada/work/old-trail-site", 1024)];
      });
      await readAll();
      expect(rows()).toHaveLength(2);
      expect(rows()[0]).toContain("Pacific time (LosAngelesCaliforniaUnitedStates): March 4");

      await RowInView.expectResizedAsync(element(), () => [...element().querySelectorAll(".nol-teamrun-unused-row")],
        ".nol-teamrun-scratch-chat-title", ".nol-teamrun-scratch-chat-facts", [1, 1]);
    });
  });
});

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { ErrorCode, MethodName, UnusedCheckpoints, UnusedCheckpointsOutcome, UnusedFilesCleanParams, UnusedFilesKind } from "@noldova/teamrun.protocol";

import { UnusedFilesComponent } from "../../../../src/app/components/unused-files/unused-files.component";
import { ListNotArrayException } from "../../../../src/app/exceptions/list-not-array.exception";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { ConfirmDialogPart } from "../../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { HeldCall } from "../../../fixtures/held-call.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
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
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/shop", 300 * ScratchChat.megabyte), new UnusedCheckpoints("p2", null, ScratchChat.megabyte)];
    });
    await Wait.until(() => expect(rows().length).toBe(4));

    expect(rows()).toEqual(["Message files | - | 5 MB | Mar 2", "Pages | - | 2 KB | Mar 4", "Checkpoints | /work/shop | 300 MB | ", "Checkpoints | Folder not known | 1 MB | "]);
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
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/shop", 300 * ScratchChat.megabyte), new UnusedCheckpoints("p2", null, ScratchChat.megabyte)];
    });
    await Wait.until(() => expect(rows().length).toBe(2));

    deleteButton(0).click();
    const question = await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(false);
    const asked = context.allParametersOf(MethodName.UnusedCheckpointsDelete).length;
    deleteButton(0).click();
    await ConfirmDialogPart.openedAsync();
    await ConfirmDialogPart.answerAsync(true);
    await Wait.until(() => expect(deleteButton(0).disabled).toBe(true));
    const isOtherOff = deleteButton(1).disabled;
    held.release();
    await Wait.until(() => expect(rows()).toEqual(["Checkpoints | Folder not known | 1 MB | "]));

    expect(question.title).toBe("Delete these checkpoints?");
    expect(question.text).toContain("The checkpoints of shop, 300 MB, are deleted for good. Nothing in the project's folder changes.");
    expect(question.confirmLabel).toBe("Delete");
    expect(question.isOpenedOnCancel).toBe(true);
    expect(asked).toBe(0);
    expect(isOtherOff).toBe(false);
    expect(context.allParametersOf(MethodName.UnusedCheckpointsDelete)).toEqual([{ id: "p1" }]);
    expect(read(".nol-teamrun-unused-notice")).toBeUndefined();
  });

  it("says why checkpoints stay, and nothing about it once a later delete worked", async () => {
    create(() => {
      chat.checkpoints = [new UnusedCheckpoints("p1", "/work/shop", 300), new UnusedCheckpoints("p2", null, 200)];
    });
    await Wait.until(() => expect(rows().length).toBe(2));
    const deleteAsync = async (index: number): Promise<string | undefined> => {
      deleteButton(index).click();
      await ConfirmDialogPart.openedAsync();
      await ConfirmDialogPart.answerAsync(true);
      await Wait.until(() => expect([...element().querySelectorAll<HTMLButtonElement>("button")].some(t => t.disabled)).toBe(false));
      return read(".nol-teamrun-unused-notice");
    };

    chat.deleteOutcome = UnusedCheckpointsOutcome.HeldUp;
    const heldUp = await deleteAsync(0);
    chat.deleteOutcome = UnusedCheckpointsOutcome.Kept;
    const kept = await deleteAsync(1);
    const during = rows().length;
    chat.deleteOutcome = UnusedCheckpointsOutcome.Deleted;
    const deleted = await deleteAsync(1);
    context.refuse(MethodName.UnusedCheckpointsDelete, ErrorCode.Unavailable, "The disk didn't answer.");
    const failed = await deleteAsync(0);

    expect(heldUp).toBe("TeamRun didn't delete the checkpoints of shop. Restoring files in this project stopped partway, and TeamRun still needs them to finish.");
    expect(kept).toBe("TeamRun didn't delete the checkpoints of an unknown folder, because a project or a chat may use them now.");
    expect(during).toBe(2);
    expect(deleted).toBeUndefined();
    expect(failed).toBe("The disk didn't answer.");
    expect(rows()).toEqual(["Checkpoints | /work/shop | 300 B | "]);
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
});

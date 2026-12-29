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
import { ErrorCode, EventName, MethodName, PrivateFolder, PrivateFoldersParams, PrivateFoldersPayload } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { PrivateFoldersPageComponent } from "../../../../src/app/components/private-folders-page/private-folders-page.component";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("PrivateFoldersPageComponent", () => {
  const photos = "/home/sam/Pictures/family-photos";
  const tax = "/home/sam/Documents/tax-2026";
  const folderOf = (path: string): PrivateFolder => new PrivateFolder(path, path, [path]);
  const linked = new PrivateFolder("/home/sam/notes", "/home/sam/Documents/notes", ["/home/sam/notes", "/home/sam/Documents/notes"]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<PrivateFoldersPageComponent>;
  let list: PrivateFoldersPayload;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const textOf = (part: Element): string => (part.textContent ?? "").trim().replaceAll(/\s+/gu, " ");
  const texts = (selector: string): string[] => [...element().querySelectorAll(selector)].map(textOf);
  const button = (name: string): HTMLButtonElement => Required.of([...element().querySelectorAll("button")].find(t => textOf(t) === name));
  const createAsync = async (): Promise<void> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(PrivateFoldersPageComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(element().querySelectorAll("button").length).toBeGreaterThan(0));
  };

  beforeEach(() => {
    list = new PrivateFoldersPayload(true, [folderOf(photos), folderOf(tax)]);
    context = SampleData.createContext().answer(MethodName.PrivateFolderList, () => list.toJson());
  });

  afterEach(() => {
    fixture.destroy();
    AppearanceFixture.reset();
  });

  it("says what the list is for and that it is no lock, and lists each folder by name and path", async () => {
    await createAsync();

    expect(texts("li .folder")).toEqual([`family-photos${photos}`, `tax-2026${tax}`]);
    expect(texts("p")[0]).toBe("TeamRun never offers work in these folders for a check by another teammate. "
      + "This is no lock: your teammates can still open these folders.");
    expect(texts("p").at(-1)).toBe("This list is a file on your computer. Programs you run, and teammates with full access, can change it. "
      + "If a folder leaves it without your click, it stays private here until you answer.");
    expect([...element().querySelectorAll(".remove")].map(t => t.getAttribute("aria-label"))).toEqual(["Remove family-photos", "Remove tax-2026"]);
    expect([...element().querySelectorAll(".remove")].map(t => element().querySelector(`[id="${t.getAttribute("aria-describedby")}"]`)?.textContent))
      .toEqual([photos, tax]);
    expect(element().querySelector(".question")).toBeNull();
    AccessibilityFixture.expectNamed(element());
  });

  it("removes a folder once however often it is pressed, and keeps the keyboard on the page", async () => {
    const removing = new DeferredResponse();
    context.answer(MethodName.PrivateFolderRemove, () => removing.promise);
    await createAsync();
    const remove = Required.of(element().querySelector<HTMLButtonElement>(".remove"));
    remove.focus();
    await userEvent.keyboard("{Enter}{Enter}");
    remove.click();
    list = new PrivateFoldersPayload(true, [folderOf(tax)]);
    removing.resolve(null);

    await Wait.until(() => expect(texts("li .folder")).toEqual([`tax-2026${tax}`]));
    await Wait.until(() => expect(document.activeElement).toBe(button("Add a folder…")));
    expect(context.allParametersOf(MethodName.PrivateFolderRemove)).toEqual([folderOf(photos).toJson()]);
  });

  it("adds the folder the person chooses, and nothing when they choose none", async () => {
    list = new PrivateFoldersPayload(true);
    context.answer(MethodName.PrivateFolderKeep, () => null);
    await createAsync();
    expect(texts("p")).toContain("No folder is on the list.");
    button("Add a folder…").click();
    await Wait.until(() => expect(context.folderChoices).toBe(1));
    await Wait.until(() => expect(button("Add a folder…").getAttribute("aria-disabled")).toBe("false"));
    expect(context.count(MethodName.PrivateFolderKeep)).toBe(0);

    context.chosenFolder = photos;
    list = new PrivateFoldersPayload(true, [folderOf(photos)]);
    button("Add a folder…").click();

    await Wait.until(() => expect(texts("li .folder")).toEqual([`family-photos${photos}`]));
    expect(context.allParametersOf(MethodName.PrivateFolderKeep)).toEqual([new PrivateFoldersParams([photos]).toJson()]);
  });

  it.each([
    { name: "Keep private", method: MethodName.PrivateFolderKeep, sent: new PrivateFoldersParams([tax, tax]).toJson() },
    { name: "No longer private", method: MethodName.PrivateFolderFree, sent: folderOf(tax).toJson() }
  ])("asks about a folder that left the list without a click, and answers with $name", async ({ name, method, sent }) => {
    list = new PrivateFoldersPayload(true, [folderOf(photos)], [folderOf(tax)]);
    context.answer(method, () => null);
    await createAsync();
    expect(texts(".question p")).toEqual(["This folder was private. Is that no longer so?", `tax-2026 ${tax}`,
      "It was taken off the list, but not by a click in one of your apps."]);
    expect(element().querySelector(".question")?.getAttribute("aria-label")).toBe("Is tax-2026 still private?");

    list = new PrivateFoldersPayload(true, [folderOf(photos)]);
    button(name).click();

    await Wait.until(() => expect(element().querySelector(".question")).toBeNull());
    expect(context.allParametersOf(method)).toEqual([sent]);
  });

  it("says where a folder really is when its path leads elsewhere, and sends all of what it shows", async () => {
    const asked = new PrivateFolder("/home/sam/bills", "/home/sam/Documents/bills", ["/home/sam/bills", "/home/sam/Documents/bills"]);
    list = new PrivateFoldersPayload(true, [linked, folderOf(tax)], [asked]);
    context.answer(MethodName.PrivateFolderRemove, () => null).answer(MethodName.PrivateFolderKeep, () => null);
    await createAsync();
    expect(texts("li .folder")).toEqual(["notes/home/sam/notesLeads to /home/sam/Documents/notes", `tax-2026${tax}`]);
    expect(texts(".question p").slice(1, 3)).toEqual(["bills /home/sam/bills", "Leads to /home/sam/Documents/bills"]);

    list = new PrivateFoldersPayload(true, [linked, folderOf(tax)]);
    button("Keep private").click();
    await Wait.until(() => expect(element().querySelector(".question")).toBeNull());
    await Wait.until(() => expect(button("Add a folder…").getAttribute("aria-disabled")).toBe("false"));
    Required.of(element().querySelector<HTMLButtonElement>(".remove")).click();

    await Wait.until(() => expect(context.allParametersOf(MethodName.PrivateFolderRemove)).toEqual([linked.toJson()]));
    expect(context.allParametersOf(MethodName.PrivateFolderKeep)).toEqual([new PrivateFoldersParams([...asked.entries, asked.place]).toJson()]);
  });

  it("says why a change failed beside the list as it is now, until the next change", async () => {
    context.refuse(MethodName.PrivateFolderRemove, ErrorCode.Conflict, "This folder or the list changed meanwhile. Please look at the list again.");
    await createAsync();
    list = new PrivateFoldersPayload(true, [folderOf(tax)]);
    Required.of(element().querySelector<HTMLButtonElement>(".remove")).click();
    await Wait.until(() => expect(texts("li .folder")).toEqual([`tax-2026${tax}`]));
    expect(texts("[role='alert']")).toEqual(["This folder or the list changed meanwhile. Please look at the list again."]);

    button("Add a folder…").click();
    await Wait.until(() => expect(texts("[role='alert']")).toEqual([]));
  });

  it("changes nothing in a list it can't read, says so, and reads it again", async () => {
    list = new PrivateFoldersPayload(false);
    await createAsync();
    expect(texts("[role='alert']")).toEqual(["TeamRun can't read the list, so every folder counts as private, and nothing here changes the list."]);
    expect(texts("button")).toEqual(["Try again"]);

    list = new PrivateFoldersPayload(true, [folderOf(tax)]);
    button("Try again").click();
    await Wait.until(() => expect(texts("li .folder")).toEqual([`tax-2026${tax}`]));
    expect(texts("[role='alert']")).toEqual([]);
  });

  it("keeps the keyboard on the page when the list can't be read after a change, and drops the old problem once it can", async () => {
    context.fail(MethodName.PrivateFolderRemove, "TeamRun doesn't change it.");
    await createAsync();
    list = new PrivateFoldersPayload(false);
    Required.of(element().querySelector<HTMLButtonElement>(".remove")).focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(document.activeElement?.textContent?.trim()).toBe("Try again"));
    expect(texts("[role='alert']")).toHaveLength(2);

    list = new PrivateFoldersPayload(true, [folderOf(tax)]);
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(document.activeElement?.textContent?.trim()).toBe("Add a folder…"));
    expect(texts("[role='alert']")).toEqual([]);
  });

  it("says why it got no list, and forgets that once it has one", async () => {
    context.fail(MethodName.PrivateFolderList, "The runtime is restarting.");
    await createAsync();
    expect([texts("[role='alert']"), texts("button")]).toEqual([["The runtime is restarting."], ["Try again"]]);

    context.answer(MethodName.PrivateFolderList, () => list.toJson());
    button("Try again").click();
    await Wait.until(() => expect(texts("li .folder")).toHaveLength(2));
    expect([texts("[role='alert']"), texts("button").includes("Try again")]).toEqual([[], false]);
  });

  it("reads the list again when the window comes to the front or the runtime starts again, and shows only the newest answer", async () => {
    await createAsync();
    const [late, failing] = [new DeferredResponse(), new DeferredResponse()];
    context.answer(MethodName.PrivateFolderList, () => late.promise);
    window.dispatchEvent(new Event("focus"));
    context.answer(MethodName.PrivateFolderList, () => failing.promise);
    window.dispatchEvent(new Event("focus"));
    context.answer(MethodName.PrivateFolderList, () => new PrivateFoldersPayload(true, [folderOf(tax)]).toJson());
    context.emit(EventName.StateResyncRequested, null);
    await Wait.until(() => expect(texts("li .folder")).toEqual([`tax-2026${tax}`]));

    late.resolve(new PrivateFoldersPayload(true, [folderOf(photos)]).toJson());
    failing.reject(new Error("The runtime is restarting."));
    await late.promise;
    await fixture.whenStable();

    expect([texts("li .folder"), texts("[role='alert']")]).toEqual([[`tax-2026${tax}`], []]);
  });

  it("ends quietly when the page closes while a change still runs", async () => {
    const removing = new DeferredResponse();
    context.answer(MethodName.PrivateFolderRemove, () => removing.promise);
    await createAsync();
    Required.of(element().querySelector<HTMLButtonElement>(".remove")).click();
    fixture.destroy();
    const before = context.count(MethodName.PrivateFolderList);
    window.dispatchEvent(new Event("focus"));
    expect(context.count(MethodName.PrivateFolderList)).toBe(before);
    removing.resolve(null);

    await Wait.until(() => expect(context.count(MethodName.PrivateFolderList)).toBe(before + 1));
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("cuts nothing at 15 rem in the %s theme and ends each button at the page's edge", async mode => {
    AppearanceFixture.apply(DefaultTheme.theme, mode);
    list = new PrivateFoldersPayload(true, [folderOf(photos), linked], [folderOf("/home/sam/health")]);
    await createAsync();
    element().style.width = "15rem";
    await fixture.whenStable();

    expect([AccessibilityFixture.clipped(element()), AccessibilityFixture.overlapping(element())]).toEqual([[], []]);
    const page = element().getBoundingClientRect();
    for (const row of element().querySelectorAll("li")) {
      const [folder, remove] = [Required.of(row.querySelector(".folder")), Required.of(row.querySelector(".remove"))].map(t => t.getBoundingClientRect());
      expect([folder?.left, remove?.right]).toEqual([page.left, page.right]);
    }
  });

  it("shows every control in forced colors and reaches each by keyboard", async () => {
    list = new PrivateFoldersPayload(true, [folderOf(photos)], [folderOf(tax)]);
    await createAsync();

    expect(await AccessibilityFixture.expectVisibleForcedAsync(element())).toBeGreaterThan(0);
    expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
  });
});

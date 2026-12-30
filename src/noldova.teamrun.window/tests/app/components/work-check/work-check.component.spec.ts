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
import {
  CheckCandidate, EventName, MethodName, PrivateFolder, WorkCheck, WorkCheckAcceptParams, WorkCheckChanges, WorkCheckOptions,
  WorkCheckSendBackParams, WorkChecksPayload, WorkCheckStartParams, WorkCheckState
} from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { WorkCheckComponent } from "../../../../src/app/components/work-check/work-check.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { WorkCheckStoreService } from "../../../../src/app/services/work-check-store.service";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("WorkCheckComponent", () => {
  const checker = SampleData.teammate;
  const done = new WorkCheck("c1", "m1", checker.id, checker.name, "Codex", "Ada", WorkCheckState.Done, SampleData.timestamp);
  const ada = new CheckCandidate(checker.id, checker.name, "Codex", false, "p1", null);
  const ben = new CheckCandidate("ben", "Ben", "Claude Code", true, "p2", "large");
  const options = new WorkCheckOptions("m1", null, [ada, ben], ["npm run build", "npm test"], "k1", false);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<WorkCheckComponent>;
  let box: HTMLElement | null = null;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const menu = (): HTMLElement | null => document.querySelector("nol-menu");
  const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>("nol-menu [nol-menu-item]")];
  const row = (name: string): HTMLElement => Required.of(rows().find(t => t.textContent?.includes(name)));
  const button = (name: string): HTMLButtonElement | undefined => [...element().querySelectorAll("button")]
    .find(t => t.textContent?.trim() === name && t.checkVisibility({ visibilityProperty: true }));
  const press = async (name: string): Promise<void> => {
    Required.of(button(name)).click();
    await fixture.whenStable();
  };
  const createAsync = async (checks: readonly WorkCheck[], isOffered: boolean = true): Promise<void> => {
    context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", checks, isOffered).toJson());
    const store = new ChatStoreService(context);
    await store.initialize();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ChatStoreService, useValue: store }] });
    fixture = TestBed.createComponent(WorkCheckComponent);
    fixture.componentRef.setInput("chatId", "c1");
    fixture.componentRef.setInput("messageId", "m1");
    fixture.componentRef.setInput("writer", "Ada");
    fixture.autoDetectChanges();
    await Wait.until(() => expect(WorkCheckStoreService.of(context).chats().has("c1")).toBe(true));
    await fixture.whenStable();
  };
  const answerChanges = (files: readonly string[]): FakeWindowPartContext =>
    context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", done.at, files, "k1").toJson());
  const sightAsync = (isInView: boolean): Promise<void> => new Promise(resolve => {
    const sight = new IntersectionObserver(entries => {
      if (entries.at(-1)?.isIntersecting !== isInView)
        return;
      sight.disconnect();
      requestAnimationFrame(() => resolve());
    });
    sight.observe(element());
  });
  const scrollableAsync = async (): Promise<HTMLElement> => {
    const [scrolled, space] = [document.createElement("div"), document.createElement("div")];
    box = scrolled;
    scrolled.style.cssText = "height: 200px; overflow: auto;";
    space.style.height = "3000px";
    Required.of(element().parentElement).append(scrolled);
    scrolled.append(space, element());
    await sightAsync(false);
    return scrolled;
  };
  const openAsync = async (name: string = "Have it checked"): Promise<void> => {
    await press(name);
    await Wait.until(() => expect(rows().length).toBeGreaterThan(0));
  };

  beforeEach(() => {
    context = SampleData.createContext().answer(MethodName.WorkCheckRead, () => options.toJson());
    for (const method of [MethodName.WorkCheckStart, MethodName.WorkCheckStop, MethodName.WorkCheckAccept, MethodName.WorkCheckSendBack])
      context.answer(method, () => null);
  });

  afterEach(() => {
    fixture.destroy();
    box?.remove();
    box = null;
    WorkCheckStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows nothing where no check is offered, and still the check there was", async () => {
    answerChanges(["a.ts"]);
    await createAsync([], false);
    expect([element().textContent?.trim(), getComputedStyle(element()).display]).toEqual(["", "none"]);

    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [done], false).toJson());
    await Wait.until(() => expect(element().textContent).toContain("1 file changed since"));
    expect(button("Check again")).toBeUndefined();
  });

  it("names who can check, in the runtime's order, with the exact commands unticked, and starts what was chosen", async () => {
    await createAsync([]);
    await openAsync();

    const text = (menu()?.textContent ?? "").replaceAll(/\s+/gu, " ");
    expect(rows().map(t => t.textContent?.includes(checker.name) === true ? checker.name : t.textContent?.includes("Ben") === true ? "Ben" : "Build and test"))
      .toEqual([checker.name, "Ben", "Build and test"]);
    for (const part of ["Claude Code, as Ada", "npm run build, npm test",
      "It may look at other files in this folder, but not at files that usually hold secrets.",
      "Ada fixes or answers what it finds, once."])
      expect(text).toContain(part);
    expect(row("Build and test").getAttribute("aria-checked")).toBe("false");
    AccessibilityFixture.expectNamed(Required.of(menu()));

    row("Build and test").click();
    await Wait.until(() => expect(row("Build and test").getAttribute("aria-checked")).toBe("true"));
    row("Ben").click();
    await Wait.until(() => expect(context.allParametersOf(MethodName.WorkCheckStart)).toEqual([new WorkCheckStartParams("m1", ben, true, "k1").toJson()]));
    expect(menu()).toBeNull();
  });

  it("works by keyboard alone, from the button through the box to the start", async () => {
    await createAsync([]);
    button("Have it checked")?.focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(rows()).toHaveLength(3));
    await Wait.until(() => expect(menu()?.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard("{End} ");
    await Wait.until(() => expect(row("Build and test").getAttribute("aria-checked")).toBe("true"));
    await userEvent.keyboard("{Home}{Enter}");

    await Wait.until(() => expect(context.allParametersOf(MethodName.WorkCheckStart))
      .toEqual([new WorkCheckStartParams("m1", ada, true, "k1").toJson()]));
  });

  it.each([
    { given: new WorkCheckOptions("m1", "This folder is private.", [], [], "", false), said: "This folder is private." },
    { given: new WorkCheckOptions("m1", "Nobody can check it now.", [], [], "", false), said: "Nobody can check it now." }
  ])("says $said", async ({ given, said }) => {
    context.answer(MethodName.WorkCheckRead, () => given.toJson());
    await createAsync([]);
    await press("Have it checked");

    await Wait.until(() => expect(menu()?.textContent).toContain(said));
    expect(rows()).toEqual([]);
  });

  describe("with folders that left the list without a click", () => {
    const site = new PrivateFolder("/work/site", "/disk/site", ["/work/site"]);
    const asked = new WorkCheckOptions("m1", "These folders were private.", [], [], "", false,
      [new PrivateFolder("/work/shop", "/work/shop", ["/work/shop"]), site]);
    const answerAsync = async (index: number): Promise<void> => {
      await createAsync([]);
      Required.of(button("Have it checked")).focus();
      await openAsync();
      Required.of(rows()[index]).click();
      await Wait.until(() => expect(menu()).toBeNull());
    };

    beforeEach(() => {
      context.answer(MethodName.WorkCheckRead, () => asked.toJson());
      context.answer(MethodName.PrivateFolderKeep, () => null).answer(MethodName.PrivateFolderFree, () => null);
    });

    it("names each folder and where it leads, with both answers", async () => {
      await createAsync([]);
      await openAsync();

      expect([...Required.of(menu()).querySelectorAll("nol-menu-group")].map(t => (t.textContent ?? "").trim().replaceAll(/\s+/gu, " ")))
        .toEqual([expect.stringMatching(/^shop ?\/work\/shop ?Keep private ?No longer private$/u),
          expect.stringMatching(/^site ?\/work\/site, which leads to \/disk\/site ?Keep private ?No longer private$/u)]);
      expect(rows().map(t => t.getAttribute("aria-description")))
        .toEqual(["/work/shop", "/work/shop", "/work/site, which leads to /disk/site", "/work/site, which leads to /disk/site"]);
      AccessibilityFixture.expectNamed(Required.of(menu()));
    });

    it("wraps a long path, so the menu shows its end", async () => {
      const path = `C:\\Users\\sam\\${"Documents\\".repeat(20)}tax-2026`;
      context.answer(MethodName.WorkCheckRead, () => new WorkCheckOptions("m1", "This folder was private.", [], [], "", false,
        [new PrivateFolder(path, path, [path])]).toJson());
      await createAsync([]);
      await openAsync();

      const group = Required.of(menu()?.querySelector("nol-menu-group"));
      const text = Required.of(group.querySelector<HTMLElement>(".nol-menu-note-text"));
      const [box, around] = [text.getBoundingClientRect(), Required.of(menu()).getBoundingClientRect()];
      expect([group.querySelector(".nol-menu-label")?.textContent, text.textContent]).toEqual(["tax-2026", path]);
      expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
      expect(box.height).toBeGreaterThan(parseFloat(getComputedStyle(text).lineHeight) * 1.5);
      expect([box.left >= around.left, box.right <= around.right]).toEqual([true, true]);
    });

    it("keeps the one that was asked about, says so and keeps the focus there", async () => {
      await answerAsync(2);
      await Wait.until(() => expect(context.allParametersOf(MethodName.PrivateFolderKeep)).toEqual([site.toJson()]));
      await fixture.whenStable();
      button("Have it checked")?.focus();
      context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [], false).toJson());
      context.emit(EventName.StateInvalidated, null);

      await Wait.until(() => expect(document.activeElement?.textContent).toBe("This folder stays private."));
      expect(getComputedStyle(element()).display).toBe("block");
    });

    it("lets only the one go that was asked about, or says why not", async () => {
      context.fail(MethodName.PrivateFolderFree, "The list changed.");
      await answerAsync(3);

      await Wait.until(() => expect(element().querySelector("[role='alert']")?.textContent).toBe("The list changed."));
      expect([context.allParametersOf(MethodName.PrivateFolderFree), context.count(MethodName.PrivateFolderKeep)]).toEqual([[site.toJson()], 0]);
    });
  });

  it("takes only the newest answer to who can check it", async () => {
    const [late, failing] = [new DeferredResponse(), new DeferredResponse()];
    await createAsync([]);
    for (const response of [late, failing]) {
      context.answer(MethodName.WorkCheckRead, () => response.promise);
      await press("Have it checked");
      await Wait.until(() => expect(menu()?.textContent).toContain("Looking who can check it."));
      await userEvent.keyboard("{Escape}");
      await Wait.until(() => expect(menu()).toBeNull());
    }
    context.answer(MethodName.WorkCheckRead, () => options.toJson());
    await openAsync();
    row("Build and test").click();
    await Wait.until(() => expect(row("Build and test").getAttribute("aria-checked")).toBe("true"));

    late.resolve(new WorkCheckOptions("m1", null, [], ["npm test"], "k0", false).toJson());
    failing.reject(new Error("Too late."));
    await failing.promise.catch(() => undefined);
    await fixture.whenStable();

    expect([rows().length, row("Build and test").getAttribute("aria-checked"), element().querySelector("[role='alert']")]).toEqual([3, "true", null]);
  });

  it("keeps the focus from the start to the accepted line", async () => {
    const tell = (check: WorkCheck): void => context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [check], true).toJson());
    await createAsync([]);
    const start = Required.of(button("Have it checked"));
    start.focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(menu()?.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard("{Home}{Enter}");
    await Wait.until(() => expect(document.activeElement).toBe(start));

    tell(done.with({ state: WorkCheckState.Running, step: "Reading" }));
    await Wait.until(() => expect(document.activeElement).toBe(Required.of(button("Show the change"))));
    const stop = Required.of(button("Stop the check"));
    stop.focus();
    tell(done.with({ state: WorkCheckState.Running, step: "Looking again" }));
    await Wait.until(() => expect(element().textContent).toContain("Looking again."));
    await fixture.whenStable();
    expect(document.activeElement).toBe(stop);
    tell(done);
    await Wait.until(() => expect(document.activeElement).toBe(button("Show the change")));
    button("Accept")?.focus();
    tell(done.with({ state: WorkCheckState.Accepted }));

    await Wait.until(() => expect(document.activeElement).toBe(Required.of(element().querySelector(".line"))));
  });

  it("keeps the focus when the words are sent before the new list comes", async () => {
    await createAsync([done]);
    await press("Send back");
    const field = Required.of(element().querySelector("textarea"));
    field.value = "Keep the total.";
    field.dispatchEvent(new Event("input"));
    await fixture.whenStable();

    button("Send back")?.focus();
    await press("Send back");
    await Wait.until(() => expect(element().querySelector("textarea")).toBeNull());
    expect(document.activeElement).toBe(button("Show the change"));
    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [], true).toJson());
    await Wait.until(() => expect(button("Have it checked")).toBeDefined());

    expect(document.activeElement).toBe(button("Have it checked"));
  });

  it("keeps the focus on Cancel while a newer check runs", async () => {
    await createAsync([done]);
    await press("Send back");
    const newer = done.with({ state: WorkCheckState.Running, at: "2026-12-29T10:00:00.000Z" });
    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [newer], true).toJson());
    await Wait.until(() => expect(button("Send back")).toBeUndefined());
    await fixture.whenStable();

    button("Cancel")?.focus();
    await press("Cancel");

    expect(button("Stop the check")).toBeDefined();
    expect(document.activeElement).toBe(button("Show the change"));
  });

  it("keeps the focus when Check again goes, as the files hold again what was checked", async () => {
    answerChanges(["a.ts"]);
    await createAsync([done]);
    await Wait.until(() => expect(button("Check again")).toBeDefined());
    button("Check again")?.focus();
    answerChanges([]);
    window.dispatchEvent(new Event("focus"));

    await Wait.until(() => expect(document.activeElement).toBe(button("Show the change")));
    expect([button("Check again"), element().textContent?.includes("Nothing changed since")]).toEqual([undefined, true]);
  });

  it("accepts nothing unseen when it is pressed before the files are read, and accepts what the person then saw", async () => {
    const [reading, found] = [new DeferredResponse(), new WorkCheckChanges("m1", done.at, ["a.ts"], "k2")];
    context.answer(MethodName.WorkCheckChanges, () => reading.promise);
    context.answer(MethodName.WorkCheckAccept, () => found.toJson());
    await createAsync([done]);
    await Wait.until(() => expect(context.count(MethodName.WorkCheckChanges)).toBe(1));
    const line = (): string => (element().querySelector(".since")?.textContent ?? "").trim();
    const before = line();
    const accept = Required.of(button("Accept"));
    accept.focus();

    await press("Accept");
    await Wait.until(() => expect(line()).toContain("1 file changed since"));
    reading.resolve(new WorkCheckChanges("m1", done.at, [], "k1").toJson());
    await reading.promise;
    await fixture.whenStable();
    expect([before, line().includes("a.ts"), button("Check again") !== undefined, element().querySelector(".line"), document.activeElement === accept])
      .toEqual(["", true, true, null, true]);
    context.answer(MethodName.WorkCheckAccept, () => null);
    await press("Accept");

    expect(context.allParametersOf(MethodName.WorkCheckAccept))
      .toEqual(["", "k2"].map(t => new WorkCheckAcceptParams("m1", done.at, t).toJson()));
  });

  it("accepts by what the card shows, not by an answer it didn't draw yet", async () => {
    const reading = new DeferredResponse();
    context.answer(MethodName.WorkCheckChanges, () => reading.promise);
    await createAsync([done]);
    await Wait.until(() => expect(context.count(MethodName.WorkCheckChanges)).toBe(1));
    const accept = Required.of(button("Accept"));

    reading.resolve(new WorkCheckChanges("m1", done.at, ["a.ts"], "k1").toJson());
    for (let turn = 0; turn < 100 && Object.isNull(WorkCheckStoreService.of(context).newsOf(done)); turn++)
      await Promise.resolve();
    const [news, line] = [WorkCheckStoreService.of(context).newsOf(done), element().querySelector(".since")?.textContent?.trim()];
    accept.click();

    expect([news?.names, line]).toEqual(["a.ts", ""]);
    expect(context.allParametersOf(MethodName.WorkCheckAccept)).toEqual([new WorkCheckAcceptParams("m1", done.at, "").toJson()]);
  });

  it("says that nothing is accepted when the named files changed again, and accepts them on the next press", async () => {
    answerChanges(["a.ts"]);
    context.answer(MethodName.WorkCheckAccept, () => new WorkCheckChanges("m1", done.at, ["a.ts"], "k2").toJson());
    await createAsync([done]);
    await Wait.until(() => expect(element().querySelector(".since")?.textContent).toContain("a.ts"));
    const alert = (): string | undefined => element().querySelector("[role='alert']")?.textContent?.trim();

    await press("Accept");
    await Wait.until(() => expect(alert()).toBe("The files changed again just now, so nothing is accepted yet."));
    context.answer(MethodName.WorkCheckAccept, () => null);
    await press("Accept");

    await Wait.until(() => expect(alert()).toBeUndefined());
    expect(context.allParametersOf(MethodName.WorkCheckAccept)).toEqual(["k1", "k2"].map(t => new WorkCheckAcceptParams("m1", done.at, t).toJson()));
  });

  it("says that nothing is accepted when the named files changed again and the card read them since, each time", async () => {
    const readAgainAsync = async (key: string): Promise<void> => {
      const before = WorkCheckStoreService.of(context).newsOf(done);
      context.answer(MethodName.WorkCheckChanges, () => new WorkCheckChanges("m1", done.at, ["a.ts"], key).toJson());
      context.emit(EventName.MessageUpdated, SampleData.replyWithSpeed(null, null, null).toJson());
      await Wait.until(() => expect(WorkCheckStoreService.of(context).newsOf(done)).not.toBe(before));
      await fixture.whenStable();
    };
    const refuseAsync = async (key: string): Promise<void> => {
      context.answer(MethodName.WorkCheckAccept, () => new WorkCheckChanges("m1", done.at, ["a.ts"], key).toJson());
      await press("Accept");
      await Wait.until(() => expect(WorkCheckStoreService.of(context).newsOf(done)?.key).toBe(key));
      await Wait.until(() => expect(element().querySelector("[role='alert']")?.textContent)
        .toContain("The files changed again just now, so nothing is accepted yet."));
    };
    answerChanges(["a.ts"]);
    await createAsync([done]);
    await Wait.until(() => expect(element().querySelector(".since")?.textContent).toContain("a.ts"));

    await readAgainAsync("k2");
    await refuseAsync("k2");
    await readAgainAsync("k3");
    await refuseAsync("k3");
    context.answer(MethodName.WorkCheckAccept, () => null);
    await press("Accept");

    await Wait.until(() => expect(element().querySelector("[role='alert']")).toBeNull());
    expect(context.allParametersOf(MethodName.WorkCheckAccept)).toEqual(["k1", "k2", "k3"].map(t => new WorkCheckAcceptParams("m1", done.at, t).toJson()));
  });

  it("asks what changed only while it is in view, and again when the window comes back or a new check ends", async () => {
    const asked = (): number => context.count(MethodName.WorkCheckChanges);
    await createAsync([]);
    const scrolled = await scrollableAsync();
    context.answer(MethodName.WorkCheckList, () => new WorkChecksPayload("c1", [done], true).toJson());
    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [done], true).toJson());
    await Wait.until(() => expect(button("Accept")).toBeDefined());
    await fixture.whenStable();
    const outOfView = asked();
    window.dispatchEvent(new Event("focus"));
    await fixture.whenStable();
    expect([outOfView, asked()]).toEqual([0, 0]);

    scrolled.scrollTop = scrolled.scrollHeight;
    await Wait.until(() => expect(element().textContent).toContain("Nothing changed since"));
    expect(asked()).toBe(1);
    window.dispatchEvent(new Event("focus"));
    await Wait.until(() => expect(asked()).toBe(2));
    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [done.with({ at: "2026-12-29T10:00:00.000Z" })], true).toJson());
    await Wait.until(() => expect(asked()).toBe(3));
    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [done.with({ state: WorkCheckState.Accepted })], true).toJson());
    await Wait.until(() => expect(element().querySelector(".line")).not.toBeNull());

    expect(asked()).toBe(3);
  });

  it("names a file that a reply changed while the card was in view, and asks again when it comes back into view", async () => {
    await createAsync([done]);
    await Wait.until(() => expect(element().textContent).toContain("Nothing changed since"));
    answerChanges(["a.ts"]);
    context.emit(EventName.MessageUpdated, SampleData.replyWithSpeed(null, null, null).toJson());
    await Wait.until(() => expect(element().querySelector(".since")?.textContent).toContain("a.ts"));
    expect(button("Check again")).toBeDefined();

    const scrolled = await scrollableAsync();
    TestBed.tick();
    const asked = context.count(MethodName.WorkCheckChanges);
    answerChanges([]);
    context.emit(EventName.MessageUpdated, SampleData.replyWithSpeed(null, null, null).toJson());
    expect(context.count(MethodName.WorkCheckChanges)).toBe(asked);
    scrolled.scrollTop = scrolled.scrollHeight;

    await Wait.until(() => expect(element().textContent).toContain("Nothing changed since"));
    expect([context.count(MethodName.WorkCheckChanges), button("Check again")]).toEqual([asked + 1, undefined]);
  });

  it("starts with the box ticked for trusted commands, and without one where there are none", async () => {
    context.answer(MethodName.WorkCheckRead, () => new WorkCheckOptions("m1", null, options.candidates, ["npm test"], "k1", true).toJson());
    await createAsync([]);
    await openAsync();
    expect(row("Build and test").getAttribute("aria-checked")).toBe("true");
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(menu()).toBeNull());

    context.answer(MethodName.WorkCheckRead, () => new WorkCheckOptions("m1", null, options.candidates, [], "", false).toJson());
    await openAsync();
    expect(rows()).toHaveLength(2);
  });

  it("says while it looks and why it couldn't", async () => {
    const late = new DeferredResponse();
    context.answer(MethodName.WorkCheckRead, () => late.promise);
    await createAsync([]);
    await press("Have it checked");
    await Wait.until(() => expect(menu()?.textContent).toContain("Looking who can check it."));
    late.reject(new Error("The folder is gone."));

    await Wait.until(() => expect(menu()?.textContent).toContain("The folder is gone."));
  });

  it("stops, accepts, sends back once however often it is pressed, and says what went wrong", async () => {
    await createAsync([done.with({ state: WorkCheckState.Running, step: "Reading" })]);
    await press("Stop the check");
    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [done], true).toJson());
    await Wait.until(() => expect(element().textContent).toContain("Nothing changed since"));
    context.fail(MethodName.WorkCheckAccept, "The chat is gone.");
    await press("Accept");
    await Wait.until(() => expect(element().querySelector("[role='alert']")?.textContent).toBe("The chat is gone."));

    const sending = new DeferredResponse();
    context.answer(MethodName.WorkCheckSendBack, () => sending.promise);
    await press("Send back");
    const field = Required.of(element().querySelector("textarea"));
    field.value = "Keep the total.";
    field.dispatchEvent(new Event("input"));
    await press("Send back");
    await press("Send back");
    sending.resolve(null);
    await Wait.until(() => expect(element().querySelector("textarea")).toBeNull());

    expect([context.count(MethodName.WorkCheckStop), context.count(MethodName.WorkCheckAccept)]).toEqual([1, 1]);
    expect(context.allParametersOf(MethodName.WorkCheckSendBack)).toEqual([new WorkCheckSendBackParams("m1", done.at, "Keep the total.").toJson()]);
    expect(context.allParametersOf(MethodName.WorkCheckAccept)).toEqual([new WorkCheckAcceptParams("m1", done.at, "k0").toJson()]);
    expect(element().querySelector("[role='alert']")).toBeNull();
  });

  it("shows accepted work as one line, offers a new check only where one makes sense, and hands on Show the change", async () => {
    await createAsync([done]);
    let shown = 0;
    fixture.componentInstance.shown.subscribe(() => shown++);
    await press("Show the change");
    expect([shown, button("Check again")]).toEqual([1, undefined]);

    answerChanges(["a.ts"]);
    window.dispatchEvent(new Event("focus"));
    await Wait.until(() => expect(button("Check again")).toBeDefined());
    await openAsync("Check again");
    await userEvent.keyboard("{Escape}");
    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [done.with({ state: WorkCheckState.Stopped })], true).toJson());
    await Wait.until(() => expect(button("Check again")).toBeDefined());

    context.emit(EventName.WorkChecksChanged, new WorkChecksPayload("c1", [done.with({ state: WorkCheckState.Accepted })], true).toJson());
    await Wait.until(() => expect(element().querySelectorAll("button")).toHaveLength(0));
    expect(element().querySelector(".line > span")?.textContent).toBe(`${checker.name} checked it, and you accepted it.`);
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("cuts nothing at 15 rem in the %s theme, in the list and the card", async mode => {
    AppearanceFixture.apply(DefaultTheme.theme, mode);
    answerChanges(["a.ts"]);
    await createAsync([done]);
    await Wait.until(() => expect(button("Check again")).toBeDefined());
    element().style.width = "15rem";
    await openAsync("Check again");
    const list = Required.of(menu());

    expect([AccessibilityFixture.clipped(element()), AccessibilityFixture.overlapping(element()),
      AccessibilityFixture.clipped(list), AccessibilityFixture.overlapping(list)])
      .toEqual([[], [], [], []]);
  });
});

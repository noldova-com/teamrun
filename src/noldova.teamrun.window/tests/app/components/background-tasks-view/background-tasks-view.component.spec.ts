/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { getDebugNode, signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { page, userEvent } from "vitest/browser";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  BackgroundTask,
  BackgroundTaskClearParams,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  BackgroundTaskOutputPayload,
  BackgroundTasksClearedPayload,
  BackgroundTaskStatus,
  ChatIdParams,
  EventName,
  MethodName
} from "@noldova/teamrun.protocol";
import { ClipboardWriter, DefaultTheme, ThemeMode, TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, ClipboardWriterFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { BackgroundTasksViewComponent } from "../../../../src/app/components/background-tasks-view/background-tasks-view.component";
import { BackgroundTaskStoreService } from "../../../../src/app/services/background-task-store.service";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { HeldAnswers } from "../../../fixtures/held-answers.fixture";
import { HoverTooltip } from "../../../fixtures/hover-tooltip.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RowSize } from "../../../fixtures/row-size.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("BackgroundTasksViewComponent", () => {
  const now = Date.parse(SampleData.timestamp);
  const at = (seconds: number): string => new Date(now + seconds * 1000).toISOString();
  const task = (id: string, command: string, status: BackgroundTaskStatus, exitCode: number | null, started: number, ended: number | null, output: string | null = ""): BackgroundTask =>
    new BackgroundTask(id, SampleData.conversation.id, "r1", "codex", command, status, exitCode, at(started), Object.isNull(ended) ? null : at(ended), output);
  const cleared = (seconds: number = 0, count: number = 2): BackgroundTasksClearedPayload =>
    new BackgroundTasksClearedPayload(SampleData.conversation.id, at(seconds), count);

  let context: FakeWindowPartContext;
  let clock: FakeClock;
  let shown: WritableSignal<boolean>;
  let fixture: ComponentFixture<BackgroundTasksViewComponent>;
  let tasks: BackgroundTask[];
  let details: FakeWindowPartContext | null = null;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const texts = (selector: string, within: ParentNode = element()): string[] => [...within.querySelectorAll(selector)].map(t => t.textContent?.trim() ?? "");
  const running = (): HTMLElement => element().querySelector<HTMLElement>(".tasks-running") ?? document.createElement("section");
  const finished = (): HTMLElement => element().querySelector<HTMLElement>(".tasks-finished") ?? document.createElement("section");
  const stateOf = (command: string): string => texts(".nol-tool-call-hidden-text", row(command))[0]?.replace(/^, /, "") ?? "";
  const titles = (within: ParentNode): string[] => texts(".nol-tool-call-title", within);
  const row = (command: string): HTMLElement =>
    [...element().querySelectorAll<HTMLElement>(".task")].find(t => t.querySelector(".nol-tool-call-title")?.textContent?.trim() === command) as HTMLElement;
  const cancel = (command: string): HTMLButtonElement => row(command).querySelector(".nol-tool-call-cancel") as HTMLButtonElement;
  const toggle = (): HTMLButtonElement => element().querySelector(".tasks-finished .tasks-toggle") as HTMLButtonElement;
  const deletes = (): HTMLButtonElement => element().querySelector(".tasks-delete") as HTMLButtonElement;
  const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>(".cdk-overlay-container nol-dialog");
  const answerDelete = async (selector: string = ".nol-teamrun-confirm"): Promise<void> => {
    await Wait.until(() => expect(dialog()?.querySelector(selector) ?? null).not.toBeNull());
    one<HTMLButtonElement>(selector, document.querySelector(".cdk-overlay-container")!).click();
    await Wait.until(() => expect(dialog()).toBeNull());
    await settle();
  };
  const deleteAsync = async (): Promise<void> => {
    deletes().click();
    await answerDelete();
  };
  const clipboard = (): ClipboardWriterFixture => {
    const writer = TestBed.inject(ClipboardWriter);
    if (!(writer instanceof ClipboardWriterFixture))
      throw new Error("The clipboard is not the fixture's.");
    return writer;
  };
  const one = <T extends HTMLElement>(selector: string, root: ParentNode = element()): T => {
    const found = root.querySelector<T>(selector);
    if (Object.isNull(found))
      throw new Error(`The background tasks view shows no ${selector}.`);
    return found;
  };
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const openFinished = async (): Promise<void> => {
    await Wait.until(() => expect(toggle()).not.toBeNull());
    if (toggle().getAttribute("aria-expanded") === "false")
      toggle().click();
    await settle();
  };
  const create = async (read: (parameters: JsonValue) => JsonValue = () => null,
    list: (parameters: JsonValue) => JsonValue | Promise<JsonValue> = () => SampleData.tasks(tasks), opens: boolean = true): Promise<void> => {
    context = SampleData.createContext().answer(MethodName.BackgroundTaskList, list).answer(MethodName.BackgroundTaskRead, read);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: shown.asReadonly() }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(BackgroundTasksViewComponent);
    const store = ChatStoreService.of(context);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await settle();
    if (opens && !Object.isNull(toggle()))
      await openFinished();
  };

  const topOf = (view: Element): number => view.getBoundingClientRect().top - element().getBoundingClientRect().top;
  const createScrollingAsync = async (list?: (parameters: JsonValue) => JsonValue): Promise<HTMLElement> => {
    tasks = Array.from({ length: 30 }, (_, i) => task(`t${i}`, `make ${i}`, BackgroundTaskStatus.Running, null, -100 + i, null));
    await create(undefined, list);
    const host = element();
    host.style.width = "16rem";
    host.style.height = "12rem";
    await settle();
    return host;
  };
  const followSetting = (name: string, on: boolean): FakeWindowPartContext => {
    const followed = SampleData.createContext();
    followed.changeSetting(name, on);
    ChatDetails.register(followed);
    details = followed;
    return followed;
  };
  const followOpenFailedSteps = (on: boolean): FakeWindowPartContext => followSetting(Resources.openFailedStepsSetting, on);
  const expandedOf = (command: string): string | null => one(".nol-tool-call-quiet-toggle", row(command)).getAttribute("aria-expanded");
  const startAsync = async (id: string, command: string, seconds: number): Promise<void> => {
    context.emit(EventName.BackgroundTaskUpdated, task(id, command, BackgroundTaskStatus.Running, null, seconds, null).toJson());
    await Wait.until(() => expect(titles(running()).at(-1)).toBe(command));
    await settle();
  };

  beforeEach(() => {
    shown = signal(true);
    clock = new FakeClock(now);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(now);
    tasks = [
      task("t1", "npm run dev", BackgroundTaskStatus.Running, null, -65, null, "listening on 3000\n"),
      task("t3", "make", BackgroundTaskStatus.Completed, 0, -120, -100, "built\n"),
      task("t2", "npm test -- --watch", BackgroundTaskStatus.Running, null, -5, null),
      task("t4", "false", BackgroundTaskStatus.Failed, 1, -30, -10, "boom\n")
    ];
  });

  afterEach(() => {
    if (!Object.isNull(details))
      ChatDetails.release(details);
    details = null;
    ChatStoreService.release(context);
    BackgroundTaskStoreService.release(context);
    AppearanceFixture.reset();
    vi.useRealTimers();
  });

  it("lists the open chat's running tasks first, oldest first, then Finished folded with its count, which opens to the newest ended first, the failed one open with Open failed steps on", async () => {
    followOpenFailedSteps(true);
    await create(undefined, undefined, false);

    await Wait.until(() => expect(titles(running())).toEqual(["npm run dev", "npm test -- --watch"]));
    expect([toggle().getAttribute("aria-expanded"), titles(finished())]).toEqual(["false", []]);
    expect([...element().querySelectorAll("[role='heading']")].map(t => [t.textContent?.replace(/\s+/g, ""), t.getAttribute("aria-level")]))
      .toEqual([[`Running2${Resources.expandedIcon}`, "3"], [`Finished2${Resources.collapsedIcon}`, "3"]]);
    await openFinished();
    expect(titles(finished())).toEqual(["false", "make"]);
    expect([running(), finished()].map(t => t.getAttribute("aria-labelledby")).map(t => element().querySelector(`#${t}`)?.textContent?.replace(/\s+/g, "")))
      .toEqual([`Running2${Resources.expandedIcon}`, `Finished2${Resources.expandedIcon}`]);
    expect(titles(element()).map(t => stateOf(t))).toEqual(["Running", "Running", `Failed, ${Resources.formatExitCode(1)}`, "Worked"]);
    expect(texts(".nol-tool-call-quiet-time")).toEqual(["1m 05s", "5.0s", "20s", "20s"]);
    expect([...element().querySelectorAll(".nol-tool-call-cancel")].map(t => t.getAttribute("aria-label")))
      .toEqual(["Stop npm run dev", "Stop npm test -- --watch"]);
    expect(texts(".nol-tool-call-error > span:last-child")).toEqual([Resources.formatExitCode(1)]);
    expect(texts(".nol-tool-call-output")).toEqual(["boom"]);
    expect(BackgroundTaskListParams.fromJson(context.parametersOf(MethodName.BackgroundTaskList)!).toJson())
      .toEqual(new BackgroundTaskListParams(SampleData.conversation.id, null, Resources.backgroundTaskPageSize).toJson());
  });

  it("says in an ended task's row why TeamRun ended it", async () => {
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    const reason = "TeamRun started Claude Code again because the model changed.";

    context.emit(EventName.BackgroundTaskUpdated, task("t1", "npm run dev", BackgroundTaskStatus.Running, null, -65, null).withEnd(BackgroundTaskStatus.Ended, null, at(0),
      reason).toJson());
    await Wait.until(() => expect(titles(running())).toHaveLength(1));
    const ended = row("npm run dev");
    if (ended.querySelector(".nol-tool-call-error") === null)
      one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", ended).click();

    await Wait.until(() => expect(one(".nol-tool-call-error > span:last-child", row("npm run dev")).textContent).toBe(reason));
    expect(stateOf("npm run dev")).toBe(`Stopped, ${reason}`);
  });

  it("ends a finished row with its result's sign in Stop's column, a check once worked, an exclamation mark once failed and a dash once stopped, named by its state, and follows a task that ends", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Dark);
    tasks.push(task("t5", "npm start", BackgroundTaskStatus.Stopped, null, -90, -80));
    await create();
    const sign = (command: string): HTMLElement | null => row(command).querySelector<HTMLElement>(".nol-tool-call-quiet-sign");
    const signs = (...commands: string[]): (string | undefined)[] => commands.map(t => sign(t)?.textContent?.trim());
    await Wait.until(() => expect(titles(running())).toHaveLength(2));

    expect(signs("make", "false", "npm start", "npm run dev")).toEqual(["check_circle", "error", "do_not_disturb_on", undefined]);
    expect(["make", "false", "npm start", "npm run dev"].map(t => stateOf(t))).toEqual(["Worked", `Failed, ${Resources.formatExitCode(1)}`, "Stopped", "Running"]);
    expect(element().querySelectorAll("nol-spinner")).toHaveLength(0);
    const middle = (view: Element): number => view.getBoundingClientRect().left + view.getBoundingClientRect().width / 2;
    for (const command of ["make", "false", "npm start"])
      AppearanceFixture.expectPixels(middle(sign(command)!), middle(cancel("npm run dev")));
    context.emit(EventName.BackgroundTaskUpdated, task("t1", "npm run dev", BackgroundTaskStatus.Completed, 0, -65, 0, "listening on 3000\n").toJson());
    context.emit(EventName.BackgroundTaskUpdated, task("t2", "npm test -- --watch", BackgroundTaskStatus.Failed, 2, -5, 0).toJson());
    await Wait.until(() => expect(titles(running())).toEqual([]));

    expect(signs("npm run dev", "npm test -- --watch")).toEqual(["check_circle", "error"]);
    expect(stateOf("npm test -- --watch")).toBe(`Failed, ${Resources.formatExitCode(2)}`);
  });

  it("draws its headers and one-line tasks at the kit's row height, with the row's corners and gap", async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    const surface = (command: string): CSSStyleDeclaration => getComputedStyle(one(".nol-tool-call-quiet", row(command)), "::before");
    const [first, second] = [row("npm run dev"), row("npm test -- --watch")];
    const [height, gap] = [AppearanceFixture.measureLook("row-height"), AppearanceFixture.measureLook("row-gap")];
    const headers = [...element().querySelectorAll(".tasks-header")];

    expect(headers).toHaveLength(2);
    for (const header of headers)
      RowSize.expectHeight(header);
    RowSize.expectHeight(toggle());
    RowSize.expectCorners(toggle());
    for (const command of ["npm run dev", "npm test -- --watch"]) {
      AppearanceFixture.expectPixels(Number.parseFloat(surface(command).height), height);
      AppearanceFixture.expectPixels(row(command).getBoundingClientRect().height, height + gap);
      RowSize.expectCorners(one(".nol-tool-call-quiet", row(command)), "row-radius", "::before");
    }
    AppearanceFixture.expectPixels(second.getBoundingClientRect().top, first.getBoundingClientRect().bottom);
    AppearanceFixture.expectPixels(first.getBoundingClientRect().top - one(".tasks-running .tasks-header").getBoundingClientRect().bottom, gap / 2);
    RowSize.expectGapAnswers(toggle(), one(".tasks-finished .task"));
  });

  it("shows each task's time short, with tabular digits, and counts a running task's time up each second", async () => {
    tasks = [task("t1", "sleep 5", BackgroundTaskStatus.Completed, 0, -10, -5.1), task("t2", "npm ci", BackgroundTaskStatus.Completed, 0, -40, -21),
      task("t3", "make", BackgroundTaskStatus.Completed, 0, -200, -75), task("t4", "npm run e2e", BackgroundTaskStatus.Completed, 0, -4000, -275),
      task("t5", "npm run dev", BackgroundTaskStatus.Running, null, -18, null)];
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"], now });
    await create();
    await Wait.until(() => expect(titles(running())).toEqual(["npm run dev"]));

    expect(texts(".nol-tool-call-quiet-time", finished())).toEqual(["4.9s", "19s", "2m 05s", "1h 02m"]);
    expect([...element().querySelectorAll(".nol-tool-call-quiet-time")].map(t => getComputedStyle(t).fontVariantNumeric)).toEqual(Array(5).fill("tabular-nums"));
    expect(texts(".nol-tool-call-quiet-time", running())).toEqual(["18s"]);
    vi.advanceTimersByTime(1000);

    await Wait.until(() => expect(texts(".nol-tool-call-quiet-time", running())).toEqual(["19s"]));
  });

  it("shows a task's output in the colors its command printed, never its escapes, and copies it without them", async () => {
    followOpenFailedSteps(true);
    tasks = [task("t1", "npm test", BackgroundTaskStatus.Failed, 1, -30, -10, "\u001b[32m\u2714\u001b[0m parses\n\u001b[31m\u2718 fails\u001b[0m\n")];
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await create();
    const output = (): HTMLElement => one(".nol-tool-call-output", row("npm test"));
    await Wait.until(() => expect(output().textContent).toContain("fails"));
    const colorOf = (text: string): string => {
      const span = [...output().querySelectorAll<HTMLElement>("span")].find(t => t.children.length === 0 && t.textContent?.includes(text) === true);
      if (Object.isUndefined(span))
        throw new Error(`The output shows no run with ${text}.`);
      return getComputedStyle(span).color;
    };

    expect(output().textContent?.trim()).toBe("\u2714 parses\n\u2718 fails");
    expect(output().textContent).not.toMatch(/\u001b|\[3[12]m|\[0m/);
    await Wait.until(() => expect(new Set([colorOf("\u2714"), colorOf("\u2718"), getComputedStyle(output()).color]).size).toBe(3));
    one<HTMLButtonElement>(".nol-tool-call-result .nol-tool-call-copy", row("npm test")).click();
    await Wait.until(() => expect(clipboard().texts.at(-1)).toBe("\u2714 parses\n\u2718 fails\n"));
  });

  it("opens a failed task with no output to its exit code with Open failed steps on, with a toggle that closes it", async () => {
    followOpenFailedSteps(true);
    tasks.push(task("t6", "exit 2", BackgroundTaskStatus.Failed, 2, -50, -40));
    await create();
    await Wait.until(() => expect(titles(finished())).toContain("exit 2"));
    const toggle = (): HTMLElement => row("exit 2").querySelector<HTMLElement>(".nol-tool-call-quiet-toggle") as HTMLElement;
    const body = (): HTMLElement => row("exit 2").querySelector<HTMLElement>(".nol-tool-call-quiet-body") as HTMLElement;

    expect(toggle().localName).toBe("button");
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(body().hidden).toBe(false);
    expect(texts(".nol-tool-call-error > span:last-child", row("exit 2"))).toEqual([Resources.formatExitCode(2)]);
    toggle().click();
    await settle();

    await Wait.until(() => expect(toggle().getAttribute("aria-expanded")).toBe("false"));
    expect(body().hidden).toBe(true);
  });

  it("folds a failed task, marked Failed, with Open failed steps off, opens it when on, folds it when off again, keeps hand-opened ones", async () => {
    tasks = [task("t6", "exit 2", BackgroundTaskStatus.Failed, 2, -50, -40, "boom\n"),
      task("t8", "exit 3", BackgroundTaskStatus.Failed, 3, -45, -42, "bang\n"),
      task("t10", "exit 4", BackgroundTaskStatus.Failed, 4, -44, -43, `${Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n")}\n`)];
    const followed = followOpenFailedSteps(false);
    await create();
    await Wait.until(() => expect([...titles(finished())].sort()).toEqual(["exit 2", "exit 3", "exit 4"]));
    const off = [expandedOf("exit 2"), expandedOf("exit 3")];
    const hidden = one(".nol-tool-call-quiet-body", row("exit 2")).hidden;
    const status = stateOf("exit 2");

    one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row("exit 3")).click();
    await settle();
    followed.changeSetting(Resources.openFailedStepsSetting, true);
    await settle();
    const on = [expandedOf("exit 2"), expandedOf("exit 3"), expandedOf("exit 4")];
    const allLines = one(".nol-tool-call-output", row("exit 4")).textContent;
    followed.changeSetting(Resources.openFailedStepsSetting, false);
    await settle();

    expect([off, hidden, status]).toEqual([["false", "false"], true, `Failed, ${Resources.formatExitCode(2)}`]);
    expect(on).toEqual(["true", "true", "true"]);
    expect(allLines).toContain("line 29");
    expect([expandedOf("exit 2"), expandedOf("exit 3"), expandedOf("exit 4")]).toEqual(["false", "true", "false"]);
  });

  it("keeps a failed task folded by hand folded when Open failed steps goes off and on again, while an untouched one opens again", async () => {
    tasks = [task("t6", "exit 2", BackgroundTaskStatus.Failed, 2, -50, -40, "boom\n"),
      task("t8", "exit 3", BackgroundTaskStatus.Failed, 3, -45, -42, "bang\n")];
    const followed = followOpenFailedSteps(true);
    await create();
    await Wait.until(() => expect([...titles(finished())].sort()).toEqual(["exit 2", "exit 3"]));
    const opened = [expandedOf("exit 2"), expandedOf("exit 3")];

    one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row("exit 3")).click();
    await settle();
    followed.changeSetting(Resources.openFailedStepsSetting, false);
    await settle();
    const off = [expandedOf("exit 2"), expandedOf("exit 3")];
    followed.changeSetting(Resources.openFailedStepsSetting, true);
    await settle();

    expect([opened, off]).toEqual([["true", "true"], ["false", "false"]]);
    expect([expandedOf("exit 2"), expandedOf("exit 3")]).toEqual(["true", "false"]);
  });

  it("reads the output of a failed task it opens once Open failed steps is turned on, and not of one folded by hand", async () => {
    tasks = [task("t6", "exit 2", BackgroundTaskStatus.Failed, 2, -50, -40, null),
      task("t8", "exit 3", BackgroundTaskStatus.Failed, 3, -45, -42, null)];
    const followed = followOpenFailedSteps(false);
    await create(parameters => {
      const id = BackgroundTaskIdParams.fromJson(parameters).taskId;
      return task(id, id === "t6" ? "exit 2" : "exit 3", BackgroundTaskStatus.Failed, 2, -50, -40, id === "t6" ? "boom\n" : "bang\n").toJson();
    });
    await Wait.until(() => expect([...titles(finished())].sort()).toEqual(["exit 2", "exit 3"]));
    const untouched = context.count(MethodName.BackgroundTaskRead);
    const toggle = (): HTMLButtonElement => one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row("exit 3"));
    toggle().click();
    await Wait.until(() => expect(texts(".nol-tool-call-output", row("exit 3"))).toEqual(["bang"]));
    toggle().click();
    await settle();
    const byHand = context.count(MethodName.BackgroundTaskRead);

    followed.changeSetting(Resources.openFailedStepsSetting, true);
    await Wait.until(() => expect(texts(".nol-tool-call-output", row("exit 2"))).toEqual(["boom"]));

    expect([untouched, byHand, context.count(MethodName.BackgroundTaskRead)]).toEqual([0, 1, 2]);
    expect(BackgroundTaskIdParams.fromJson(context.parametersOf(MethodName.BackgroundTaskRead)!).taskId).toBe("t8");
    expect([expandedOf("exit 2"), expandedOf("exit 3")]).toEqual(["true", "false"]);
  });

  it("opens a finished task with no output and exit 0 to its command alone", async () => {
    tasks.push(task("t5", "true", BackgroundTaskStatus.Completed, 0, -50, -40));
    await create();
    await Wait.until(() => expect(titles(finished())).toEqual(["false", "true", "make"]));

    one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row("true")).click();
    await settle();

    expect(expandedOf("true")).toBe("true");
    expect(texts(".nol-tool-call-section-label", row("true"))).toEqual(["Command"]);
    expect(texts(".nol-tool-call-input pre", row("true"))).toEqual(["true"]);
  });

  it("reads a task's output when it's first opened, Loading while it waits, and follows it from there", async () => {
    const full = task("t5", "tail -f log", BackgroundTaskStatus.Running, null, -20, null, "first\n");
    tasks = [full.withoutOutput()];
    await create();
    await Wait.until(() => expect(titles(running())).toEqual(["tail -f log"]));
    const answer = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskRead, () => answer.promise);
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload(SampleData.conversation.id, "t5", "early\n").toJson());
    expect(context.parametersOf(MethodName.BackgroundTaskRead)).toBeUndefined();

    (row("tail -f log").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();
    expect(texts(".nol-tool-call-loading", row("tail -f log"))).toHaveLength(1);
    answer.resolve(full.withOutput("early\n").toJson());
    await settle();
    expect(BackgroundTaskIdParams.fromJson(context.parametersOf(MethodName.BackgroundTaskRead)!).taskId).toBe("t5");
    expect(texts(".nol-tool-call-loading", row("tail -f log"))).toEqual([]);

    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload(SampleData.conversation.id, "t5", "late\n").toJson());
    await settle();
    expect(row("tail -f log").querySelector(".nol-tool-call-output")?.textContent).toBe("first\nearly\nlate");
  });

  it("reads the output of a failed task that shows open with Open failed steps on, with no request for one that says it has none", async () => {
    followOpenFailedSteps(true);
    tasks = [task("t6", "exit 2", BackgroundTaskStatus.Failed, 2, -50, -40, null), task("t7", "true", BackgroundTaskStatus.Completed, 0, -60, -55)];
    const reads: string[] = [];
    await create(t => {
      reads.push(BackgroundTaskIdParams.fromJson(t).taskId);
      return task("t6", "exit 2", BackgroundTaskStatus.Failed, 2, -50, -40, "boom\n").toJson();
    });

    await Wait.until(() => expect(texts(".nol-tool-call-output", row("exit 2"))).toEqual(["boom"]));
    expect(reads).toEqual(["t6"]);
    one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row("true")).click();
    await settle();
    expect([reads, texts(".nol-tool-call-loading", row("true"))]).toEqual([["t6"], []]);
  });

  it("says an output couldn't load with Retry, which reads it again", async () => {
    const full = task("t5", "make", BackgroundTaskStatus.Completed, 0, -30, -20, "built\n");
    tasks = [full.withoutOutput()];
    await create();
    await Wait.until(() => expect(titles(finished())).toEqual(["make"]));
    context.fail(MethodName.BackgroundTaskRead, "The runtime is busy.");

    (row("make").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();
    expect(texts(".nol-tool-call-load-failed", row("make"))).toHaveLength(1);

    context.answer(MethodName.BackgroundTaskRead, () => full.toJson());
    (row("make").querySelector(".nol-tool-call-load-failed button") as HTMLButtonElement).click();
    await settle();
    expect(texts(".nol-tool-call-load-failed", row("make"))).toEqual([]);
    expect(texts(".nol-tool-call-output", row("make"))).toEqual(["built"]);
  });

  it("forgets an output's failure once its task is cleared", async () => {
    tasks = [task("t5", "make", BackgroundTaskStatus.Completed, 0, -30, -20, "built\n").withoutOutput()];
    await create();
    await Wait.until(() => expect(titles(finished())).toEqual(["make"]));
    context.fail(MethodName.BackgroundTaskRead, "The runtime is busy.");
    (row("make").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();
    const store = BackgroundTaskStoreService.of(context);
    expect([...store.outputFailed()]).toEqual(["t5"]);

    context.emit(EventName.BackgroundTasksCleared, cleared(0, 1).toJson());
    await settle();

    expect([...store.outputFailed()]).toEqual([]);
  });

  it("keeps an ended task's output when the list is read again, and reads a running one's again", async () => {
    const ended = task("t5", "make", BackgroundTaskStatus.Completed, 0, -30, -20, "built\n");
    const live = task("t6", "tail -f log", BackgroundTaskStatus.Running, null, -10, null, "first\n");
    tasks = [ended.withoutOutput(), live.withoutOutput()];
    await create(t => (BackgroundTaskIdParams.fromJson(t).taskId === "t5" ? ended : live).toJson());
    await Wait.until(() => expect(titles(finished())).toEqual(["make"]));
    for (const command of ["make", "tail -f log"])
      (row(command).querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();
    expect(texts(".nol-tool-call-output", row("make"))).toEqual(["built"]);
    const reads: string[] = [];
    context.answer(MethodName.BackgroundTaskRead, t => {
      reads.push(BackgroundTaskIdParams.fromJson(t).taskId);
      return live.withOutput("second\n").toJson();
    });

    context.emit(EventName.StateInvalidated, null);
    await settle();

    expect(reads).toEqual(["t6"]);
    expect(texts(".nol-tool-call-output", row("make"))).toEqual(["built"]);
    expect(row("tail -f log").querySelector(".nol-tool-call-output")?.textContent).toBe("first\nsecond");
  });

  it("keeps a task's end that arrives before a read's answer", async () => {
    const full = task("t5", "tail -f log", BackgroundTaskStatus.Running, null, -20, null, "first\n");
    tasks = [full.withoutOutput()];
    await create();
    await Wait.until(() => expect(titles(running())).toEqual(["tail -f log"]));
    const answer = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskRead, () => answer.promise);
    (row("tail -f log").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();

    context.emit(EventName.BackgroundTaskUpdated, full.withOutput("last\n").withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    answer.resolve(full.toJson());
    await settle();

    await openFinished();
    expect(stateOf("tail -f log")).toBe("Worked");
    expect(row("tail -f log").querySelector(".nol-tool-call-output")?.textContent).toBe("first\nlast");
    expect([...BackgroundTaskStoreService.of(context).outputLoading()]).toEqual([]);
  });

  it("reads again when output arrives before a read's answer, so none of it is lost or doubled", async () => {
    const full = task("t5", "tail -f log", BackgroundTaskStatus.Running, null, -20, null, "first\n");
    tasks = [full.withoutOutput()];
    await create();
    await Wait.until(() => expect(titles(running())).toEqual(["tail -f log"]));
    const answers = [new DeferredResponse(), new DeferredResponse()];
    let reads = 0;
    context.answer(MethodName.BackgroundTaskRead, () => answers[reads++]!.promise);
    (row("tail -f log").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();

    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload(SampleData.conversation.id, "t5", "second\n").toJson());
    answers[0]!.resolve(full.toJson());
    await settle();
    expect(reads).toBe(2);
    expect(texts(".nol-tool-call-loading", row("tail -f log"))).toHaveLength(1);

    answers[1]!.resolve(full.withOutput("second\n").toJson());
    await settle();
    expect(row("tail -f log").querySelector(".nol-tool-call-output")?.textContent).toBe("first\nsecond");
  });

  it("drops an output's answer and failure for a task cleared while they waited", async () => {
    const full = task("t5", "make", BackgroundTaskStatus.Completed, 0, -30, -20, "built\n");
    const other = task("t6", "lint", BackgroundTaskStatus.Completed, 0, -40, -35, "clean\n");
    tasks = [full.withoutOutput(), other.withoutOutput()];
    await create();
    await Wait.until(() => expect(titles(finished())).toEqual(["make", "lint"]));
    const answer = new DeferredResponse();
    const refused = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskRead, t => BackgroundTaskIdParams.fromJson(t).taskId === "t5"
      ? answer.promise
      : refused.promise.then(() => Promise.reject(new Error("Background task t6 was not found."))));

    (row("make").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    (row("lint").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();
    context.emit(EventName.BackgroundTasksCleared, cleared().toJson());
    answer.resolve(full.toJson());
    refused.resolve(null);
    await settle();

    const store = BackgroundTaskStoreService.of(context);
    expect(store.tasksOf(SampleData.conversation.id)).toEqual([]);
    expect([[...store.outputLoading()], [...store.outputFailed()]]).toEqual([[], []]);
  });

  it("shows no time for a task that reads as stopped at its own start, as after a crash", async () => {
    tasks = [task("t5", "npm run dev", BackgroundTaskStatus.Stopped, null, -30, -30), task("t6", "make", BackgroundTaskStatus.Stopped, null, -30, -29)];
    await create();
    await Wait.until(() => expect(titles(finished())).toEqual(["make", "npm run dev"]));

    expect(texts(".nol-tool-call-quiet-time", row("npm run dev"))).toEqual([]);
    expect(texts(".nol-tool-call-quiet-time", row("make"))).toEqual(["1.0s"]);
  });

  it("opens a task's output and keeps it open as the list changes", async () => {
    await create();
    await Wait.until(() => expect(titles(finished())).toEqual(["false", "make"]));

    (row("make").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();
    expect(texts(".nol-tool-call-output", row("make"))).toEqual(["built"]);

    context.emit(EventName.BackgroundTaskUpdated, tasks[2]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await settle();
    expect(titles(finished())).toEqual(["npm test -- --watch", "false", "make"]);
    expect(texts(".nol-tool-call-output", row("make"))).toEqual(["built"]);
  });

  it("folds Finished from its header by pointer and by keyboard, keeping it folded as tasks end, with its count and Delete, and reaches Delete and the rows by Tab", async () => {
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(2));
    const list = finished().querySelector(".tasks-list") as HTMLElement;
    expect(toggle().getAttribute("aria-controls")).toBe(list.id);

    toggle().click();
    await settle();
    expect([toggle().getAttribute("aria-expanded"), list.hidden, titles(finished()), texts(".tasks-count", finished())]).toEqual(["false", true, [], ["2"]]);
    context.emit(EventName.BackgroundTaskUpdated, tasks[0]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await settle();
    expect([toggle().getAttribute("aria-expanded"), titles(finished()), texts(".tasks-count", finished())]).toEqual(["false", [], ["3"]]);
    expect(texts(".tasks-finished .tasks-twistie")).toEqual([Resources.collapsedIcon]);
    expect(deletes().disabled).toBe(false);

    toggle().focus();
    await userEvent.keyboard("{Enter}");
    await settle();
    expect([toggle().getAttribute("aria-expanded"), list.hidden, titles(finished())]).toEqual(["true", false, ["npm run dev", "false", "make"]]);
    await userEvent.keyboard(" ");
    await settle();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    await userEvent.keyboard(" ");
    await settle();

    await userEvent.tab();
    expect(document.activeElement).toBe(deletes());
    await userEvent.tab();
    expect(document.activeElement).toBe(row("npm run dev").querySelector(".nol-tool-call-quiet-toggle"));
  });

  it("shows a cut command in full in its tooltip, and names Delete in its own", async () => {
    const command = `npm run build -- --project ${"a".repeat(80)}`;
    tasks.push(task("t9", command, BackgroundTaskStatus.Completed, 0, -60, -40));
    await create();
    element().style.width = "16rem";
    await settle();
    const tooltipOf = async (target: Element): Promise<string | null> => {
      await userEvent.hover(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      const shown = document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
      await userEvent.unhover(target);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
      return shown;
    };

    expect(await tooltipOf(row(command).querySelector(".nol-tool-call-quiet-toggle") as Element)).toBe(command);
    expect(await tooltipOf(deletes())).toBe(Resources.deleteFinishedTasksLabel);
  });

  it("shows the newest ten finished tasks and ten more after Show more below them, which takes the focus to the first new one and lasts through updates, and shows ten again in another chat", async () => {
    tasks = Array.from({ length: 12 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i));
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(Resources.finishedTasksShown));
    expect([titles(finished())[0], titles(finished()).at(-1)]).toEqual(["job 11", "job 2"]);

    const more = finished().querySelector(".tasks-more") as HTMLButtonElement;
    expect([more.textContent?.trim(), finished().querySelector(".tasks-list")?.lastElementChild]).toEqual([Resources.showMoreTasksLabel, more]);
    more.focus();
    await userEvent.keyboard("{Enter}");
    await settle();
    expect(titles(finished()).slice(-3)).toEqual(["job 2", "job 1", "job 0"]);
    expect(finished().querySelector(".tasks-more")).toBeNull();
    expect(document.activeElement).toBe(row("job 1").querySelector(".nol-tool-call-quiet-toggle"));
    context.emit(EventName.BackgroundTaskUpdated, task("f12", "job 12", BackgroundTaskStatus.Completed, 0, -100, 0).toJson());
    await settle();
    expect(titles(finished())).toHaveLength(13);

    const store = ChatStoreService.of(context);
    store.conversationOutOfView(SampleData.conversation.id);
    await settle();
    await store.conversationInView(SampleData.conversation.id);
    await settle();
    expect(titles(finished())).toHaveLength(Resources.finishedTasksShown);
  });

  it("counts the finished tasks past the first page and asks for the next page once fewer than ten wait behind Show more, listing a repeated task once", async () => {
    const older = Array.from({ length: 3 }, (_, i) => task(`o${i}`, `old ${i}`, BackgroundTaskStatus.Completed, 0, -200, -150 - i));
    tasks = Array.from({ length: 12 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i)).reverse();
    const asked: BackgroundTaskListParams[] = [];
    await create(undefined, t => {
      asked.push(BackgroundTaskListParams.fromJson(t));
      return Object.isNull(asked.at(-1)!.afterTaskId) ? SampleData.tasks(tasks, true, 15) : SampleData.tasks([tasks.at(-1)!, ...older], false, 15);
    });
    const more = (): HTMLButtonElement | null => finished().querySelector<HTMLButtonElement>(".tasks-more");
    await Wait.until(() => expect(titles(finished())).toHaveLength(Resources.finishedTasksShown));
    expect(texts(".tasks-count")).toEqual(["15"]);

    more()!.focus();
    await userEvent.keyboard("{Enter}");
    await settle();

    await Wait.until(() => expect(titles(finished())).toHaveLength(15));
    expect(titles(finished()).slice(-4)).toEqual(["job 0", "old 0", "old 1", "old 2"]);
    expect(asked.map(t => t.toJson()))
      .toEqual([null, "f0"].map(t => new BackgroundTaskListParams(SampleData.conversation.id, t, Resources.backgroundTaskPageSize).toJson()));
    expect([more(), texts(".tasks-count")]).toEqual([null, ["15"]]);
    expect(document.activeElement).toBe(row("job 1").querySelector(".nol-tool-call-quiet-toggle"));
  });

  it("keeps Show more off while a page loads, shows why a page failed, and drops a page that answers after a reload or the chat's delete", async () => {
    tasks = Array.from({ length: 10 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i)).reverse();
    let next: () => Promise<JsonValue> = () => Promise.reject(new Error("The runtime is busy."));
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, 11) : next());
    const store = BackgroundTaskStoreService.of(context);
    const isOff = (): boolean => moreButton().getAttribute("aria-disabled") === "true";
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));

    moreButton().click();
    await settle();
    expect([texts(".tasks-error"), titles(finished()).length, isOff()]).toEqual([["The runtime is busy."], 10, false]);
    next = () => Promise.reject("The runtime is still busy.");
    moreButton().click();
    await settle();
    expect([texts(".tasks-error"), titles(finished()).length, isOff()]).toEqual([["The runtime is still busy."], 10, false]);

    const stale: { reject: (error: Error) => void } = { reject: () => undefined };
    next = () => new Promise((_, reject) => { stale.reject = reject; });
    moreButton().click();
    await settle();
    await store.loadMore(SampleData.conversation.id);
    expect([texts(".tasks-error"), isOff(), context.count(MethodName.BackgroundTaskList)]).toEqual([[], true, 4]);
    context.emit(EventName.StateInvalidated, null);
    await settle();
    stale.reject(new Error("The runtime stopped."));
    await settle();
    expect([texts(".tasks-error"), titles(finished()).length, isOff()]).toEqual([[], 10, false]);

    const late = new DeferredResponse();
    next = () => late.promise;
    moreButton().click();
    await settle();
    context.emit(EventName.ChatDeleted, new ChatIdParams(SampleData.conversation.id).toJson());
    late.resolve(SampleData.tasks([task("o0", "old 0", BackgroundTaskStatus.Completed, 0, -200, -150)]));
    await settle();
    expect([store.tasksOf(SampleData.conversation.id), store.unlistedOf(SampleData.conversation.id), store.loadErrorOf(SampleData.conversation.id)])
      .toEqual([[], 0, null]);
    const asked = context.count(MethodName.BackgroundTaskList);
    await store.loadMore(SampleData.conversation.id);
    expect(context.count(MethodName.BackgroundTaskList)).toBe(asked);
  });

  it("counts a task that ends between two pages once, and lists each finished task once after the next page", async () => {
    const running = task("r1", "npm run dev", BackgroundTaskStatus.Running, null, -60, null);
    const older = Array.from({ length: 2 }, (_, i) => task(`o${i}`, `old ${i}`, BackgroundTaskStatus.Completed, 0, -200, -150 - i));
    tasks = [running, ...Array.from({ length: 10 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i)).reverse()];
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, 12) : SampleData.tasks(older, false, 13));
    const more = (): HTMLButtonElement | null => finished().querySelector<HTMLButtonElement>(".tasks-more");
    await Wait.until(() => expect(texts(".tasks-count")).toEqual(["1", "12"]));

    context.emit(EventName.BackgroundTaskUpdated, running.withEnd(BackgroundTaskStatus.Stopped, null, at(0)).toJson());
    await settle();
    expect(texts(".tasks-count")).toEqual(["13"]);
    more()!.click();
    await settle();

    await Wait.until(() => expect(titles(finished())).toHaveLength(13));
    expect(new Set(titles(finished())).size).toBe(13);
    expect([titles(finished())[0], titles(finished()).slice(-2), more(), texts(".tasks-count")])
      .toEqual(["npm run dev", ["old 0", "old 1"], null, ["13"]]);
  });

  it("retries a failed later page from its cursor and keeps the tasks it shows", async () => {
    tasks = Array.from({ length: 10 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i)).reverse();
    const asked: (string | null)[] = [];
    await create(undefined, t => {
      asked.push(BackgroundTaskListParams.fromJson(t).afterTaskId);
      if (Object.isNull(asked.at(-1)))
        return SampleData.tasks(tasks, true, 11);
      return asked.length > 2 ? SampleData.tasks([task("o0", "old 0", BackgroundTaskStatus.Completed, 0, -200, -150)], false, 11) : Promise.reject(new Error("The runtime is busy."));
    });
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));

    finished().querySelector<HTMLButtonElement>(".tasks-more")!.click();
    await settle();
    expect([texts(".tasks-error"), titles(finished()).length]).toEqual([["The runtime is busy."], 10]);
    (element().querySelector(".tasks-failure button") as HTMLButtonElement).click();
    await settle();

    await Wait.until(() => expect(titles(finished())).toHaveLength(11));
    expect([asked, texts(".tasks-error"), titles(finished()).slice(-2)]).toEqual([[null, "f0", "f0"], [], ["job 0", "old 0"]]);
  });

  it("counts nothing past the page once the chat's finished tasks are deleted, with no Finished and no Show more", async () => {
    const ended = Array.from({ length: 10 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i));
    tasks = [task("t1", "npm run dev", BackgroundTaskStatus.Running, null, -65, null), ...ended];
    await create(undefined, () => SampleData.tasks(tasks, true, 15));
    await Wait.until(() => expect(texts(".tasks-count")).toEqual(["1", "15"]));
    expect(finished().querySelector(".tasks-more")).not.toBeNull();

    context.emit(EventName.BackgroundTasksCleared, cleared(0, ended.length).toJson());
    await settle();
    await BackgroundTaskStoreService.of(context).loadMore(SampleData.conversation.id);

    expect([texts(".tasks-count"), deletes(), finished().querySelector(".tasks-more"), context.count(MethodName.BackgroundTaskList)])
      .toEqual([["1"], null, null, 1]);
  });

  it("ends a command the list cut with an ellipsis and shows it whole once its row opens", async () => {
    const whole = task("t7", "npm run build -- --project abc", BackgroundTaskStatus.Completed, 0, -60, -40, "built\n");
    tasks = [new BackgroundTask(whole.id, whole.chatId, whole.messageId, whole.kind, "npm run build -- --project a", whole.status, whole.exitCode, whole.startedAt,
      whole.endedAt, null, null, true)];
    await create(() => whole.toJson());
    await Wait.until(() => expect(titles(finished())).toEqual([`npm run build -- --project a${Resources.ellipsis}`]));

    (row(`npm run build -- --project a${Resources.ellipsis}`).querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();

    await Wait.until(() => expect(titles(finished())).toEqual(["npm run build -- --project abc"]));
    expect(row("npm run build -- --project abc").querySelector(".nol-tool-call-output")?.textContent).toBe("built");
    expect(BackgroundTaskIdParams.fromJson(context.parametersOf(MethodName.BackgroundTaskRead)!).taskId).toBe("t7");
  });

  it("asks before it deletes the chat's finished tasks, with the full count and Cancel first, and cancels by Cancel and Escape with the focus back on Delete", async () => {
    await create(undefined, () => SampleData.tasks(tasks, true, 15));
    await Wait.until(() => expect(texts(".tasks-count")).toEqual(["2", "15"]));
    expect(deletes().getAttribute("aria-label")).toBe(Resources.deleteFinishedTasksLabel);

    deletes().focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(dialog()?.textContent).toContain("Delete all 15 finished tasks?"));
    expect(dialog()?.textContent).toContain(Resources.deleteFinishedTasksText);
    await Wait.until(() => expect(document.activeElement?.closest(".nol-teamrun-cancel")).not.toBeNull());
    await answerDelete(".nol-teamrun-cancel");
    expect(document.activeElement).toBe(deletes());
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(dialog()).not.toBeNull());
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(dialog()).toBeNull());

    expect(document.activeElement).toBe(deletes());
    expect([context.count(MethodName.BackgroundTaskClearFinished), titles(finished())]).toEqual([0, ["false", "make"]]);
  });

  it("asks about a single finished task in its own words", async () => {
    tasks = [task("t3", "make", BackgroundTaskStatus.Completed, 0, -120, -100, "built\n")];
    await create();

    deletes().click();
    await Wait.until(() => expect(dialog()?.textContent).toContain(Resources.deleteFinishedTaskTitle));

    expect(dialog()?.textContent).toContain(Resources.deleteFinishedTaskText);
    await answerDelete(".nol-teamrun-cancel");
  });

  it("deletes the chat's finished tasks through the runtime, also while Finished is folded, with Delete off while it runs, then hides Finished with the focus on the next task", async () => {
    await create(undefined, undefined, false);
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    const answer = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskClearFinished, () => answer.promise);

    deletes().focus();
    await userEvent.keyboard("{Enter}");
    await answerDelete();
    expect(deletes().disabled).toBe(true);
    await Wait.until(() => expect(document.activeElement).toBe(document.body));
    expect(BackgroundTaskClearParams.fromJson(context.parametersOf(MethodName.BackgroundTaskClearFinished)!).toJson())
      .toEqual(new BackgroundTaskClearParams(SampleData.conversation.id, at(-10)).toJson());
    answer.resolve(cleared().toJson());
    await settle();

    expect([titles(running()), toggle(), deletes(), texts(".tasks-count")]).toEqual([["npm run dev", "npm test -- --watch"], null, null, ["2"]]);
    await Wait.until(() => expect(document.activeElement).toBe(one(".nol-tool-call-quiet-toggle", row("npm run dev"))));
    context.emit(EventName.BackgroundTaskUpdated, tasks[0]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await settle();
    expect(deletes().disabled).toBe(false);
  });

  it("takes the focus to the empty message once the chat's last tasks are deleted", async () => {
    tasks = [task("t3", "make", BackgroundTaskStatus.Completed, 0, -120, -100, "built\n")];
    await create();
    context.answer(MethodName.BackgroundTaskClearFinished, () => cleared(0, 1).toJson());

    deletes().focus();
    await userEvent.keyboard("{Enter}");
    await answerDelete();

    await Wait.until(() => expect(document.activeElement).toBe(one(".tasks-empty")));
    expect(texts(".tasks-empty")).toEqual([Resources.noBackgroundTasksText]);
  });

  it("shows why a delete failed under Finished's heading with Delete still on and focused, and drops it on the next try", async () => {
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(2));
    const answer = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskClearFinished, () => answer.promise);

    deletes().focus();
    await userEvent.keyboard("{Enter}");
    await answerDelete();
    await Wait.until(() => expect(document.activeElement).toBe(document.body));
    answer.reject(new Error("The runtime is busy."));
    await Wait.until(() => expect(texts(".tasks-delete-error")).toEqual(["The runtime is busy."]));
    await Wait.until(() => expect(document.activeElement).toBe(deletes()));
    expect([finished().querySelector(".tasks-delete-error")?.getAttribute("role"), deletes().disabled, titles(finished())])
      .toEqual(["alert", false, ["false", "make"]]);

    context.answer(MethodName.BackgroundTaskClearFinished, () => Promise.reject("The runtime stopped."));
    await deleteAsync();
    await Wait.until(() => expect(texts(".tasks-delete-error")).toEqual(["The runtime stopped."]));

    context.answer(MethodName.BackgroundTaskClearFinished, () => cleared().toJson());
    await deleteAsync();
    await Wait.until(() => expect(toggle()).toBeNull());
    expect(texts(".tasks-delete-error")).toEqual([]);
  });

  it("keeps a task that ended a millisecond after the delete's time though its end came before the delete's answer", async () => {
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(2));
    const answer = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskClearFinished, () => answer.promise);

    await deleteAsync();
    context.emit(EventName.BackgroundTaskUpdated, tasks[0]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0.001)).toJson());
    answer.resolve(cleared().toJson());
    await settle();

    expect([titles(running()), titles(finished()), texts(".tasks-count")]).toEqual([["npm test -- --watch"], ["npm run dev"], ["1", "1"]]);
  });

  it("deletes only the tasks its question counted, keeping one that ended while the question was open", async () => {
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(2));
    context.answer(MethodName.BackgroundTaskClearFinished, t => cleared((Date.parse(BackgroundTaskClearParams.fromJson(t).endedAt) - now) / 1000).toJson());

    deletes().click();
    await Wait.until(() => expect(dialog()?.textContent).toContain("Delete all 2 finished tasks?"));
    context.emit(EventName.BackgroundTaskUpdated, tasks[0]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await settle();
    expect(titles(finished())).toHaveLength(3);
    await answerDelete();

    await Wait.until(() => expect(titles(finished())).toEqual(["npm run dev"]));
    expect(texts(".tasks-count")).toEqual(["1", "1"]);
  });

  const finishedJobs = (count: number, name: string = "job", first: number = -50): BackgroundTask[] =>
    Array.from({ length: count }, (_, i) => task(`${name}${i}`, `${name} ${i}`, BackgroundTaskStatus.Completed, 0, -500, first - i, `${name} ${i} done\n`));
  const rowToggle = (command: string): HTMLButtonElement => one(".nol-tool-call-quiet-toggle", row(command));
  const moreButton = (): HTMLButtonElement => one(".tasks-more", finished());

  describe.each([ThemeMode.Light, ThemeMode.Dark])("finished tasks in %s mode", mode => {
    it.each([["pointer", true], ["keyboard", true], ["pointer", false], ["keyboard", false]])(
      "adds finished tasks below the previous rows twice by %s (fills the panel: %s)", async (input, fills) => {
        AppearanceFixture.apply(DefaultTheme.theme, mode);
        const size = Resources.finishedTasksShown;
        tasks = finishedJobs(size * 3 + 1);
        await create();
        const host = element();
        host.style.width = "22rem";
        host.style.height = fills ? "16rem" : "28rem";
        await settle();
        expect(host.scrollHeight > host.clientHeight).toBe(fills);
        for (const count of [size, size * 2]) {
          const button = moreButton();
          host.scrollTop = host.scrollHeight;
          await settle();
          if (input === "keyboard")
            button.focus();
          else
            await userEvent.hover(button);
          const previous = row(`job ${count - 1}`);
          const before = topOf(previous);
          if (input === "keyboard")
            await userEvent.keyboard("{Enter}");
          else
            await userEvent.click(button);
          await settle();
          expect(titles(finished())).toHaveLength(count + size);
          AppearanceFixture.expectPixels(topOf(previous), before);
          expect(topOf(row(`job ${count}`))).toBeGreaterThan(topOf(previous));
          if (input === "keyboard")
            expect(document.activeElement).toBe(rowToggle(`job ${count}`));
          host.scrollTop = host.scrollHeight;
          await settle();
          AppearanceFixture.expectPixels(host.getBoundingClientRect().bottom - moreButton().getBoundingClientRect().bottom,
            Number.parseFloat(getComputedStyle(host).paddingTop));
        }
      });

    it("releases the space holding a row after a task ends when the person scrolls without leaving the panel", async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      tasks = finishedJobs(8);
      await create();
      const host = element();
      host.style.width = "22rem";
      host.style.height = "24rem";
      await settle();
      const pointed = row("job 3");
      await userEvent.hover(pointed);
      const before = topOf(pointed);
      await startAsync("live", "live", 0);
      await endAsync("live", 1);
      AppearanceFixture.expectPixels(topOf(pointed), before);
      expect(host.scrollTop).toBeGreaterThan(10);
      host.scrollTop -= 10;
      await settle();
      AppearanceFixture.expectPixels(topOf(pointed), before + 10);
      host.scrollTop = 0;
      await settle();
      host.scrollTop = host.scrollHeight;
      await settle();
      expect(host.scrollTop).toBe(0);
      expect(titles(running())).toEqual(["live"]);
    });
  });

  const showRowsAsync = async (count: number): Promise<void> => {
    for (let rows = 2 * Resources.finishedTasksShown; rows < count + Resources.finishedTasksShown; rows += Resources.finishedTasksShown) {
      moreButton().click();
      await settle();
      expect(titles(finished())).toHaveLength(Math.min(rows, count));
    }
  };
  const endAsync = async (id: string, seconds: number): Promise<void> => {
    context.emit(EventName.BackgroundTaskUpdated, task(id, id, BackgroundTaskStatus.Completed, 0, -20, seconds).toJson());
    await settle();
  };

  it("keeps the finished task a person reads or has the focus in, and the ones above it, as newer ones end and the list is read again", async () => {
    tasks = finishedJobs(12);
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));
    rowToggle("job 9").click();
    await settle();
    const output = one(".nol-tool-call-output", row("job 9"));
    output.tabIndex = 0;
    output.focus();

    await endAsync("new 1", 1);
    await endAsync("new 2", 2);
    expect([document.activeElement === output, titles(finished()).length, titles(finished()).at(-1)]).toEqual([true, 12, "job 9"]);
    output.blur();
    await endAsync("new 3", 3);
    expect([titles(finished()).at(-1), texts(".nol-tool-call-output", row("job 9"))]).toEqual(["job 9", ["job 9 done"]]);

    rowToggle("job 9").click();
    rowToggle("job 9").focus();
    await settle();
    await endAsync("new 4", 4);
    tasks = [...[4, 3, 2, 1].map(t => task(`new ${t}`, `new ${t}`, BackgroundTaskStatus.Completed, 0, -20, t)), ...tasks];
    context.emit(EventName.StateInvalidated, null);
    await settle();
    expect([document.activeElement === rowToggle("job 9"), titles(finished()).at(-1)]).toEqual([true, "job 9"]);
  });

  it("keeps the task being read, its output and the focus past the first page as the list is read again", async () => {
    tasks = finishedJobs(Resources.backgroundTaskPageSize);
    const count = Resources.backgroundTaskPageSize + 11;
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, count)
      : SampleData.tasks(finishedJobs(11, "old", -200), false, count));
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));
    await showRowsAsync(count);
    expect(finished().querySelector(".tasks-more")).toBeNull();
    rowToggle("old 10").click();
    rowToggle("old 10").focus();
    await settle();

    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(context.count(MethodName.BackgroundTaskList)).toBe(3));
    await settle();

    expect([document.activeElement === rowToggle("old 10"), texts(".nol-tool-call-output", row("old 10")), titles(finished()).at(-1), texts(".tasks-count")])
      .toEqual([true, ["old 10 done"], "old 10", [`${count}`]]);
  });

  it("says there are no tasks once a clear follows a page that failed", async () => {
    tasks = finishedJobs(10);
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, 40)
      : Promise.reject(new Error("The runtime is busy.")));
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));
    moreButton().click();
    await settle();
    expect(texts(".tasks-error")).toEqual(["The runtime is busy."]);

    context.emit(EventName.BackgroundTasksCleared, cleared(0, 40).toJson());
    await settle();

    expect([texts(".tasks-error"), element().querySelector(".tasks-failure"), texts(".tasks-empty")]).toEqual([[], null, [Resources.noBackgroundTasksText]]);
  });

  it("lets the last finished task go as a newer one ends when nobody reads it, also while Finished is folded", async () => {
    tasks = finishedJobs(12);
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));

    await endAsync("new 1", 1);
    expect(titles(finished()).at(-1)).toBe("job 8");
    rowToggle("job 8").click();
    await settle();
    toggle().click();
    await settle();
    await endAsync("new 2", 2);
    await openFinished();

    expect([titles(finished()).length, titles(finished()).at(-1)]).toEqual([10, "job 7"]);
  });

  it("keeps the finished task being read as the tasks held under the pointer move to Finished", async () => {
    tasks = [task("live", "live", BackgroundTaskStatus.Running, null, -20, null), ...finishedJobs(10)];
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));
    rowToggle("job 9").click();
    await settle();
    element().dispatchEvent(new PointerEvent("pointerenter"));
    await endAsync("live", 1);
    expect(titles(running())).toEqual(["live"]);

    element().dispatchEvent(new PointerEvent("pointerleave"));
    await settle();

    expect([titles(finished())[0], titles(finished()).at(-1)]).toEqual(["live", "job 9"]);
  });

  it("shows ten more each time, from the rows it holds and the next page together, also after a page that failed", async () => {
    tasks = finishedJobs(15);
    const older = finishedJobs(30, "old", -200);
    let next: () => JsonValue | Promise<JsonValue> = () => Promise.reject(new Error("The runtime is busy."));
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, 45) : next());
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));
    await endAsync("new 1", 1);

    moreButton().click();
    await settle();
    expect([titles(finished()).length, texts(".tasks-error")]).toEqual([16, ["The runtime is busy."]]);
    moreButton().click();
    await settle();
    expect([titles(finished()).length, texts(".tasks-error")]).toEqual([16, ["The runtime is busy."]]);
    next = () => SampleData.tasks(older, false, 46);
    one<HTMLButtonElement>(".tasks-failure button").click();
    await settle();
    expect([titles(finished()).length, titles(finished()).at(-1), texts(".tasks-error")]).toEqual([26, "old 9", []]);
    moreButton().click();
    await settle();

    expect([titles(finished()).length, context.count(MethodName.BackgroundTaskList)]).toEqual([36, 4]);
    expect(document.activeElement).toBe(rowToggle("old 10"));
  });

  for (const count of [100, 95])
    it(`shows ten more with one click after a read of the list that failed, with ${count % 10} of its ${count} rows left`, async () => {
      tasks = finishedJobs(count);
      const older = finishedJobs(20, "old", -200);
      const shownRows = count - count % 10;
      let first: () => JsonValue | Promise<JsonValue> = () => SampleData.tasks(tasks, true, count + older.length);
      const answer = first;
      await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? first() : SampleData.tasks(older, false, count + older.length));
      await Wait.until(() => expect(titles(finished())).toHaveLength(10));
      await showRowsAsync(shownRows);
      first = () => Promise.reject(new Error("The runtime is busy."));
      context.emit(EventName.StateInvalidated, null);
      await Wait.until(() => expect(texts(".tasks-error")).toEqual(["The runtime is busy."]));
      first = answer;

      moreButton().click();
      await Wait.until(() => expect(titles(finished())).toHaveLength(shownRows + 10));

      expect([titles(finished()).at(-1), texts(".tasks-error"), context.count(MethodName.BackgroundTaskList)]).toEqual([`old ${shownRows + 9 - count}`, [], 4]);
    });

  it("keeps the focus on Show more while a page loads and after it failed, and asks once though it's pressed twice", async () => {
    tasks = finishedJobs(10);
    const pages = new HeldAnswers();
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, 40) : pages.next());
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));
    const more = moreButton();

    more.focus();
    more.click();
    await settle();
    more.click();
    await settle();
    expect([document.activeElement === more, more.getAttribute("aria-disabled"), pages.count]).toEqual([true, "true", 1]);
    pages.reject(0, new Error("The runtime is busy."));
    await Wait.until(() => expect(texts(".tasks-error")).toEqual(["The runtime is busy."]));
    await settle();

    expect([document.activeElement === more, more.getAttribute("aria-disabled")]).toEqual([true, null]);
  });

  it("gives the focus to the first older task though a newer one ended while its page loaded, and leaves a focus the person moved", async () => {
    tasks = finishedJobs(10);
    const pages = new HeldAnswers();
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, 40) : pages.next());
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));

    moreButton().focus();
    moreButton().click();
    await settle();
    await endAsync("new 1", 1);
    pages.resolve(0, SampleData.tasks(finishedJobs(12, "old", -200), true, 41));
    await Wait.until(() => expect(document.activeElement).toBe(rowToggle("old 0")));
    expect(titles(finished()).at(-1)).toBe("old 9");
    moreButton().focus();
    moreButton().click();
    await settle();
    const elsewhere = document.body.appendChild(document.createElement("textarea"));
    elsewhere.focus();
    pages.resolve(1, SampleData.tasks(finishedJobs(18, "older", -300), false, 41));
    await Wait.until(() => expect(titles(finished()).at(-1)).toBe("older 7"));
    await settle();

    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it("shows no more and moves no focus when the chat changed while a page loaded", async () => {
    tasks = finishedJobs(10);
    const others = finishedJobs(12, "lint").map(t => new BackgroundTask(t.id, "c2", "r9", "codex", t.command, t.status, 0, t.startedAt, t.endedAt, ""));
    const pages = new HeldAnswers();
    await create(undefined, t => {
      const asked = BackgroundTaskListParams.fromJson(t);
      return !Object.isNull(asked.afterTaskId) ? pages.next() : asked.chatId === "c2" ? SampleData.tasks(others) : SampleData.tasks(tasks, true, 40);
    });
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));
    const store = ChatStoreService.of(context);

    moreButton().click();
    await settle();
    await store.conversationInView("c2");
    store.conversationOutOfView(SampleData.conversation.id);
    await Wait.until(() => expect(titles(finished())[0]).toBe("lint 0"));
    pages.resolve(0, SampleData.tasks(finishedJobs(12, "old", -200), true, 40));
    await settle();
    expect([titles(finished()).length, element().contains(document.activeElement)]).toEqual([10, false]);

    await store.conversationInView(SampleData.conversation.id);
    store.conversationOutOfView("c2");
    await Wait.until(() => expect(titles(finished())[0]).toBe("job 0"));
    moreButton().click();
    moreButton().click();
    await settle();
    const shown = titles(finished()).length;
    pages.resolve(1, SampleData.tasks([], false, 22));
    await settle();
    expect([shown, titles(finished()).length]).toEqual([20, 22]);
  });

  it("shows no more when another window cleared the last task shown while a page loaded", async () => {
    tasks = finishedJobs(10);
    const pages = new HeldAnswers();
    await create(undefined, t => Object.isNull(BackgroundTaskListParams.fromJson(t).afterTaskId) ? SampleData.tasks(tasks, true, 40) : pages.next());
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));

    moreButton().click();
    await settle();
    context.emit(EventName.BackgroundTasksCleared, cleared(-55, 35).toJson());
    pages.resolve(0, SampleData.tasks([], false, 5));
    await settle();

    expect([titles(finished()).at(-1), element().contains(document.activeElement)]).toEqual(["job 4", false]);
  });

  it.each([[".tasks-finished .tasks-toggle", true], [".tasks-delete", true], [".tasks-more", true], [".tasks-finished .tasks-toggle", false], [".tasks-delete", false], [".tasks-more", false]])(
    "moves the focus from %s to what remains once Finished leaves, with a running task: %s", async (selector, runs) => {
      const followed = followSetting(Resources.showFinishedTasksSetting, true);
      tasks = [...runs ? [task("live", "live", BackgroundTaskStatus.Running, null, -20, null)] : [], ...finishedJobs(12)];
      await create();
      await Wait.until(() => expect(titles(finished())).toHaveLength(10));
      const left = (): HTMLElement => runs ? rowToggle("live") : one(".tasks-empty");

      one(selector).focus();
      followed.changeSetting(Resources.showFinishedTasksSetting, false);
      await settle();
      expect([toggle(), document.activeElement === left()]).toEqual([null, true]);
      followed.changeSetting(Resources.showFinishedTasksSetting, true);
      await settle();
      one(selector).focus();
      context.emit(EventName.BackgroundTasksCleared, cleared(0, 12).toJson());
      await settle();

      expect([toggle(), document.activeElement === left()]).toEqual([null, true]);
    });

  it("moves the focus from Show more to Finished's heading once nothing older is left", async () => {
    tasks = finishedJobs(12);
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(10));

    moreButton().focus();
    context.emit(EventName.BackgroundTasksCleared, cleared(-58, 4).toJson());
    await settle();

    expect([titles(finished()).at(-1), document.activeElement]).toEqual(["job 7", toggle()]);
  });

  it("drops the tasks another window cleared, with a stop's refusal, and ignores another chat's clear", async () => {
    await create();
    await Wait.until(() => expect(titles(finished())).toHaveLength(2));
    context.fail(MethodName.BackgroundTaskStop, "The task could not be stopped.");
    cancel("npm run dev").click();
    await settle();
    expect(texts("[role='alert']", row("npm run dev"))).toEqual(["The task could not be stopped."]);
    context.emit(EventName.BackgroundTaskUpdated, tasks[0]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());

    context.emit(EventName.BackgroundTasksCleared, new BackgroundTasksClearedPayload("c2", at(0), 1).toJson());
    await settle();
    expect(titles(finished())).toHaveLength(3);
    context.emit(EventName.BackgroundTasksCleared, cleared(0, 3).toJson());
    await settle();

    expect([titles(running()), titles(finished())]).toEqual([["npm test -- --watch"], []]);
    expect(element().querySelectorAll("[role='alert']")).toHaveLength(0);
    expect([...BackgroundTaskStoreService.of(context).stopErrors().keys()]).toEqual([]);
  });

  it("shows a task that starts and its live output, and ignores another chat's", async () => {
    await create();
    await Wait.until(() => expect(titles(element())).toHaveLength(4));
    const started = task("t5", "tail -f log", BackgroundTaskStatus.Running, null, 0, null);

    context.emit(EventName.BackgroundTaskUpdated, started.toJson());
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload(SampleData.conversation.id, "t5", "first\n").toJson());
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload(SampleData.conversation.id, "t5", "second\n").toJson());
    context
      .emit(EventName.BackgroundTaskUpdated, new BackgroundTask("t6", "c2", "r9", "codex", "elsewhere", BackgroundTaskStatus.Running, null, at(0), null, "").toJson());
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload("c2", "t6", "x").toJson());
    await settle();
    (row("tail -f log").querySelector(".nol-tool-call-quiet-toggle") as HTMLButtonElement).click();
    await settle();

    expect(titles(running())).toEqual(["npm run dev", "npm test -- --watch", "tail -f log"]);
    expect(texts(".tasks-count", running())).toEqual(["3"]);
    expect(row("tail -f log").querySelector(".nol-tool-call-output")?.textContent).toBe("first\nsecond");
  });

  it("stays where it is as tasks start, at its start and after the person scrolled", async () => {
    const host = await createScrollingAsync();
    expect(host.scrollHeight).toBeGreaterThan(host.clientHeight);

    await startAsync("n1", "tail -f log", 0);
    expect(host.scrollTop).toBe(0);

    host.scrollTop = 200;
    await settle();
    await startAsync("n2", "watch", 1);
    expect(host.scrollTop).toBe(200);
  });

  it("keeps the rows under the pointer in place as a task above them starts, ends, is deleted or grows its output, also under an open task, and lets go once the pointer leaves", async () => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Dark);
    tasks = [task("t1", "npm run dev", BackgroundTaskStatus.Running, null, -65, null, "one\n"), task("t2", "watch", BackgroundTaskStatus.Running, null, -60, null, "one\n"),
      ...Array.from({ length: 4 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i, "built\n"))];
    await create();
    const host = element();
    host.style.width = "22rem";
    host.style.height = "45rem";
    for (const command of ["npm run dev", "job 2"])
      one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row(command)).click();
    await settle();
    expect(host.scrollHeight).toBe(host.clientHeight);
    const pointed = one(".nol-tool-call-quiet-toggle", row("job 1"));
    await userEvent.hover(pointed);
    await settle();
    const top = topOf(row("job 1"));
    const expectStill = async (): Promise<void> => {
      await settle();
      AppearanceFixture.expectPixels(topOf(row("job 1")), top);
    };

    await startAsync("n1", "serve", 0);
    await expectStill();
    context.emit(EventName.BackgroundTaskOutput, new BackgroundTaskOutputPayload(SampleData.conversation.id, "t1", "two\nthree\nfour\n").toJson());
    await expectStill();
    context.emit(EventName.BackgroundTaskUpdated, tasks[1]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await expectStill();
    expect(running().contains(row("watch"))).toBe(true);
    expect([texts(".tasks-count"), row("watch").querySelector(".nol-tool-call-quiet-sign")?.textContent?.trim()]).toEqual([["2", "5"], "check_circle"]);

    await userEvent.unhover(pointed);
    await userEvent.hover(document.body, { position: { x: 700, y: 5 } });
    await settle();
    expect(titles(finished())[0]).toBe("watch");
    expect(host.scrollTop).toBe(host.scrollHeight - host.clientHeight > 0 ? host.scrollTop : 0);
  });

  it("keeps the first row in view in place as rows above it leave, with no pointer over the panel", async () => {
    tasks = [...Array.from({ length: 6 }, (_, i) => task(`t${i}`, `make ${i}`, BackgroundTaskStatus.Running, null, -100 + i, null)),
      ...Array.from({ length: 10 }, (_, i) => task(`f${i}`, `job ${i}`, BackgroundTaskStatus.Completed, 0, -100, -50 + i))];
    await create();
    const host = element();
    host.style.width = "16rem";
    host.style.height = "12rem";
    await settle();
    host.scrollTop = topOf(row("make 4"));
    await settle();
    const top = topOf(row("make 4"));

    context.emit(EventName.BackgroundTaskUpdated, tasks[1]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await settle();

    expect(titles(running())).toHaveLength(5);
    AppearanceFixture.expectPixels(topOf(row("make 4")), top);
  });

  it("opens another chat's tasks at their start, though the person scrolled down in the chat before", async () => {
    const others = Array.from({ length: 30 }, (_, i) => new BackgroundTask(`o${i}`, "c2", "r9", "codex", `lint ${i}`, BackgroundTaskStatus.Running, null, at(-100 + i), null, ""));
    const host = await createScrollingAsync(t => SampleData.tasks(BackgroundTaskListParams.fromJson(t).chatId === "c2" ? others : tasks));
    host.scrollTop = 200;
    await settle();

    const store = ChatStoreService.of(context);
    await store.conversationInView("c2");
    store.conversationOutOfView(SampleData.conversation.id);
    await Wait.until(() => expect(titles(running()).at(-1)).toBe("lint 29"));
    await settle();

    expect(host.scrollTop).toBe(0);
  });

  it("keeps the person's place while its view is out of the page, as when its dock collapses, as tasks start meanwhile and after", async () => {
    const host = await createScrollingAsync();
    await startAsync("n1", "tail -f log", 0);
    host.scrollTop = 200;
    await settle();
    const parent = host.parentElement;

    host.remove();
    await startAsync("n2", "watch", 1);
    parent?.append(host);
    await settle();
    await startAsync("n3", "serve", 2);

    expect([host.isConnected, host.scrollTop]).toEqual([true, 200]);
  });

  it("scrolls to a task the person moved to the background, the last of two moved from one reply, but not after a move that failed", async () => {
    const host = await createScrollingAsync();
    const store = ChatStoreService.of(context);
    const reply = SampleData.wake("r1", SampleData.conversation.id, 1, "Run it");
    await startAsync("n0", "watch", 0);
    host.scrollTop = 0;
    await settle();

    context.fail(MethodName.MessageCommandMove, "The command ended.");
    expect(await store.moveCommand(reply, 1)).toBe(false);
    await startAsync("n1", "lint", 1);
    expect(host.scrollTop).toBe(0);

    context.answer(MethodName.MessageCommandMove, () => null);
    expect([await store.moveCommand(reply, 1), await store.moveCommand(reply, 2)]).toEqual([true, true]);
    context.emit(EventName.BackgroundTaskUpdated, task("n2", "serve", BackgroundTaskStatus.Running, null, 2, null).toJson());
    context.emit(EventName.BackgroundTaskUpdated, task("n3", "tail -f log", BackgroundTaskStatus.Running, null, 3, null).toJson());
    await Wait.until(() => expect(titles(running()).at(-1)).toBe("tail -f log"));
    await settle();

    expect(host.scrollTop).toBeGreaterThan(0);
    expect(row("tail -f log").getBoundingClientRect().bottom).toBeLessThanOrEqual(host.getBoundingClientRect().bottom + 1);
    expect(BackgroundTaskStoreService.of(context).takeMoved(SampleData.conversation.id)).toBeNull();
  });

  describe("asked for a reply's tasks", () => {
    const other = (id: string, command: string, started: number, ended: number | null): BackgroundTask =>
      new BackgroundTask(id, SampleData.conversation.id, "r2", "codex", command,
        Object.isNull(ended) ? BackgroundTaskStatus.Running : BackgroundTaskStatus.Completed, Object.isNull(ended) ? null : 0, at(started),
        Object.isNull(ended) ? null : at(ended), "");
    const markedTitles = (): string[] => titles(element()).filter(t => row(t).classList.contains("task-marked"));
    const isInside = (inner: HTMLElement): boolean => {
      const box = inner.getBoundingClientRect();
      const view = element().getBoundingClientRect();
      return box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
    };
    const ask = (...messageIds: string[]): void => BackgroundTaskStoreService.of(context).askFor(SampleData.conversation.id, messageIds);

    it("scrolls to the reply's newest running task, marks all it runs and no other reply's, and puts the focus on the newest", async () => {
      const all = [...Array.from({ length: 30 }, (_, i) => task(`t${i}`, `make ${i}`, BackgroundTaskStatus.Running, null, -100 + i, null)),
        other("o2", "lint", -87.5, null), other("o1", "serve", -88.5, null), other("o0", "build", -110, -105)];
      const host = await createScrollingAsync(() => SampleData.tasks(all));
      expect(isInside(row("lint"))).toBe(false);

      ask("r2");
      await settle();

      expect(markedTitles()).toEqual(["serve", "lint"]);
      expect(isInside(row("lint"))).toBe(true);
      expect(row("lint").contains(host.ownerDocument.activeElement)).toBe(true);
      expect(BackgroundTaskStoreService.of(context).asked()).toBeNull();
      const top = host.scrollTop;
      await startAsync("n1", "watch", 1);
      expect(host.scrollTop).toBe(top);
    });

    it("shows the reply's task that ended just before under Finished, opening it and the ones past the first ten", async () => {
      tasks = [...Array.from({ length: 12 }, (_, i) => task(`f${i}`, `old ${i}`, BackgroundTaskStatus.Completed, 0, -100 + i, -50 + i)),
        other("o1", "first", -200, -190), other("o2", "build", -180, -170)];
      await create(undefined, undefined, false);
      expect(toggle().getAttribute("aria-expanded")).toBe("false");

      ask("r2");
      await settle();

      expect(toggle().getAttribute("aria-expanded")).toBe("true");
      expect(markedTitles()).toEqual(["build"]);
      expect(row("build").contains(element().ownerDocument.activeElement)).toBe(true);
    });

    it("waits until its view shows and its chat is the open one, and asks nothing for a reply with no task", async () => {
      tasks = [...tasks, other("o1", "serve", -3, null)];
      shown.set(false);
      await create();
      ask("r9");
      expect(BackgroundTaskStoreService.of(context).asked()).toBeNull();
      BackgroundTaskStoreService.of(context).askFor(SampleData.conversation.id, ["r2"]);
      await settle();
      expect(markedTitles()).toEqual([]);

      shown.set(true);
      await settle();
      expect(markedTitles()).toEqual(["serve"]);
    });

    it("marks a task for a moment, from the start again when it's asked for once more, and drops an ask whose task was cleared", async () => {
      tasks = [...tasks, other("o1", "serve", -3, null)];
      await create();
      ask("r2");
      await settle();
      const mark = (): Animation => {
        const found = row("serve").getAnimations()[0];
        if (Object.isUndefined(found))
          throw new Error("The row plays no mark.");
        return found;
      };
      mark().pause();
      mark().currentTime = 1000;
      ask("r2");
      await settle();
      expect(mark().currentTime).toBe(0);

      clock.advance(Resources.taskMarkMilliseconds - 1);
      await settle();
      expect(markedTitles()).toEqual(["serve"]);
      clock.advance(1);
      await settle();
      expect(markedTitles()).toEqual([]);

      shown.set(false);
      ask("r2");
      context.emit(EventName.BackgroundTaskUpdated, other("o1", "serve", -3, -1).toJson());
      context.emit(EventName.BackgroundTasksCleared, cleared().toJson());
      shown.set(true);
      await settle();
      expect(BackgroundTaskStoreService.of(context).asked()).toBeNull();
      expect(element().ownerDocument.activeElement).toBe(one(".nol-tool-call-quiet-toggle", row("npm test -- --watch")));
    });

    it("doesn't mark a task again whose row left while it was marked and came back after the mark's time", async () => {
      tasks = [...tasks, other("o2", "lint", -8, -7)];
      await create();
      ask("r2");
      await settle();
      expect(markedTitles()).toEqual(["lint"]);

      await userEvent.click(toggle());
      await settle();
      clock.advance(Resources.taskMarkMilliseconds);
      await userEvent.click(toggle());
      await settle();

      expect(row("lint").isConnected).toBe(true);
      expect(markedTitles()).toEqual([]);
    });
  });

  it("hides Finished and Delete with Show finished tasks off, saying nothing runs once it doesn't, and brings the tasks and their output back when it's on again", async () => {
    const followed = followSetting(Resources.showFinishedTasksSetting, false);
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    expect([toggle(), deletes(), titles(element())]).toEqual([null, null, ["npm run dev", "npm test -- --watch"]]);
    BackgroundTaskStoreService.of(context).askFor(SampleData.conversation.id, ["r1"]);
    await settle();
    expect(element().querySelectorAll(".task-marked")).toHaveLength(2);

    cancel("npm run dev").focus();
    context.emit(EventName.BackgroundTaskUpdated, tasks[0]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await settle();
    expect(document.activeElement).toBe(one(".nol-tool-call-quiet-toggle", row("npm test -- --watch")));
    context.emit(EventName.BackgroundTaskUpdated, tasks[2]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    await settle();
    expect(texts(".tasks-empty")).toEqual([Resources.noRunningTasksText]);
    expect(document.activeElement).toBe(one(".tasks-empty"));
    BackgroundTaskStoreService.of(context).askFor(SampleData.conversation.id, ["r1"]);
    expect(BackgroundTaskStoreService.of(context).asked()).toBeNull();

    followed.changeSetting(Resources.showFinishedTasksSetting, true);
    await openFinished();
    expect(titles(finished())).toHaveLength(4);
    one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row("make")).click();
    await settle();
    expect(texts(".nol-tool-call-output", row("make"))).toEqual(["built"]);
  });

  it("says a chat has no background tasks with Show finished tasks off too", async () => {
    followSetting(Resources.showFinishedTasksSetting, false);
    tasks = [];
    await create();

    expect(texts(".tasks-empty")).toEqual([Resources.noBackgroundTasksText]);
  });

  it("limits an open task's command to 8 lines and its output to 16, each scrolling by itself, the output from its end", async () => {
    const lines = (count: number, word: string): string => Array.from({ length: count }, (_, i) => `${word} ${i}`).join("\n");
    tasks = [new BackgroundTask("t7", SampleData.conversation.id, "r1", "claude", lines(30, "echo"), BackgroundTaskStatus.Running, null, at(-3), null, lines(60, "line"), null, false, "Check it all")];
    await create();
    element().style.width = "30rem";
    one<HTMLButtonElement>(".nol-tool-call-quiet-toggle", row("Check it all")).click();
    await settle();
    const command = one(".nol-tool-call-input pre", row("Check it all"));
    const output = one(".nol-tool-call-output", row("Check it all"));

    AppearanceFixture.expectPixels(output.clientHeight, command.clientHeight * 2);
    AppearanceFixture.expectPixels(command.clientHeight, command.scrollHeight * 8 / 30);
    expect(command.scrollTop).toBe(0);
    await Wait.until(() => expect(output.scrollHeight - output.clientHeight - output.scrollTop).toBeLessThan(1));
  });

  it("keeps the scroll place for a later task of a reply whose command moved while the panel showed another chat", async () => {
    const host = await createScrollingAsync();
    const store = ChatStoreService.of(context);
    const reply = SampleData.wake("r1", SampleData.conversation.id, 1, "Run it");
    await startAsync("n0", "watch", 0);
    host.scrollTop = 0;
    await settle();
    await store.conversationInView("c2");
    store.conversationOutOfView(SampleData.conversation.id);
    await settle();

    context.answer(MethodName.MessageCommandMove, () => null);
    expect(await store.moveCommand(reply, 1)).toBe(true);
    context.emit(EventName.BackgroundTaskUpdated, task("n1", "lint", BackgroundTaskStatus.Running, null, 1, null).toJson());
    await store.conversationInView(SampleData.conversation.id);
    store.conversationOutOfView("c2");
    await Wait.until(() => expect(titles(running()).at(-1)).toBe("lint"));
    await settle();
    host.scrollTop = 0;
    await settle();
    await startAsync("n2", "serve", 2);

    expect(host.scrollTop).toBe(0);
  });

  it.each([BackgroundTaskStatus.Running, BackgroundTaskStatus.Completed])("shows a clipped name on keyboard focus and hides it when it fits, %s", async status => {
    const title = "Check the links in the release guide";
    const done = status === BackgroundTaskStatus.Completed;
    tasks = [new BackgroundTask("t7", SampleData.conversation.id, "r1", "claude", "npm run check-links", status, done ? 0 : null, at(-3),
      done ? at(-1) : null, "checking", null, false, title), task("t8", "npm run lint", status, done ? 0 : null, -9, done ? -8 : null)];
    await create();
    element().style.width = "16rem";
    await settle();
    const label = one<HTMLElement>(".nol-tool-call-title", row(title));
    const button = one<HTMLElement>(".nol-tool-call-quiet-toggle", row(title));
    const tooltip = (): Element | null => document.querySelector(".cdk-overlay-container nol-tooltip");
    expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    button.focus();
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await Wait.until(() => expect(tooltip()?.textContent?.trim()).toBe(title));

    button.blur();
    await Wait.until(() => expect(tooltip()).toBeNull());

    element().style.width = "42rem";
    await Wait.until(() => expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth));
    button.focus();
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await settle();
    expect([document.activeElement === button, tooltip()]).toEqual([true, null]);
    button.blur();
    element().style.width = "16rem";
    await Wait.until(() => expect(label.scrollWidth).toBeGreaterThan(label.clientWidth));
    expect(await HoverTooltip.readAsync(button)).toBe(title);
  });

  it("keeps a command used as the name from covering the panel and keeps the full command in the open row", async () => {
    const command = "npm test " + "--project sample ".repeat(200) + "--watch";
    const title = "npm test " + "--project sample ".repeat(11) + "--pr…";
    tasks = [task("t7", command, BackgroundTaskStatus.Running, null, -3, null)];
    await create();
    element().style.width = "16rem";
    element().style.height = "24rem";
    await settle();
    const button = one<HTMLElement>(".nol-tool-call-quiet-toggle", row(title));
    await userEvent.hover(button);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
    const tooltip = one<HTMLElement>(".cdk-overlay-container nol-tooltip", document.body);
    expect(tooltip.textContent?.trim()).toBe(title);
    expect(tooltip.getBoundingClientRect().height).toBeLessThan(element().clientHeight / 2);
    button.click();
    await settle();
    expect(row(title).textContent).toContain(command);
  });

  it("names a task by what it is for, with its command in its details and no tooltip when the name fits, and a task with no description by its command", async () => {
    const described = new BackgroundTask("t7", SampleData.conversation.id, "r1", "claude", "mk(){ printf '%s' \"$2\" > d.md; }; mk a b",
      BackgroundTaskStatus.Running, null, at(-3), null, "", null, false, "File the browser issues");
    tasks.push(described, task("t8", "npm run lint", BackgroundTaskStatus.Running, null, -2, null));
    await create();

    expect(titles(running()).slice(-2)).toEqual(["File the browser issues", "npm run lint"]);
    const named = row("File the browser issues");
    const label = one<HTMLElement>(".nol-tool-call-title", named);
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
    const tip = Required.of(getDebugNode(one(".nol-tool-call-quiet-toggle", named))).injector.get(TooltipDirective);
    tip.show();
    expect(tip.isShown).toBe(false);
    one<HTMLElement>(".nol-tool-call-quiet-toggle", row("File the browser issues")).click();
    await settle();
    expect(row("File the browser issues").querySelector(".nol-tool-call-input")?.textContent).toContain("mk(){ printf");
    one<HTMLElement>(".nol-tool-call-quiet-toggle", row("npm run lint")).click();
    await settle();
    expect(texts(".nol-tool-call-input pre", row("npm run lint"))).toEqual(["npm run lint"]);
  });

  it.each([
    { name: "a task named by its command", title: `npm run build -- --project ${"a".repeat(80)}`, description: null },
    { name: "a task named by what it is for", title: "File the browser issues for the next release", description: "File the browser issues for the next release" }
  ])("closes the tooltip of $name as its row opens, shows none over the open row by pointer or keyboard, its name whole, and shows it again once the row folds", async ({ title, description }) => {
    const command = `npm run build -- --project ${"a".repeat(80)}`;
    tasks = [new BackgroundTask("t7", SampleData.conversation.id, "r1", "claude", command, BackgroundTaskStatus.Running, null, at(-3), null, "built\n", null, false, description)];
    await create();
    element().style.width = "16rem";
    await settle();
    const rowToggle = (): HTMLElement => one(".nol-tool-call-quiet-toggle", row(title));
    const tooltip = (): TooltipDirective =>
      Required.of(getDebugNode(rowToggle())).injector.get(TooltipDirective);
    const shownText = (): string | null => document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
    await userEvent.hover(rowToggle());
    await Wait.until(() => expect(shownText()).toBe(title));

    rowToggle().click();
    await settle();
    expect([expandedOf(title), shownText(), row(title).textContent?.includes(command)]).toEqual(["true", null, true]);
    tooltip().show();
    expect([tooltip().isShown, shownText()]).toEqual([false, null]);
    rowToggle().focus();
    await userEvent.tab();
    await userEvent.tab({ shift: true });
    await settle();
    expect([document.activeElement === rowToggle(), shownText()]).toEqual([true, null]);
    await expect.element(page.getByRole("button", { name: new RegExp(`^${title} ?, Running ?, 3\\.0s$`, "u") })).toHaveAttribute("aria-expanded", "true");

    await userEvent.unhover(rowToggle());
    rowToggle().click();
    await settle();
    expect(expandedOf(title)).toBe("false");
    expect(await HoverTooltip.readAsync(rowToggle())).toBe(title);
  });

  it("stops a task through the runtime with no Stop while it stops, then shows it Stopped under Finished", async () => {
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    const answer = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskStop, () => answer.promise);

    cancel("npm test -- --watch").click();
    await settle();
    expect(BackgroundTaskIdParams.fromJson(context.parametersOf(MethodName.BackgroundTaskStop)!).taskId).toBe("t2");
    expect([cancel("npm test -- --watch"), cancel("npm run dev").disabled]).toEqual([null, false]);
    answer.resolve(tasks[2]!.withEnd(BackgroundTaskStatus.Stopped, null, at(0)).toJson());
    await settle();

    expect([titles(running()), titles(finished())]).toEqual([["npm run dev"], ["npm test -- --watch", "false", "make"]]);
    expect(stateOf("npm test -- --watch")).toBe("Stopped");
    expect(cancel("npm test -- --watch")).toBeNull();
  });

  it("keeps the focus on a task stopped from its Stop, on its toggle while it stops and under Finished once stopped, or on Finished's toggle while Finished is folded", async () => {
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    const answer = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskStop, () => answer.promise);
    const taskToggle = (command: string): HTMLElement | null => row(command).querySelector<HTMLElement>(Resources.taskToggleSelector);

    cancel("npm run dev").focus();
    cancel("npm run dev").click();
    await settle();
    expect(document.activeElement).toBe(taskToggle("npm run dev"));
    expect(running().contains(document.activeElement)).toBe(true);
    answer.resolve(tasks[0]!.withEnd(BackgroundTaskStatus.Stopped, null, at(0)).toJson());
    await settle();
    expect(finished().contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(taskToggle("npm run dev"));

    toggle().click();
    await settle();
    context.answer(MethodName.BackgroundTaskStop, () => tasks[2]!.withEnd(BackgroundTaskStatus.Stopped, null, at(0)).toJson());
    cancel("npm test -- --watch").focus();
    cancel("npm test -- --watch").click();
    await settle();

    expect(titles(running())).toEqual([]);
    expect(document.activeElement).toBe(toggle());
  });

  it("drops a stop's answer for a task that ended and was cleared while it waited", async () => {
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    const answer = new DeferredResponse();
    const refused = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskStop, t => BackgroundTaskIdParams.fromJson(t).taskId === "t1"
      ? answer.promise
      : refused.promise.then(() => Promise.reject(new Error("Background task t2 was not found."))));

    cancel("npm run dev").click();
    cancel("npm test -- --watch").click();
    await settle();
    for (const index of [0, 2])
      context.emit(EventName.BackgroundTaskUpdated, tasks[index]!.withEnd(BackgroundTaskStatus.Completed, 0, at(0)).toJson());
    context.emit(EventName.BackgroundTasksCleared, cleared(0, 4).toJson());
    answer.resolve(tasks[0]!.toJson());
    refused.resolve(null);
    await settle();

    expect([titles(running()), titles(finished())]).toEqual([[], []]);
    expect(element().querySelectorAll("[role='alert']")).toHaveLength(0);
    expect([...BackgroundTaskStoreService.of(context).stopErrors().keys()]).toEqual([]);
  });

  it("drops a stop's answer and refusal for a task whose chat was deleted while they waited", async () => {
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    const store = BackgroundTaskStoreService.of(context);
    const answer = new DeferredResponse();
    const refused = new DeferredResponse();
    context.answer(MethodName.BackgroundTaskStop, t => BackgroundTaskIdParams.fromJson(t).taskId === "t1"
      ? answer.promise
      : refused.promise.then(() => Promise.reject(new Error("Background task t2 was not found."))));

    cancel("npm run dev").click();
    cancel("npm test -- --watch").click();
    await settle();
    context.emit(EventName.ChatDeleted, new ChatIdParams(SampleData.conversation.id).toJson());
    answer.resolve(tasks[0]!.toJson());
    refused.resolve(null);
    await settle();

    expect(store.tasksOf(SampleData.conversation.id)).toEqual([]);
    expect([...store.stopErrors().keys()]).toEqual([]);
  });

  it("shows the provider's refusal under the task when a stop fails, keeps Stop, and clears the refusal on the next try", async () => {
    await create();
    context.fail(MethodName.BackgroundTaskStop, "The task could not be stopped: No task found with ID: server");
    await Wait.until(() => expect(titles(running())).toHaveLength(2));

    cancel("npm run dev").click();
    await settle();

    expect(texts("[role='alert']", row("npm run dev"))).toEqual(["The task could not be stopped: No task found with ID: server"]);
    expect(cancel("npm run dev").disabled).toBe(false);
    expect(row("npm test -- --watch").querySelector("[role='alert']")).toBeNull();
    context.answer(MethodName.BackgroundTaskStop, () => tasks[0]!.withEnd(BackgroundTaskStatus.Stopped, null, at(0)).toJson());
    cancel("npm run dev").click();
    await settle();
    expect(element().querySelectorAll("[role='alert']")).toHaveLength(0);
  });

  it("says the chat has no background tasks, and shows a failed list with Retry", async () => {
    tasks = [];
    await create();
    await Wait.until(() => expect(texts(".tasks-empty")).toEqual([Resources.noBackgroundTasksText]));
    expect(element().querySelector(".tasks-group")).toBeNull();

    context.fail(MethodName.BackgroundTaskList, "The runtime is busy.");
    context.emit(EventName.StateInvalidated, null);
    await settle();
    expect(texts(".tasks-error")).toEqual(["The runtime is busy."]);
    expect(texts(".tasks-empty")).toEqual([]);

    tasks = [task("t1", "npm run dev", BackgroundTaskStatus.Running, null, -1, null)];
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks));
    (element().querySelector(".tasks-failure button") as HTMLButtonElement).click();
    await settle();
    expect([titles(running()), texts(".tasks-count")]).toEqual([["npm run dev"], ["1"]]);
    expect(texts(".tasks-error")).toEqual([]);
  });

  it("follows the chat shown in the middle, and says no chat is open once the last chat closes", async () => {
    await create();
    await Wait.until(() => expect(titles(element())).toHaveLength(4));
    const store = ChatStoreService.of(context);

    store.conversationOutOfView(SampleData.conversation.id);
    await settle();

    expect(store.selectedConversationId()).toBe(SampleData.conversation.id);
    expect(titles(element())).toEqual([]);
    expect(texts(".tasks-empty")).toEqual([Resources.noChatOpenText]);
  });

  it("forgets a deleted chat's tasks, and drops its list when the answer comes after the delete", async () => {
    await create();
    await Wait.until(() => expect(titles(element())).toHaveLength(4));
    const store = BackgroundTaskStoreService.of(context);
    const pending: { answer: (() => void) | null } = { answer: null };
    context.answer(MethodName.BackgroundTaskList, () => new Promise(resolve => {
      pending.answer = () => resolve(SampleData.tasks(tasks));
    }));

    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(pending.answer).not.toBeNull());
    context.emit(EventName.ChatDeleted, new ChatIdParams(SampleData.conversation.id).toJson());
    expect(store.tasksOf(SampleData.conversation.id)).toEqual([]);
    pending.answer?.();
    await settle();

    expect(store.tasksOf(SampleData.conversation.id)).toEqual([]);
    expect(store.loadErrorOf(SampleData.conversation.id)).toBeNull();
  });

  it("shows what the runtime gave when a stop or the list fails without an error, and no tasks for an empty answer", async () => {
    await create();
    await Wait.until(() => expect(titles(running())).toHaveLength(2));
    context.answer(MethodName.BackgroundTaskStop, () => Promise.reject("The runtime stopped."));

    cancel("npm run dev").click();
    await settle();
    expect(texts("[role='alert']", row("npm run dev"))).toEqual(["The runtime stopped."]);

    context.answer(MethodName.BackgroundTaskList, () => Promise.reject("The runtime stopped."));
    context.emit(EventName.StateInvalidated, null);
    await settle();
    expect(texts(".tasks-error")).toEqual(["The runtime stopped."]);

    context.answer(MethodName.BackgroundTaskList, () => null);
    (element().querySelector(".tasks-failure button") as HTMLButtonElement).click();
    await settle();
    expect(texts(".tasks-empty")).toEqual([Resources.noBackgroundTasksText]);
    expect(texts(".tasks-error")).toEqual([]);
  });

  it("keeps the newer list when an older one fails after it", async () => {
    await create();
    await Wait.until(() => expect(titles(element())).toHaveLength(4));
    const pending: { fail: (() => void) | null } = { fail: null };
    context.answer(MethodName.BackgroundTaskList, () => new Promise((_, reject) => {
      pending.fail = () => reject(new Error("The runtime is busy."));
    }));
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(pending.fail).not.toBeNull());
    const older = pending.fail;
    context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks(tasks.slice(0, 1)));

    context.emit(EventName.StateInvalidated, null);
    await settle();
    older?.();
    await settle();

    expect(titles(element())).toEqual(["npm run dev"]);
    expect(texts(".tasks-error")).toEqual([]);
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("in a 16rem panel, cuts a long command with an ellipsis, ends the signs, Stop and Delete at one edge, and starts the headers, at the emphasis weight, where the names start", async () => {
      tasks.push(task("t9", `npm run build -- --project ${"a".repeat(80)}`, BackgroundTaskStatus.Completed, 0, -60, -40));
      await create();
      element().style.width = "16rem";
      await settle();
      await Wait.until(() => expect(titles(element())).toHaveLength(5));
      const box = (view: Element | null): DOMRect => (view as HTMLElement).getBoundingClientRect();
      const space = (n: number): number => AppearanceFixture.measureLook(`space-${n}`);
      const rows = [...element().querySelectorAll<HTMLElement>("nol-tool-call")];
      const headers = [...element().querySelectorAll<HTMLElement>(".tasks-header")];
      const start = box(rows[0]!).left + space(1) * 2;
      const end = box(rows[0]!).right - space(1);

      expect(element().scrollWidth).toBe(element().clientWidth);
      const long = row(tasks[4]!.command).querySelector(".nol-tool-call-title") as HTMLElement;
      expect([getComputedStyle(long).textOverflow, long.scrollWidth > long.clientWidth]).toEqual(["ellipsis", true]);
      expect(box(long).right).toBeLessThan(box(row(tasks[4]!.command).querySelector(".nol-tool-call-quiet-time")).left);
      for (const view of [deletes(), cancel("npm run dev"), cancel("npm test -- --watch")])
        AppearanceFixture.expectPixels(box(view).right, end);
      for (const view of ["false", "make", tasks[4]!.command])
        AppearanceFixture.expectPixels(box(row(view).querySelector(".nol-tool-call-quiet-end")).right, end);
      for (const view of rows)
        AppearanceFixture.expectPixels(box(view.querySelector(".nol-tool-call-title")).left, start);
      for (const view of element().querySelectorAll(".tasks-title"))
        AppearanceFixture.expectPixels(box(view).left, start);
      for (const view of headers) {
        RowSize.expectHeight(view);
        expect(getComputedStyle(view).fontWeight).toBe(getComputedStyle(view).getPropertyValue("--nol-weight-emphasis").trim());
      }
      AppearanceFixture.expectPixels(box(finished()).top - box(running()).bottom, space(4));
      for (const [above, below] of [[0, 1], [2, 3], [3, 4]] as const)
        AppearanceFixture.expectPixels(box(rows[below]!).top - box(rows[above]!).bottom, 0);
      if (forcedColors === "none") {
        const twistie = one(".tasks-twistie", toggle());
        const looks = (name: string): string => AppearanceFixture.readColor(FixtureTheme.theme, mode, name);
        const still = [getComputedStyle(toggle()).backgroundColor, getComputedStyle(toggle()).color];
        expect(getComputedStyle(twistie).color).toBe(looks("text-muted"));
        await userEvent.hover(toggle());
        expect([getComputedStyle(twistie).color, getComputedStyle(toggle()).backgroundColor, getComputedStyle(toggle()).color]).toEqual([looks("text-strong"), ...still]);
        await userEvent.unhover(toggle());
      }
    });

    it("in a 16rem panel, gives the name the room up to where the short time starts, closed and open on two lines, for a running and a finished task", async () => {
      const command = `npm run build -- --project ${"a".repeat(20)}`;
      tasks = [task("t9", command, BackgroundTaskStatus.Completed, 0, -60, -40), task("t8", `${command}b`, BackgroundTaskStatus.Running, null, -60, null)];
      await create();
      element().style.width = "16rem";
      await settle();
      for (const name of [command, `${command}b`]) {
        const parts = (): number[] => [".nol-tool-call-quiet-time", ".nol-tool-call-quiet-end", ".nol-tool-call-twistie"].map(t => topOf(one(t, row(name))) - topOf(row(name)));
        const title = (): DOMRect => one(".nol-tool-call-title", row(name)).getBoundingClientRect();
        one(".nol-tool-call-quiet-toggle", row(name)).focus({ focusVisible: true } as FocusOptions);
        await userEvent.keyboard("{Shift}");
        await settle();
        const closed = { parts: parts(), top: title().top, height: title().height };
        expect(title().right).toBeLessThan(one(".nol-tool-call-quiet-time", row(name)).getBoundingClientRect().left);
        await userEvent.keyboard("{Enter}");
        await settle();

        expect(title().height).toBeGreaterThan(closed.height * 1.5);
        AppearanceFixture.expectPixels(title().top, closed.top);
        for (const [i, part] of parts().entries())
          AppearanceFixture.expectPixels(part, closed.parts[i]!);
        await userEvent.keyboard("{Enter}");
        await settle();
      }
    });

    it("scrolls in its own box, so its scrollbar runs along the panel's end edge from top to bottom, with the view's padding inside the scrolling content", async () => {
      tasks = Array.from({ length: 30 }, (_, i) => task(`t${i}`, `make ${i}`, BackgroundTaskStatus.Running, null, -100 - i, null));
      await create();
      element().style.width = "16rem";
      element().style.height = "12rem";
      await settle();
      await Wait.until(() => expect(titles(running())).toHaveLength(30));
      const host = element();
      const box = host.getBoundingClientRect();
      const inline = AppearanceFixture.measureLook("content-padding-inline");
      const block = AppearanceFixture.measureLook("view-padding-block");
      const end = (): number => Math.max(...[...host.children].map(t => t.getBoundingClientRect().bottom));

      expect([getComputedStyle(host).overflowY, host.scrollHeight > host.clientHeight]).toEqual(["auto", true]);
      expect([host.clientLeft, host.clientTop, host.offsetHeight - host.clientHeight]).toEqual([0, 0, 0]);
      expect(inline).toBeGreaterThan(0);
      AppearanceFixture.expectPixels(running().getBoundingClientRect().top - box.top, block);
      AppearanceFixture.expectPixels(running().getBoundingClientRect().left - box.left, inline);
      AppearanceFixture.expectPixels(box.left + host.clientWidth - running().getBoundingClientRect().right, inline);
      host.scrollTop = host.scrollHeight;
      await settle();
      expect(Math.abs(box.bottom - end() - block)).toBeLessThanOrEqual(1);
    });
  });

  describe("under forced colours and at 200% zoom", () => {
    it("keeps every control, state and focus ring in the background tasks view visible under forced colours", async () => {
      await create();
      await Wait.until(() => expect(titles(running())).toHaveLength(2));
      await AccessibilityFixture.expectVisibleForcedAsync(element());
    });

    it("neither cuts, crosses nor loses a control in the background tasks view at 200% zoom", async () => {
      await create();
      await Wait.until(() => expect(titles(running())).toHaveLength(2));
      await AccessibilityFixture.expectFitsZoomedAsync(element(), settle);
    });
  });

  describe("by keyboard and screen reader", () => {
    it("reaches every control in the background tasks view by keyboard, with a visible ring", async () => {
      await create();
      await Wait.until(() => expect(titles(running())).toHaveLength(2));
      expect(await AccessibilityFixture.expectKeyboardAsync(element())).toBeGreaterThan(0);
    });

    it("names every control, dialog, list and image in the background tasks view", async () => {
      await create();
      await Wait.until(() => expect(titles(running())).toHaveLength(2));
      expect(AccessibilityFixture.expectNamed(element())).toBeGreaterThan(0);
    });
  });
});

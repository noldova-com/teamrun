/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalKind, ApprovalQuestion, MethodName, QuestionOption } from "@noldova/teamrun.protocol";
import { DefaultTheme } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { onTestFinished } from "vitest";

import { Resources } from "../../../../src/resources";
import { AppAsk } from "../../../fixtures/app-ask.fixture";
import { ChatNameWalk } from "../../../fixtures/chat-name-walk.fixture";
import { CoveredEdge } from "../../../fixtures/covered-edge.fixture";
import { PaintedPixels } from "../../../fixtures/painted-pixels.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RequestsOfTeam } from "../../../fixtures/requests-of-team.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("RequestOutOfSightComponent for the teammates below", () => {
  const long = `node scripts/move-notes.ts ${"--keep-photos ".repeat(20)}--last`;
  const unit = new ApprovalQuestion("unit", "Distance", "Which unit should a trail's distance use?",
    [new QuestionOption("Kilometers", "As the maps show it"), new QuestionOption("Miles", "As readers asked")], false, true, false);
  let requests: RequestsOfTeam;

  const lastRow = (): Element | null => requests.feed.all("nol-teamrun-history-message").at(-1) ?? null;
  const topOf = (element: Element): number => element.getBoundingClientRect().top;
  const bottomOf = (element: Element): number => element.getBoundingClientRect().bottom;
  const box = (): HTMLElement => Required.of(requests.feed.all(".nol-teamrun-composer-card")[0]);
  const five = (): void => {
    requests.wait("Bob", "npm run docs:build", 20);
    requests.wait("Mia", long, 21);
    requests.wait("Zoe", unit.text, 22, ApprovalKind.Question, null, [unit]);
    requests.wait("Leo", "src/notes/trail-form.ts", 23, ApprovalKind.FileChange);
    requests.wait("Dan", "git push origin trails", 24);
  };

  beforeEach(() => {
    requests = new RequestsOfTeam();
    requests.talk(30, 30);
  });

  afterEach(() => requests.feed.release());

  it("keeps just the hand beside the name and time while the teammate's note is visible", async () => {
    const id = requests.wait("Bob", "npm test", 20);
    requests.feed.noted("wentAhead", "Bob waits.", 59, { chatId: "org-bob", messageId: `r-${id}`, teammateName: "Bob" });
    await requests.openAsync(1);
    const hand = Required.of(requests.feed.all("nol-teamrun-waiting-row .glyph")[0]);
    await Wait.until(() => expect(getComputedStyle(hand).visibility).toBe("hidden"));
    const note = Required.of(requests.feed.all(".nol-teamrun-waiting-glyph")[0]);
    expect(getComputedStyle(note).visibility).toBe("visible");
    for (const part of [".nol-teamrun-waiting-name", ".nol-teamrun-waiting-time"])
      expect(topOf(Required.of(requests.feed.all(part)[0]))).toBeLessThan(bottomOf(note));
    await requests.feed.scrollToAsync("m2");
    await Wait.until(() => expect(getComputedStyle(hand).visibility).toBe("visible"));
  });

  it("shows the hand on the open request while it covers the note and gives it back when clear", async () => {
    const id = requests.wait("Bob", long, 20);
    requests.feed.noted("wentAhead", "Bob waits.", 59, { chatId: "org-bob", messageId: `r-${id}`, teammateName: "Bob" });
    await requests.openAsync(1);
    await requests.pressAsync(requests.toggle());
    const hand = Required.of(requests.feed.all("nol-teamrun-waiting-row .glyph")[0]);
    const note = Required.of(requests.feed.all(".nol-teamrun-waiting-glyph")[0]);
    const card = Required.of(requests.feed.all("nol-teamrun-request-out-of-sight .card")[0]);
    const move = (offset: number): void => {
      note.style.translate = `0 ${topOf(card) - topOf(note) + offset}px`;
    };
    move(-32);
    await Wait.until(() => expect(getComputedStyle(hand).visibility).toBe("hidden"));
    note.style.translate = "";
    move(8);
    expect(topOf(note)).toBeGreaterThan(topOf(card));
    expect(bottomOf(note)).toBeLessThan(bottomOf(card));
    await Wait.until(() => expect(getComputedStyle(hand).visibility).toBe("visible"));
    expect(getComputedStyle(note).visibility).toBe("hidden");
    note.style.translate = "";
    move(-32);
    await Wait.until(() => expect(getComputedStyle(hand).visibility).toBe("hidden"));
    expect(getComputedStyle(note).visibility).toBe("visible");
  });

  it("returns the hand to the note when scrolling makes room for the open request", async () => {
    const id = requests.wait("Bob", long, 20);
    requests.feed.noted("wentAhead", "Bob waits.", 60, { chatId: "org-bob", messageId: `r-${id}`, teammateName: "Bob" });
    await requests.openAsync(1);
    await requests.pressAsync(requests.toggle());
    const hand = Required.of(requests.feed.all("nol-teamrun-waiting-row .glyph")[0]);
    const note = Required.of(requests.feed.all(".nol-teamrun-waiting-glyph")[0]);
    const card = Required.of(requests.feed.all("nol-teamrun-request-out-of-sight .card")[0]);
    const viewport = Required.of(requests.feed.view.viewport());
    expect(topOf(note)).toBeGreaterThan(topOf(card));
    await Wait.until(() => expect(getComputedStyle(hand).visibility).toBe("visible"));
    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 10 }));
    await requests.feed.view.settleAsync();
    expect(bottomOf(note)).toBeLessThanOrEqual(topOf(card));
    await Wait.until(() => expect(getComputedStyle(hand).visibility).toBe("hidden"));
    expect(getComputedStyle(note).visibility).toBe("visible");
  });

  const commands = ["x".repeat(400), "word ".repeat(80), "many lines\n".repeat(40)];
  for (const width of [320, 700, 1400]) {
    it.each([...commands, ApprovalKind.Question, ApprovalKind.FileChange, ApprovalKind.Permission])(
      `fits the folded and open request from another chat in ${width}px, case %#`, async words => {
        const app = AppAsk.approval(AppAsk.details("ClickOnly", "none", commands.join(" ")));
        if (words === ApprovalKind.Question)
          requests.wait("Zoe", unit.text, 20, ApprovalKind.Question, null, [unit]);
        else if (words === ApprovalKind.FileChange)
          requests.wait("Leo", "src/" + "x".repeat(400), 20, ApprovalKind.FileChange);
        else if (words === ApprovalKind.Permission)
          requests.wait("Bob", words, 20, ApprovalKind.Permission, app.payload);
        else
          requests.wait("Bob", words, 20, ApprovalKind.Command, { command: words, reason: "r".repeat(400) });
        await requests.openAsync(1);
        requests.feed.view.element().style.width = `${width}px`;
        await requests.feed.view.settleAsync();
        const rows = Required.of(requests.feed.all("nol-teamrun-request-out-of-sight .rows")[0]);
        expect(rows.scrollWidth).toBeLessThanOrEqual(rows.clientWidth + 1);
        await requests.pressAsync(requests.toggle());
        const card = Required.of(requests.feed.all("nol-teamrun-waiting-row nol-teamrun-request-card")[0]);
        const bounds = rows.getBoundingClientRect();
        expect(Math.abs(card.getBoundingClientRect().left - bounds.left)).toBeLessThanOrEqual(1);
        expect(Math.abs(card.getBoundingClientRect().right - bounds.right)).toBeLessThanOrEqual(1);
        expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
        expect(Required.of(requests.feed.all("nol-teamrun-waiting-row .name")[0]).clientWidth).toBeGreaterThan(0);
        if (words === ApprovalKind.Permission)
          expect(card.querySelector("nol-teamrun-app-request")).not.toBeNull();
      });

    it.each(commands)(`fits a command of this chat in ${width}px, case %#`, async command => {
      requests.ask(command, 20);
      requests.talk(30, 21);
      await requests.openAsync(1);
      requests.feed.view.element().style.width = `${width}px`;
      await requests.feed.view.settleAsync();
      const rows = Required.of(requests.feed.all("nol-teamrun-request-out-of-sight .rows")[0]);
      expect(rows.scrollWidth).toBeLessThanOrEqual(rows.clientWidth + 1);
      await requests.pressAsync(requests.toggle());
      const card = Required.of(requests.feed.all("nol-teamrun-waiting-row nol-permission-card")[0]);
      expect(Math.abs(card.getBoundingClientRect().width - rows.clientWidth)).toBeLessThanOrEqual(1);
      expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth + 1);
    });
  }

  it("shows a request of a teammate two levels below, and one answer there reaches the teammate and takes the row away", async () => {
    const id = requests.wait("Dan", "git push origin trails", 20);
    requests.wait("Eve", "npm test", 10);
    await requests.feed.openWithComposerAsync();
    await requests.waitingAsync(2);
    await requests.shownAsync(true);
    expect(requests.texts()).toEqual(["pan_tool Dan git push origin trails Allow Deny"]);
    expect(bottomOf(Required.of(requests.row()))).toBeLessThanOrEqual(topOf(box()));

    requests.buttonOf(0, "Allow").click();
    expect(requests.decided()).toEqual([]);
    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(0, "Allow"));
    await requests.shownAsync(false);
    expect(requests.decided()).toEqual([`${id} yes`]);
    expect(Required.of(requests.feed.all("nol-teamrun-composer")[0]).contains(document.activeElement)).toBe(true);
  });

  it("comes by itself, lifts a chat at its end above the row, and moves nothing for a person reading further up", async () => {
    const [first, second] = [requests.wait("Bob", "npm test", 20), requests.wait("Mia", "npm run lint", 21)];
    requests.feed.context.answer(MethodName.ApprovalListPending, () => []);
    await requests.feed.openWithComposerAsync();
    await requests.comeAsync(first);
    await requests.shownAsync(true);
    expect(requests.feed.view.fromEnd()).toBeLessThan(1);
    expect(bottomOf(Required.of(lastRow()))).toBeLessThanOrEqual(topOf(Required.of(requests.row())) + 1);

    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(0, "Deny"));
    await requests.shownAsync(false);
    await requests.feed.scrollToAsync("m52");
    const { places } = await requests.feed.view.paintedAsync(async () => {
      await requests.comeAsync(second);
      await requests.shownAsync(true);
    }, () => requests.feed.all("nol-teamrun-history-message[data-message-id=m54]")[0] ?? null);
    expect(places).toHaveLength(1);
    expect(Math.abs(Required.of(places[0]))).toBeLessThan(400);
  });

  it("paints nothing behind itself in a see-through window, where the list ends at the row's top", async () => {
    CoveredEdge.fade();
    onTestFinished(() => CoveredEdge.unfade());
    const first = requests.wait("Bob", "npm test", 20);
    requests.feed.context.answer(MethodName.ApprovalListPending, () => []);
    await requests.feed.openWithComposerAsync();
    await requests.comeAsync(first);
    await requests.shownAsync(true);
    const card = Required.of(requests.row()?.closest<HTMLElement>(".card"));
    const viewport = Required.of(requests.feed.view.viewport());
    const over = Number.parseFloat(Required.of(requests.feed.all("nol-teamrun-history")[0]).style.getPropertyValue(Resources.requestOverProperty) || "0");

    expect(getComputedStyle(card).backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(getComputedStyle(viewport).clipPath).not.toBe("none");
    expect(viewport.getBoundingClientRect().bottom - over).toBeLessThanOrEqual(card.getBoundingClientRect().top + 1);
  });

  it("shows nothing of the messages under an opened request that lies over them in a see-through window, and shows them whole once scrolling makes room", async () => {
    CoveredEdge.fade();
    onTestFinished(() => CoveredEdge.unfade());
    requests.wait("Bob", long, 20);
    await requests.openAsync(1);
    await requests.pressAsync(requests.toggle());
    const card = Required.of(requests.feed.all("nol-teamrun-request-out-of-sight .card")[0]);
    const viewport = Required.of(requests.feed.view.viewport());
    const over = (): number => Number.parseFloat(Required.of(requests.feed.all("nol-teamrun-history")[0]).style.getPropertyValue(Resources.requestOverProperty));
    const reddish = (element: HTMLElement): Promise<number> => PaintedPixels.reddishAtEdgeAsync(element, false, Math.floor(element.getBoundingClientRect().height));
    const paint = document.createElement("style");
    paint.textContent = "nol-teamrun-history-message { background: rgb(255, 0, 0) !important; }";
    onTestFinished(() => paint.remove());
    const unpainted = await reddish(card);

    expect(over()).toBeGreaterThan(20);
    expect(bottomOf(Required.of(lastRow()))).toBeGreaterThan(topOf(card) + 20);
    document.head.append(paint);
    expect(await reddish(card)).toBe(unpainted);

    viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true, deltaY: 10 }));
    await requests.feed.view.settleAsync();
    await Wait.until(() => expect(over()).toBe(0));
    const last = Required.of(requests.feed.all("nol-teamrun-history-message").at(-1));
    expect(bottomOf(last)).toBeLessThanOrEqual(topOf(card) + 1);
    expect(await reddish(last)).toBeGreaterThan(0);
    expect(await reddish(card)).toBe(unpainted);
  });

  it("stays in its place right above the message box while 50 messages come", async () => {
    requests.wait("Bob", "npm run docs:build", 20);
    await requests.openAsync(1);
    const place = topOf(Required.of(requests.row()));
    const places = new Set<number>();
    const frames = await requests.framesAsync(async () => {
      for (let i = 0; i < 5; i++) {
        requests.talk(5, 100 + 5 * i);
        await requests.feed.receiveAsync(10);
        places.add(topOf(Required.of(requests.row())) - place);
      }
    });

    expect([...places]).toEqual([0]);
    expect(frames.length).toBeGreaterThan(0);
    expect(frames.filter(t => !t.isShown)).toEqual([]);
    expect(lastRow()?.textContent).toContain("Part 124 reads well.");
    expect(bottomOf(Required.of(lastRow()))).toBeLessThanOrEqual(place + 1);
  });

  it("shows the oldest first and how many more wait, opens the others above it in one column each, and closes them again", async () => {
    five();
    await requests.openAsync(5);
    expect(requests.texts()).toEqual(["pan_tool Bob npm run docs:build Allow Deny 4 more wait chevron_right"]);
    const place = topOf(requests.buttonOf(0, "Allow"));

    await requests.listAsync(5);
    expect(requests.texts().map(t => t.replace(long, "LONG"))).toEqual(["pan_tool Dan git push origin trails Allow Deny", "pan_tool Leo Change files src/notes/trail-form.ts Allow Deny",
      `pan_tool Zoe ${unit.text} Answer`, "pan_tool Mia LONG Review Deny", "pan_tool Bob npm run docs:build Allow Deny Show less keyboard_arrow_down"]);
    expect(topOf(requests.buttonOf(4, "Allow"))).toBeCloseTo(place, 0);
    expect(document.activeElement).toBe(requests.more());
    const lefts = (selector: string): number => new Set(requests.rows().flatMap(t => [...t.querySelectorAll(selector)]).map(t => t.getBoundingClientRect().left)).size;
    expect([lefts(".name"), lefts(".what"), lefts(".first"), lefts(".second")]).toEqual([1, 1, 1, 1]);
    expect(bottomOf(Required.of(lastRow()))).toBeLessThanOrEqual(topOf(Required.of(requests.row())) + 1);

    await requests.pressAsync(requests.more());
    expect(requests.texts()).toHaveLength(1);
    expect(requests.more().getAttribute("aria-expanded")).toBe("false");
  });

  it("scrolls a list of more than eight, with the oldest in view at first", async () => {
    for (let i = 0; i < 12; i++)
      requests.wait(Required.of(RequestsOfTeam.below[i % 6]), `npm run part-${i}`, i);
    await requests.openAsync(12);
    await requests.listAsync(12);
    const card = Required.of(requests.row());

    expect(card.scrollHeight).toBeGreaterThan(card.clientHeight);
    expect(bottomOf(requests.buttonOf(11, "Allow"))).toBeLessThanOrEqual(bottomOf(card));
    expect(topOf(requests.buttonOf(11, "Allow"))).toBeGreaterThan(topOf(card));
  });

  it("takes no press in the open list right after an answer moved its rows", async () => {
    five();
    await requests.openAsync(5);
    await requests.listAsync(5);
    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(4, "Allow"));
    await requests.waitingAsync(4);
    expect(document.activeElement).toBe(requests.rows()[3]?.querySelector(".what"));
    await requests.pressAsync(requests.buttonOf(3, "Deny"));
    expect(requests.decided()).toHaveLength(1);

    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(3, "Deny"));
    await requests.waitingAsync(3);
    expect(requests.decided()).toHaveLength(2);
  });

  it.each(["Review", "Deny"])("takes no press on %s right after a second request moved the buttons of a cut one in a narrow chat", async label => {
    const first = requests.wait("Mia", long, 20);
    requests.feed.view.element().style.width = "420px";
    await requests.openAsync(1);
    await requests.passGuardAsync();
    const place = requests.buttonOf(0, label).getBoundingClientRect().left;

    await requests.comeAsync(requests.wait("Bob", "npm test", 21));
    expect(requests.buttonOf(0, label).getBoundingClientRect().left).toBeLessThan(place);
    await requests.pressAsync(requests.buttonOf(0, label));
    expect([requests.decided(), requests.feed.all("nol-teamrun-waiting-row nol-permission-card")]).toEqual([[], []]);

    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(0, label));
    expect(requests.decided()).toEqual(label === "Deny" ? [`${first} no`] : []);
    expect(requests.feed.all("nol-teamrun-waiting-row nol-permission-card")).toHaveLength(label === "Deny" ? 0 : 1);
  });

  it("offers Review for a command it can't show whole, which opens the whole request and gives it the focus", async () => {
    const id = requests.wait("Mia", long, 20);
    requests.wait("Bob", "npm test", 21);
    await requests.openAsync(2);
    expect(requests.row()?.textContent).not.toContain("Allow");
    await requests.pressAsync(requests.buttonOf(0, "Review"));
    expect(requests.feed.all("nol-teamrun-waiting-row nol-permission-card")).toHaveLength(0);

    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(0, "Review"));
    const card = Required.of(requests.feed.all("nol-teamrun-waiting-row nol-permission-card")[0]);
    expect(card.textContent).toContain("--last");
    expect(card.contains(document.activeElement)).toBe(true);
    const allow = Required.of([...card.querySelectorAll("button")].find(t => t.textContent.trim() === "Allow"));
    await requests.pressAsync(allow);
    expect(requests.decided()).toEqual([]);
    await requests.passGuardAsync();
    await requests.pressAsync(allow);
    await requests.waitingAsync(1);
    expect(requests.decided()).toEqual([`${id} yes`]);
    expect(requests.texts()).toEqual(["pan_tool Bob npm test Allow Deny"]);
  });

  it("offers Review again once the window is too narrow for the command, also for a press that comes first", async () => {
    requests.wait("Bob", "npm run docs:build -- --every-page --no-cache", 20);
    await requests.openAsync(1);
    await requests.passGuardAsync();
    const allow = requests.buttonOf(0, "Allow");
    requests.feed.view.element().style.width = "300px";
    allow.click();
    expect(requests.decided()).toEqual([]);
    await Wait.until(() => expect(requests.row()?.textContent).toContain("Review"));
    await requests.feed.view.settleAsync();

    requests.feed.view.element().style.width = "900px";
    await Wait.until(() => expect(requests.row()?.textContent).toContain("Allow"));
  });

  it("goes from the opened request to the list of all, and keeps the focus", async () => {
    five();
    await requests.openAsync(5);
    await requests.pressAsync(requests.toggle());
    expect(requests.rows()).toHaveLength(1);
    expect(requests.texts()[0]).toContain("4 more wait");

    await requests.listAsync(5);
    expect(requests.feed.all("nol-teamrun-waiting-row nol-permission-card")).toHaveLength(0);
    expect(document.activeElement).toBe(requests.more());
  });

  it.each(["Skip", "Answer"])("sends a question's %s from its opened card", async label => {
    const id = requests.wait("Zoe", unit.text, 20, ApprovalKind.Question, null, [unit]);
    await requests.openAsync(1);
    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(0, "Answer"));
    const card = Required.of(requests.feed.all("nol-teamrun-waiting-row nol-teamrun-question-card")[0]);
    expect(card.textContent).toContain("Kilometers");
    await requests.passGuardAsync();
    Required.of(card.querySelector<HTMLInputElement>("input")).click();
    await requests.feed.view.settleAsync();
    await requests.pressAsync(Required.of([...card.querySelectorAll("button")].find(t => t.textContent.trim() === label)));
    await requests.shownAsync(false);

    expect(requests.decided()).toEqual([`${id} ${label.toLowerCase()}`]);
  });

  it("shows the answer it is sending as busy, and sends no other one meanwhile", async () => {
    const id = requests.wait("Bob", "npm test", 20);
    requests.feed.context.answer(MethodName.ApprovalDecide, () => new Promise<never>(() => undefined));
    await requests.openAsync(1);
    await requests.passGuardAsync();
    await requests.pressAsync(requests.buttonOf(0, "Allow"));

    const [allow, deny] = [requests.buttonOf(0, "Allow"), requests.buttonOf(0, "Deny")];
    expect([allow, deny].map(t => [t.getAttribute("aria-busy"), t.getAttribute("aria-disabled")])).toEqual([["true", "true"], [null, "true"]]);
    await requests.pressAsync(deny);
    expect(requests.decided()).toEqual([`${id} yes`]);
  });

  it("shortens a long name in a narrow chat, keeps the buttons in the row, and gives the whole name in the tooltip", async () => {
    requests.wait("Zoe", "npm test", 20);
    requests.wait("Bob", "npm run lint", 21);
    const name = "Principal Documentation Engineer for the Trail Notes";
    requests.rename("Zoe", name);
    requests.feed.view.element().style.width = "360px";
    await requests.openAsync(2);
    const [row, shown] = [Required.of(requests.row()), Required.of(requests.feed.all("nol-teamrun-waiting-row .name")[0])];

    expect(shown.scrollWidth).toBeGreaterThan(shown.clientWidth);
    expect(row.scrollWidth).toBe(row.clientWidth);
    expect(requests.more().getBoundingClientRect().right).toBeLessThanOrEqual(row.getBoundingClientRect().right);
    expect(await requests.timeAsync()).toBe(`${name}, 12:20 PM`);
  });

  it("says the folder a command runs in when it isn't the chat's, its icon in the icon color, light and dark", async () => {
    requests.wait("Bob", "npm test", 20, ApprovalKind.Command, { command: "npm test", cwd: "/work/trails" });
    await requests.openAsync(1);

    expect(requests.texts()).toEqual(["pan_tool Bob npm test folder in /work/trails Allow Deny"]);
    onTestFinished(() => AppearanceFixture.reset());
    (await AppearanceFixture.parkPointerAsync()).remove();
    for (const mode of AppearanceFixture.modes) {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      expect(getComputedStyle(Required.of(requests.feed.all(".folder-glyph")[0])).color).toBe(AppearanceFixture.readColor(DefaultTheme.theme, mode, "icon-color"));
    }
  });

  it("opens the teammate's chat with the name, and names both on the buttons", async () => {
    requests.wait("Bob", "npm test", 20);
    await requests.openAsync(1);
    const name = Required.of(requests.feed.all("nol-teamrun-waiting-row .name")[0]);
    const words = Required.of(requests.buttonOf(0, "Allow").getAttribute("aria-describedby")).split(" ").map(t => document.getElementById(t)?.textContent);
    expect(words).toEqual(["Bob", "npm test"]);

    expect(await new ChatNameWalk(requests.feed.context).openAsync(name)).toEqual([ChatNameWalk.previews, ["org-bob"]]);
  });

  it("takes no answer from a key that is held down", async () => {
    requests.wait("Bob", "npm test", 20);
    await requests.openAsync(1);
    const held = (key: string, repeat: boolean, target: Element): boolean =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }));
    const allow = requests.buttonOf(0, "Allow");

    expect([held("Enter", true, allow), held("Enter", false, allow), held("a", true, allow), held("Enter", true, Required.of(requests.rows()[0]))]).toEqual([false, true, true, true]);
  });

  it.each([1, 10, 24])("opens a command of %i lines from its first line, with no empty space above the message box", async count => {
    requests.wait("Bob", Array.from({ length: count }, (_, i) => `node scripts/check-part-${i + 1}.ts --fail-on-missing`).join("\n"), 20);
    await requests.openAsync(1);
    await requests.pressAsync(requests.toggle());
    const [card, opened] = [Required.of(requests.row()), Required.of(requests.feed.all("nol-teamrun-waiting-row nol-permission-card")[0])];
    const range = document.createRange();
    const walker = document.createTreeWalker(opened, NodeFilter.SHOW_TEXT);
    while (!Object.isNull(walker.nextNode()) && walker.currentNode.textContent?.includes("check-part-1.ts") !== true)
      continue;
    range.selectNodeContents(walker.currentNode);
    const first = Required.of(range.getClientRects()[0]);

    expect(card.scrollTop).toBe(0);
    expect(first.top).toBeGreaterThanOrEqual(topOf(card));
    expect(first.bottom).toBeLessThanOrEqual(bottomOf(card));
    card.scrollTop = card.scrollHeight;
    expect(Math.abs(bottomOf(card) - bottomOf(opened))).toBeLessThanOrEqual(1);
    expect(topOf(box()) - bottomOf(card)).toBeLessThanOrEqual(20);
  });
});

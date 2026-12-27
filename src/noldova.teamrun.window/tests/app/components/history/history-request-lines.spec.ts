/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ApprovalRefusal, DetailKind, EventName, Message, MessageAuthor, MessageDetail, MessagePageParams, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import { TestBed } from "@angular/core/testing";
import { userEvent } from "vitest/browser";

import { AnsweredRequests } from "../../../fixtures/answered-requests.fixture";
import { ChatNameWalk } from "../../../fixtures/chat-name-walk.fixture";
import { CutTooltip } from "../../../fixtures/cut-tooltip.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { InactiveWindow } from "../../../fixtures/inactive-window.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { ClockService } from "../../../../src/app/services/clock.service";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with answered requests in the collapsed messages line", () => {
  const { allowed, command, denied, question, refused, typed } = AnsweredRequests;
  let requests: AnsweredRequests;
  let inactive: InactiveWindow;

  const openAsync = async (lines: number): Promise<void> => {
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.heads()).toHaveLength(lines));
  };
  const openLineAsync = async (index: number = 0): Promise<void> => {
    await requests.feed.clickAsync("nol-teamrun-work-line .work-open", index);
    await Wait.until(() => expect(requests.rows().length).toBeGreaterThan(0));
  };
  const waitingLines = (): number => requests.feed.all("nol-teamrun-waiting-line").length;

  beforeEach(context => {
    inactive = new InactiveWindow();
    requests = new AnsweredRequests("900px", context.task.name.includes("renamed") ? ["Bob"] : []);
    requests.feed.own("Build it.", 0).reply("I asked the team.", 1);
  });

  afterEach(() => {
    inactive.release();
    requests.feed.release();
  });

  it.each([true, false])("counts one answered request between messages in their one line, once, with only a reply's last text shown %s", async isLastOnly => {
    requests.feed.set(Resources.showLastTextOnlySetting, isLastOnly);
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, allowed("b-1", "npm test", 5)).from("Cleo", "The form is ready.", 7);
    await openAsync(1);
    await Wait.until(() => expect(requests.heads()).toEqual(["2 messages from Ann, Cleo · 1 request allowed"]));

    expect(waitingLines()).toBe(0);
  });

  it("leaves no empty strip between a short name and the request after it", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, allowed("b-1", "npm test", 5));
    await openAsync(1);
    await openLineAsync();
    const name = Required.of(requests.feed.all("nol-teamrun-request-line .request-name")[0]);
    const separator = Required.of(requests.feed.all("nol-teamrun-request-line .request-separator")[0]);
    const words = document.createRange();
    words.selectNodeContents(name);

    expect(separator.getBoundingClientRect().left - words.getBoundingClientRect().right).toBeLessThan(1);
  });

  it("starts a request's row as a message's row starts, with the word From and the name in the same color", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, allowed("b-1", "npm test", 5));
    await openAsync(1);
    await openLineAsync();
    const message = getComputedStyle(Required.of(requests.feed.all("nol-teamrun-work-line .work-text .strong")[0])).color;

    expect(requests.rows()[0]).toMatch(/^From Bob · npm test/u);
    expect(getComputedStyle(Required.of(requests.feed.all("nol-teamrun-request-line .request-name")[0])).color).toBe(message);
  });

  it("counts several requests by their answers, with the outcomes that weren't the person's as they are named today", async () => {
    requests.from("Ann", "The map is ready.", 3)
      .asks("Bob", 4, allowed("b-1", "npm test", 4), denied("b-2", "npm run deploy", 5), allowed("b-3", "npm run build", 6))
      .asks("Cleo", 7, refused("c-1", "npm run lint", 7, ApprovalRefusal.Expired), refused("c-2", "npm run e2e", 8, ApprovalRefusal.Withdrawn))
      .asks("Dan", 9, refused("d-1", "npm publish", 9, ApprovalRefusal.Restricted, "deny"));
    await openAsync(1);

    await Wait.until(() => expect(requests.heads())
      .toEqual(["1 message from Ann · 2 requests allowed, 1 denied, 1 expired, 1 withdrawn, 1 denied by TeamRun"]));
  });

  it("makes a line of its own of an answered request with no messages around it, counts a question by its answer, and names its teammate once it's open", async () => {
    requests.asks("Bob", 5, question("b-1", "Which name?", 5).withDecision(Resources.skipOptionId, OtherChatsFeed.at(6)));
    requests.feed.own("Go on.", 9);
    await openAsync(1);
    const head = requests.heads();
    await openLineAsync();

    expect(head).toEqual(["1 request skipped"]);
    expect(requests.rows()).toHaveLength(1);
    expect(requests.rows()[0]).toMatch(/^From Bob · .*Which name\?.* · Skipped/u);
  });

  it("keeps a reply's requests outside with their buttons while one still waits, and moves them into the line once it's answered", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, allowed("b-1", "npm test", 5), command("b-2", "npm run build", 6)).from("Cleo", "The form is ready.", 7);
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.shownTexts(".nol-teamrun-answer-buttons button")).toEqual(["Allow", "Deny"]));
    const waiting = [waitingLines(), requests.heads().length];
    requests.change(denied("b-2", "npm run build", 6));

    await Wait.until(() => expect(requests.heads()).toEqual(["2 messages from Ann, Cleo · 1 request allowed, 1 denied"]));
    expect(waiting).toEqual([1, 2]);
    expect(waitingLines()).toBe(0);
  });

  it("lets each of the person's messages stand by itself and end the line before it, with every answered request in the line on its own side", async () => {
    requests.from("Ann", "The map is ready.", 3).from("Bob", "The list is ready.", 4).asks("Bob", 5, allowed("b-1", "npm test", 5));
    requests.feed.own("How far is it?", 7).reply("Nearly there.", 8);
    requests.from("Cleo", "The form is ready.", 10).from("Cleo", "The tests pass.", 11).asks("Cleo", 12, denied("c-1", "npm run deploy", 12));
    requests.feed.own("Go on.", 14);
    await openAsync(2);
    await Wait.until(() => expect(requests.order()).toEqual(["Build it.", "I asked the team.", "2 messages from Ann, Bob · 1 request allowed", "How far is it?", "Nearly there.",
      "2 messages from Cleo · 1 request denied", "Go on."]));
    await openLineAsync(0);
    await openLineAsync(1);

    expect(requests.opened().map(t => t.map(u => /map|list|npm test|form|tests pass|npm run deploy|How far|Go on/u.exec(u)?.[0])))
      .toEqual([["map", "list", "npm test"], ["form", "tests pass", "npm run deploy"]]);
    expect(waitingLines()).toBe(0);
  });

  it("keeps a reply's requests out of the line above the person's message when the reply asked again after it", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, allowed("b-1", "npm test", 5), allowed("b-2", "npm run build", 9));
    requests.feed.own("How far is it?", 7).reply("Nearly there.", 8);
    requests.from("Cleo", "The form is ready.", 10);
    await openAsync(2);
    await Wait.until(() => expect(requests.feed.shownTexts("nol-teamrun-waiting-line .nol-teamrun-answered").length).toBeGreaterThan(0));

    expect(requests.heads()).toEqual(["1 message from Ann", "1 message from Cleo"]);
    expect(waitingLines()).toBe(1);
  });

  it("shows each request at its place in time once the line is open, and its details once its row is", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 4, allowed("b-1", "npm test", 4), denied("b-2", "npm run deploy", 8)).from("Cleo", "The form is ready.", 6);
    await openAsync(1);
    await openLineAsync();
    const order = requests.feed.all(".work-entry").map(t => /Ann|npm test|Cleo|npm run deploy/u.exec(t.textContent)?.[0]);
    await requests.feed.clickAsync("nol-teamrun-request-line .nol-teamrun-answer-toggle", 1);
    const card = Required.of(requests.feed.all("nol-teamrun-request-card nol-permission-card")[0]).textContent;
    const isExpanded = requests.feed.all("nol-teamrun-request-line .nol-teamrun-answer-toggle").map(t => t.getAttribute("aria-expanded"));
    await requests.feed.clickAsync("nol-teamrun-request-line .nol-teamrun-answer-toggle", 1);

    expect(order).toEqual(["Ann", "npm test", "Cleo", "npm run deploy"]);
    expect(card).toContain("npm run deploy");
    expect(isExpanded).toEqual(["false", "true"]);
    expect(requests.feed.all("nol-teamrun-request-card")).toHaveLength(0);
  });

  it("says on a request's row that its keys are hidden, and the terminal's name once a step of the teammate's reply tells it", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, typed("b-1", "t1", 5));
    await openAsync(1);
    await openLineAsync();
    const before = requests.rows()[0];
    const at = OtherChatsFeed.at(6);
    requests.feed.context.emit(EventName.MessageCreated, new Message("m-terminal", AnsweredRequests.chatIdOf("Bob"), 1, MessageAuthor.Provider, "q-terminal",
      MessageStatus.Running, [new MessageDetail(0, DetailKind.Command, "ls", { terminalId: "t1", terminalTitle: "Tools" }, at)], SampleData.provenance, at, at, null).toJson());
    await Wait.until(() => expect(requests.rows()[0]).toContain("Send keys to Tools"));

    expect(before).toContain("Keys hidden · Send keys to a terminal");
  });

  it("shows no title of the teammate's own Organization chat, whose name opens it by mouse and keyboard and says so in a tooltip", async () => {
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    requests.feed.own("Go on.", 9);
    await openAsync(1);
    await openLineAsync();
    const name = Required.of(requests.feed.all("nol-teamrun-request-line .request-name")[0]);
    await userEvent.hover(name);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe("Open Organization · Bob"));

    expect([name.tagName, name.textContent, requests.rows()[0]?.includes("Organization")]).toEqual(["BUTTON", "From Bob", false]);
    expect(await new ChatNameWalk(requests.feed.context).openAsync(name)).toEqual([ChatNameWalk.previews, ["org-bob"]]);
  });

  it("keeps the title of an Organization chat the person renamed as its link", async () => {
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    requests.feed.own("Go on.", 9);
    await openAsync(1);
    await openLineAsync();
    const title = Required.of(requests.feed.all("nol-teamrun-request-line .request-chat")[0]);

    expect([title.tagName, title.textContent, requests.rows()[0]?.startsWith("From Bob · Bob's desk · ")]).toEqual(["BUTTON", "Bob's desk", true]);
    expect([Required.of(requests.feed.all("nol-teamrun-request-line .request-name")[0]), title].map(t => CutTooltip.of(t))).toEqual(["From Bob", "Bob's desk"]);
    expect(await new ChatNameWalk(requests.feed.context).openAsync(title)).toEqual([ChatNameWalk.previews, ["org-bob"]]);
  });

  it("moves nothing the person reads, scrolled up, as a request below it is answered and goes into the line", async () => {
    for (let index = 0; index < 12; index += 1)
      requests.feed.own(`Question ${index}`, 10 + index * 2).reply(`Answer ${index}`, 11 + index * 2);
    requests.from("Ann", "The map is ready.", 40).asks("Bob", 41, command("b-1", "npm test", 41)).from("Cleo", "The form is ready.", 42);
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.shownTexts(".nol-teamrun-answer-buttons button")).toEqual(["Allow", "Deny"]));
    await requests.feed.readAsync("nol-teamrun-history-message", 2, 0);
    const read = (): HTMLElement => Required.of(requests.feed.all("nol-teamrun-history-message").find(t => t.getBoundingClientRect().top
      >= Required.of(requests.feed.view.viewport()).getBoundingClientRect().top));
    const kept = read();
    const before = kept.getBoundingClientRect().top;
    requests.change(allowed("b-1", "npm test", 41));
    await requests.feed.view.settleAsync();

    expect([read() === kept, kept.getBoundingClientRect().top]).toEqual([true, before]);
  });

  it("moves the focus from a request answered elsewhere to the collapsed line it goes into", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, command("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.all(".nol-teamrun-answer-buttons button")).toHaveLength(2));
    Required.of(requests.feed.all(".nol-teamrun-answer-buttons button")[0]).focus();
    requests.change(allowed("b-1", "npm test", 5));
    await Wait.until(() => expect(requests.heads()).toEqual(["1 message from Ann · 1 request allowed"]));

    await Wait.until(() => expect(document.activeElement?.closest("nol-teamrun-work-line")).not.toBeNull());
  });

  it("moves the focus from a request answered elsewhere also when the list draws its rows before the window looks for the focus", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, command("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.shownTexts(".nol-teamrun-answer-buttons button")).toEqual(["Allow", "Deny"]));
    Required.of(requests.feed.all(".nol-teamrun-answer-buttons button")[0]).focus();
    requests.change(allowed("b-1", "npm test", 5));
    requests.feed.view.drawListFirst();

    expect([waitingLines(), requests.heads()]).toEqual([0, ["1 message from Ann · 1 request allowed"]]);
    await Wait.until(() => expect(document.activeElement?.closest("nol-teamrun-work-line")).not.toBeNull());
  });

  it("moves the focus from an answered request to the next one that waits", async () => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, command("b-1", "npm test", 5)).asks("Cleo", 6, command("c-1", "npm run build", 6));
    requests.feed.context.answer(MethodName.ApprovalDecide, () => allowed("b-1", "npm test", 5).toJson());
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.all(".nol-teamrun-answer-buttons button")).toHaveLength(4));
    const clock = TestBed.inject(ClockService);
    expect(clock).toBeInstanceOf(FakeClock);
    if (clock instanceof FakeClock)
      clock.advance(Resources.answerLineGuardMilliseconds);
    const allow = Required.of(requests.feed.all(".nol-teamrun-answer-buttons button")[0]);
    allow.focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(requests.heads()).toEqual(["1 message from Ann · 1 request allowed"]));

    await Wait.until(() => expect(document.activeElement?.closest("nol-teamrun-waiting-line")?.textContent).toContain("npm run build"));
  });

  const leaveOnRequestAsync = async (): Promise<HTMLElement> => {
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, command("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.shownTexts(".nol-teamrun-answer-buttons button")).toEqual(["Allow", "Deny"]));
    const button = Required.of(requests.feed.all(".nol-teamrun-answer-buttons button")[0]);
    button.focus();
    inactive.leave();
    return button;
  };
  const answerAsync = async (): Promise<void> => {
    requests.change(allowed("b-1", "npm test", 5));
    await Wait.until(() => expect(requests.heads()).toEqual(["1 message from Ann · 1 request allowed"]));
    await requests.feed.view.settleAsync();
  };

  it("moves the focus from a request answered while the window wasn't active to the line it went into, once the window is active again", async () => {
    await leaveOnRequestAsync();
    await answerAsync();
    const meanwhile = document.activeElement;
    inactive.return();

    expect([meanwhile === document.body, document.activeElement?.matches("nol-teamrun-work-line .work-open")]).toEqual([true, true]);
  });

  it("moves the focus from a request answered here to the next one that waits, also when the answer came while the window wasn't active", async () => {
    const answer = new DeferredResponse();
    requests.from("Ann", "The map is ready.", 3).asks("Bob", 5, command("b-1", "npm test", 5)).asks("Cleo", 6, command("c-1", "npm run build", 6));
    requests.feed.context.answer(MethodName.ApprovalDecide, () => answer.promise);
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.all(".nol-teamrun-answer-buttons button")).toHaveLength(4));
    const clock = TestBed.inject(ClockService);
    expect(clock).toBeInstanceOf(FakeClock);
    if (clock instanceof FakeClock)
      clock.advance(Resources.answerLineGuardMilliseconds);
    Required.of(requests.feed.all(".nol-teamrun-answer-buttons button")[0]).focus();
    await userEvent.keyboard("{Enter}");
    inactive.leave();
    answer.resolve(allowed("b-1", "npm test", 5).toJson());
    await answerAsync();
    inactive.return();

    expect(document.activeElement?.closest("nol-teamrun-waiting-line")?.textContent).toContain("npm run build");
  });

  it("leaves the focus on a request that still waits when the window is active again", async () => {
    const button = await leaveOnRequestAsync();
    inactive.return();

    expect(document.activeElement).toBe(button);
  });

  it("leaves the focus where it went while the window wasn't active", async () => {
    await leaveOnRequestAsync();
    await answerAsync();
    const copy = Required.of(requests.feed.all(".nol-message-copy")[0]);
    copy.focus({ preventScroll: true });
    inactive.return();

    expect(document.activeElement).toBe(copy);
  });

  it("moves no focus into another chat shown while the window wasn't active", async () => {
    await leaveOnRequestAsync();
    await answerAsync();
    const other = AnsweredRequests.chatIdOf("Dan");
    const page = JSON.stringify(await requests.feed.context.requestAsync(FakeWindowPartContext.qualify(MethodName.MessagePage),
      new MessagePageParams("c1", null, null, Resources.messagePageSize, false, false).toJson()));
    requests.feed.context.answer(MethodName.MessagePage, () => JSON.parse(page.replaceAll('"c1"', JSON.stringify(other))));
    await requests.feed.view.showAsync(other);
    await requests.feed.view.settleAsync();
    await Wait.until(() => expect(requests.heads()).toHaveLength(1));
    inactive.return();

    expect(document.activeElement).toBe(document.body);
  });
});

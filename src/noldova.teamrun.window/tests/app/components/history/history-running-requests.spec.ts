/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { AnsweredRequests } from "../../../fixtures/answered-requests.fixture";
import { OpeningFrames } from "../../../fixtures/opening-frames.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { RequestTimes } from "../../../fixtures/request-times.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WidthWords } from "../../../fixtures/width-words.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with requests answered while a reply runs", () => {
  const { allowed, command, denied } = AnsweredRequests;
  let requests: AnsweredRequests;

  const step = (sequence: number, minute: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: `t${sequence}` }, OtherChatsFeed.at(minute));
  const said = (sequence: number, text: string, minute: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Text, text, null, OtherChatsFeed.at(minute));
  const work = (): readonly MessageDetail[] => [said(0, "I'm looking into it now.", 2), step(1, 3), said(2, "The tests come next.", 7), step(3, 8)];
  const names = (): readonly string[] => requests.feed.shownTexts(".name-work .name-text").map(t => t.replaceAll(/\s+/gu, " "));
  const waitingLines = (): number => requests.feed.all("nol-teamrun-waiting-line").length;
  const buttons = (): readonly string[] => requests.feed.shownTexts(".nol-teamrun-answer-buttons button");
  const openNameAsync = async (): Promise<void> => {
    await requests.feed.clickAsync(".name-work .activity-toggle");
    await Wait.until(() => expect(requests.rows().length).toBeGreaterThan(0));
  };
  const setLastOnly = (isLastOnly: boolean): void => void requests.feed.set(Resources.showLastTextOnlySetting, isLastOnly);
  const parts = (): readonly (string | undefined)[] => requests.feed.all(".nol-message-part")
    .map(t => /looking into|From Bob|From Cleo|tests come next|Ran a command|Running a command/u.exec(t.textContent)?.[0]).filter(t => !Object.isUndefined(t));

  beforeEach(context => {
    requests = new AnsweredRequests(context.task.name.includes("narrow") ? "280px" : "900px");
    requests.feed.own("Build it.", 0);
  });

  afterEach(() => requests.feed.release());

  it.each([true, false])("counts one in the reply's top line, with no row of its own under the reply, with only a reply's last text shown %s", async isLastOnly => {
    setLastOnly(isLastOnly);
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()).toEqual([expect.stringMatching(/^Working for .* · 1 request allowed$/u)]));

    expect([waitingLines(), requests.heads()]).toEqual([0, []]);
  });

  it("counts several by their answers, after the messages the reply sent", async () => {
    requests.feed.replyWith([...work(), ...SendSteps.sent(4, "Bob", OtherChatsFeed.at(8))], 2, MessageStatus.Running);
    requests.asks("Bob", 4, allowed("b-1", "npm test", 4), denied("b-2", "npm run deploy", 5)).asks("Cleo", 6, allowed("c-1", "npm run build", 6));
    await requests.feed.openAsync();

    await Wait.until(() => expect(names()).toEqual([expect.stringMatching(/^Working for .* · 1 message to Bob · 2 requests allowed, 1 denied$/u)]));
  });

  it("keeps them in the top line once the reply ended, and leaves one that was answered after it in a line of its own", async () => {
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()[0]).toContain("1 request allowed"));
    await requests.feed.putAsync(1, "m0", work(), MessageStatus.Completed, 2, 9);
    const ended = [names(), requests.heads()];
    requests.asks("Cleo", 12, denied("c-1", "npm run deploy", 12));
    await requests.feed.receiveAsync();
    await Wait.until(() => expect(requests.heads()).toEqual(["1 request denied"]));

    expect(ended).toEqual([[expect.stringMatching(/^Worked for .* · 1 request allowed$/u)], []]);
    expect(names()).toEqual(ended[0]);
  });

  it.each([
    new RequestTimes("asked before the reply started", 1, 4, 9),
    new RequestTimes("answered after the reply ended", 5, 2, 5)
  ])("leaves one that was $name in a line of its own", async ({ asked, started, ended }) => {
    requests.feed.put(1, "m0", [said(0, "All done.", started)], MessageStatus.Completed, started, "Lead", ended);
    requests.asks("Bob", 9, allowed("b-1", "npm test", asked));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.heads()).toEqual(["1 request allowed"]));

    expect(names().join()).not.toContain("request");
  });

  it("leaves one in a line of its own while the reply still waits for its turn", async () => {
    requests.feed.put(1, "m0", [], MessageStatus.Pending, 2);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();

    await Wait.until(() => expect(requests.heads()).toEqual(["1 request allowed"]));
  });

  it("leaves one in a line of its own after a reply that only handed its work off", async () => {
    const handOff = new MessageDetail(0, DetailKind.Note, "Lead's limit is reached.", { source: ProtocolResources.usageHandOffSource, handedOff: true }, OtherChatsFeed.at(9));
    requests.feed.put(1, "m0", [handOff], MessageStatus.Completed, 2, "Lead", 9);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();

    await Wait.until(() => expect(requests.heads()).toEqual(["1 request allowed"]));
  });

  it("counts one once when two notes tell of the reply that asked", async () => {
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5)).asks("Bob", 6, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();

    await Wait.until(() => expect(names()).toEqual([expect.stringMatching(/^Working for .* · 1 request allowed$/u)]));
    expect([waitingLines(), requests.heads()]).toEqual([0, []]);
  });

  it("shows them on the top line of a reply that only wrote a text", async () => {
    requests.feed.put(1, "m0", [said(0, "All done.", 2)], MessageStatus.Completed, 2, "Lead", 9);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()).toEqual(["1 request allowed"]));
    await openNameAsync();

    expect(requests.rows()[0]).toMatch(/^From Bob · npm test/u);
  });

  it.each([true, false])("shows each at its place in time in the opened reply, with its details once its row is open, with only a reply's last text shown %s", async isLastOnly => {
    setLastOnly(isLastOnly);
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5)).asks("Cleo", 9, denied("c-1", "npm run deploy", 9));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()[0]).toContain("1 request allowed, 1 denied"));
    const closed = requests.rows().length;
    if (isLastOnly)
      await openNameAsync();
    const order = parts();
    await requests.feed.clickAsync("nol-teamrun-request-line .nol-teamrun-answer-toggle", 1);
    const card = Required.of(requests.feed.all("nol-teamrun-request-card nol-permission-card")[0]).textContent;
    const expanded = requests.feed.all("nol-teamrun-request-line .nol-teamrun-answer-toggle").map(t => t.getAttribute("aria-expanded"));
    await requests.feed.clickAsync("nol-teamrun-request-line .nol-teamrun-answer-toggle", 1);

    expect(closed).toBe(isLastOnly ? 0 : 2);
    expect(order.filter(t => t?.endsWith("command") !== true)).toEqual(["looking into", "From Bob", "tests come next", "From Cleo"]);
    expect(requests.rows()).toEqual([expect.stringMatching(/^From Bob · npm test · in trails · Allowed once by you/u), expect.stringMatching(/^From Cleo · npm run deploy · in trails · Denied by you/u)]);
    expect(card).toContain("npm run deploy");
    expect(expanded).toEqual(["false", "true"]);
    expect(requests.feed.all("nol-teamrun-request-card")).toHaveLength(0);
  });

  it("keeps one that waits at the bottom with its buttons, and moves it into the top line once it's answered", async () => {
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5), command("b-2", "npm run build", 6));
    await requests.feed.openAsync();
    await Wait.until(() => expect(buttons()).toEqual(["Allow", "Deny"]));
    const waiting = [waitingLines(), names()[0]?.includes("request")];
    requests.change(denied("b-2", "npm run build", 6));
    await Wait.until(() => expect(names()[0]).toContain("1 request allowed, 1 denied"));

    expect([waiting, waitingLines(), requests.heads()]).toEqual([[1, false], 0, []]);
  });

  it("goes into the running reply's top line also when the person wrote a message below it", async () => {
    requests.feed.replyWith(work(), 2, MessageStatus.Running).own("How far is it?", 4);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()[0]).toContain("1 request allowed"));

    expect([waitingLines(), requests.heads()]).toEqual([0, []]);
  });

  it("splits a teammate's requests between the reply that ran and the line below it", async () => {
    requests.feed.put(1, "m0", work(), MessageStatus.Completed, 2, "Lead", 9);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5), denied("b-2", "npm run deploy", 12));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.heads()).toEqual(["1 request denied"]));

    expect([names()[0]?.endsWith(" · 1 request allowed"), waitingLines()]).toEqual([true, 0]);
  });

  it("keeps a teammate's requests together under its line when the reply asked again after the person's message", async () => {
    requests.feed.put(1, "m0", work(), MessageStatus.Completed, 2, "Lead", 9);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5), denied("b-2", "npm run deploy", 14));
    requests.feed.own("How far is it?", 12);
    await requests.feed.openAsync();
    await Wait.until(() => expect(waitingLines()).toBe(1));

    expect([names()[0]?.includes("request"), requests.heads()]).toEqual([false, []]);
  });

  it("goes into the line of collapsed messages above the reply, when that's its top line", async () => {
    setLastOnly(false);
    requests.feed.reply("I asked the team.", 1);
    requests.from("Ann", "The map is ready.", 2);
    requests.feed.put(3, "m0", work(), MessageStatus.Running, 3);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.heads()).toEqual([expect.stringMatching(/^1 message from Ann.* · 1 request allowed$/u)]));
    const closed = requests.rows().length;
    await requests.feed.clickAsync("nol-teamrun-work-line .work-open");
    await Wait.until(() => expect(requests.rows()).toHaveLength(1));

    expect([closed, waitingLines()]).toEqual([0, 0]);
  });

  it("cuts the top line in a narrow chat as today, and leaves it on one line", async () => {
    requests.feed.replyWith([...work(), ...SendSteps.sent(4, "Bob", OtherChatsFeed.at(8))], 2, MessageStatus.Running);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5), denied("b-2", "npm run deploy", 6));
    await requests.feed.openAsync();
    await Wait.until(() => expect(waitingLines()).toBe(0));
    const row = Required.of(requests.feed.all(".name-work")[0]);

    expect([names()[0], row.scrollWidth <= row.clientWidth + 1]).toEqual([expect.stringMatching(/^(?:\d+m )?\d+s$/u), true]);
  });

  it.each([
    new WidthWords("whole where it just fits", 0, "2 messages to Bob, Cleo · 1 request allowed"),
    new WidthWords("with a name less where it just doesn't", 2, "2 messages to Bob… · 1 request allowed"),
    new WidthWords("without the names where one is still too long", 40, "2 messages · 1 request allowed"),
    new WidthWords("without the messages where their count is too long too", 150, "1 request allowed")
  ])("shows an ended reply's top line $name, beside the room for its buttons", async ({ less, words }) => {
    requests.feed.put(1, "m0", [...work(), ...SendSteps.sent(4, "Bob", OtherChatsFeed.at(8)), ...SendSteps.sent(6, "Cleo", OtherChatsFeed.at(8)), said(8, "All done.", 9)],
      MessageStatus.Completed, 2, "Lead", 9);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()).toEqual(["Worked for 7m 1s · 2 messages to Bob, Cleo · 1 request allowed"]));
    const line = Required.of(requests.feed.all(".name-work")[0]);
    const header = Required.of(line.closest(".nol-message-header")).getBoundingClientRect();
    const spare = header.right - line.getBoundingClientRect().right - Number.parseFloat(getComputedStyle(line).marginInlineEnd);
    const view = requests.feed.view.element();
    view.style.width = `${view.getBoundingClientRect().width - Math.floor(spare) - less}px`;

    await Wait.until(() => expect(names()).toEqual([`Worked for 7m 1s · ${words}`]));
  });

  it("leaves out the messages from other chats before the requests, as the top line's room shrinks", async () => {
    requests.feed.put(1, "m0", [...work(), said(4, "All done.", 9)], MessageStatus.Completed, 2, "Lead", 9).urgent("Dan", "The map moved.", 5, "m1");
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()).toEqual(["Worked for 7m 1s · 1 message from Dan · 1 request allowed"]));
    const shown = new Set<string>();
    for (let width = 700; width >= 400; width -= 20) {
      requests.feed.view.element().style.width = `${width}px`;
      await requests.feed.view.settleAsync();
      names().forEach(t => shown.add(t));
    }

    expect([...shown]).toContain("Worked for 7m 1s · 1 request allowed");
    expect([...shown].filter(t => !t.endsWith("1 request allowed"))).toEqual([]);
  });

  it.each([true, false])("shares them between the parts of a reply the person wrote into, with only a reply's last text shown %s", async isLastOnly => {
    setLastOnly(isLastOnly);
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Bob", 4, allowed("b-1", "npm test", 4));
    requests.feed.steer("Keep it short.", 6, "m1");
    requests.asks("Cleo", 8, denied("c-1", "npm run deploy", 8));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()).toEqual([expect.stringMatching(/ · 1 request allowed$/u), expect.stringMatching(/ · 1 request denied$/u)]));
    const fromBob = expect.stringMatching(/^From Bob · npm test/u);
    const fromCleo = expect.stringMatching(/^From Cleo · npm run deploy/u);
    const before = requests.rows();
    if (isLastOnly) {
      await requests.feed.clickAsync(".name-work .activity-toggle");
      await Wait.until(() => expect(requests.rows()).toEqual([fromBob]));
      await requests.feed.clickAsync(".name-work .activity-toggle", 1);
    }

    await Wait.until(() => expect(requests.rows()).toEqual([fromBob, fromCleo]));
    expect(before).toHaveLength(isLastOnly ? 0 : 2);
  });

  it("counts one in the top line of the reply above, up to the person's message into the reply that follows it", async () => {
    requests.feed.reply("Done.", 1).put(2, "m0", work(), MessageStatus.Running, 2);
    requests.asks("Bob", 4, allowed("b-1", "npm test", 4));
    requests.feed.steer("Keep it short.", 6, "m2");
    requests.asks("Cleo", 8, denied("c-1", "npm run deploy", 8));
    await requests.feed.openAsync();

    await Wait.until(() => expect(names()).toEqual([expect.stringMatching(/ · 1 request allowed$/u), expect.stringMatching(/ · 1 request denied$/u)]));
    expect([waitingLines(), requests.heads()]).toEqual([0, []]);
  });

  it("stands them among the messages other chats sent into the reply, by their times", async () => {
    setLastOnly(false);
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Cleo", 6, denied("c-1", "npm run deploy", 6));
    requests.feed.urgent("Dan", "The map moved.", 5, "m1");
    requests.asks("Bob", 4, allowed("b-1", "npm test", 4));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.rows()).toHaveLength(2));

    expect(requests.feed.all(".nol-message-part").flatMap(t => /From Bob|From Cleo|message from Dan/u.exec(t.textContent)?.[0] ?? [])).toEqual(["From Bob", "message from Dan", "From Cleo"]);
  });

  it.each([true, false])("stands them 25 px apart in the opened reply, as its other lines and texts, with only a reply's last text shown %s", async isLastOnly => {
    setLastOnly(isLastOnly);
    requests.feed.replyWith([said(0, "I'm looking into it now.", 2), ...SendSteps.sent(1, "Bob", OtherChatsFeed.at(3)), said(3, "The tests come next.", 8), step(4, 9)], 2, MessageStatus.Running);
    requests.asks("Bob", 4, allowed("b-1", "npm test", 4), denied("b-2", "npm run deploy", 5)).asks("Cleo", 6, allowed("c-1", "npm run build", 6));
    await requests.feed.openAsync();
    await Wait.until(() => expect(names()[0]).toContain("2 requests allowed, 1 denied"));
    if (isLastOnly)
      await openNameAsync();
    await requests.feed.view.settleAsync();
    const middles = requests.feed.all(".nol-message-part").slice(1).map(t => t.getBoundingClientRect()).map(t => t.top + t.height / 2);
    const gaps = middles.slice(1).map((t, index) => Math.round(t - Required.of(middles[index])));

    expect(gaps).toEqual([25, 25, 25, 25, 25, 25]);
  });

  describe.each([true, false])("with only a reply's last text shown %s", isLastOnly => {
    const longAsync = async (): Promise<void> => {
      setLastOnly(isLastOnly);
      for (let index = 0; index < 12; index += 1)
        requests.feed.own(`Question ${index}`, 0).reply(`Answer ${index}`, 0);
      const texts = Array.from({ length: 30 }, (_, index) => `Paragraph ${index}.`);
      requests.feed.replyWith([...work(), said(4, texts.join("\n\n"), 10)], 2, MessageStatus.Running);
      requests.asks("Bob", 5, command("b-1", "npm test", 5));
      await requests.feed.openAsync();
      await Wait.until(() => expect(buttons()).toEqual(["Allow", "Deny"]));
    };

    it("moves nothing the person reads, scrolled up in the running reply, as its request is answered", async () => {
      await longAsync();
      await requests.feed.wheelAsync(-300);
      const view = Required.of(requests.feed.view.viewport()).getBoundingClientRect();
      const read = Required.of(requests.feed.all(".nol-markdown-paragraph").find(t => t.getBoundingClientRect().top >= view.top));
      const painted = await requests.feed.view.paintedAsync(async () => {
        requests.change(allowed("b-1", "npm test", 5));
        await Wait.until(() => expect(waitingLines()).toBe(0));
        await requests.feed.view.settleAsync();
      }, () => read);

      expect(painted.places).toHaveLength(1);
    });

    it("stays at the chat's end as its request is answered", async () => {
      await longAsync();
      requests.change(allowed("b-1", "npm test", 5));
      await Wait.until(() => expect(waitingLines()).toBe(0));
      await requests.feed.view.settleAsync();

      expect(requests.feed.view.fromEnd()).toBeLessThanOrEqual(1);
    });
  });

  it.each([true, false])("moves nothing after the first frame of a chat that opens with the reply and its request, for the first time and again, with only a reply's last text shown %s", async isLastOnly => {
    setLastOnly(isLastOnly);
    const texts = Array.from({ length: 30 }, (_, index) => `Paragraph ${index}.`);
    requests.feed.put(1, "m0", [...work(), said(4, texts.join("\n\n"), 9)], MessageStatus.Completed, 2, "Lead", 9);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    const reply = new OpeningFrames(requests.feed.view, "m1");
    for (const openAsync of [() => requests.feed.openAsync(), () => requests.feed.reopenAsync()]) {
      const frames = await reply.recordAsync(async () => {
        await openAsync();
        await Wait.until(() => expect(names()).toEqual(["Worked for 7m 1s · 1 request allowed"]));
        await requests.feed.view.settleAsync();
      });

      expect(frames.length).toBeGreaterThan(0);
      expect(Math.max(...frames.map(t => t.end)) - Math.min(...frames.map(t => t.end))).toBeLessThan(1);
    }
  });

  it("moves no row in view when the reply only comes with the page above its request's", async () => {
    for (let index = 0; index < 60; index += 1)
      requests.feed.reply(`Earlier ${index}.`, 0);
    requests.feed.put(61, "m0", work(), MessageStatus.Running, 2);
    requests.asks("Bob", 5, allowed("b-1", "npm test", 5));
    for (let index = 0; index < 60; index += 1)
      requests.feed.own(`Later ${index}.`, 20 + index);
    await requests.feed.tallRows().holdEarlier().openAsync();
    const read = (): HTMLElement => Required.of(requests.feed.all(".nol-markdown-paragraph").at(-1));
    const kept = read();
    const painted = await requests.feed.view.paintedAsync(async () => {
      await requests.feed.readEarlierAsync();
      await requests.feed.view.settleAsync();
    }, () => kept);

    expect([painted.places.length, read() === kept, requests.heads()]).toEqual([1, true, []]);
  });

  it.each([true, false])("moves the focus from a request answered elsewhere to where it went, with only a reply's last text shown %s", async isLastOnly => {
    setLastOnly(isLastOnly);
    requests.feed.replyWith(work(), 2, MessageStatus.Running);
    requests.asks("Bob", 5, command("b-1", "npm test", 5));
    await requests.feed.openAsync();
    await Wait.until(() => expect(requests.feed.all(".nol-teamrun-answer-buttons button")).toHaveLength(2));
    Required.of(requests.feed.all(".nol-teamrun-answer-buttons button")[0]).focus();
    requests.change(allowed("b-1", "npm test", 5));

    await Wait.until(() => expect(document.activeElement?.matches(isLastOnly ? ".name-work .activity-toggle" : "nol-teamrun-request-line .nol-teamrun-answer-toggle")).toBe(true));
  });
});

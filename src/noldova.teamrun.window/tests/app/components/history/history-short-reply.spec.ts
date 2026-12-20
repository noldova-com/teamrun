/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Resources } from "../../../../src/resources";

class ReplyFrames {
  private readonly frames: string[] = [];
  private readonly faults: string[] = [];
  private frame: number = 0;
  private nameTop: number | null = null;
  private textOffset: number | null = null;
  private height: number = 0;
  private readTop: number | null = null;

  public constructor(private readonly feed: OtherChatsFeed, private readonly isUp: boolean) {
  }

  public async duringAsync(moment: string, change: () => Promise<void>): Promise<void> {
    const painted = new MessageChannel();
    painted.port1.onmessage = (): void => this.look(moment);
    const watch = (): void => {
      painted.port2.postMessage(null);
      this.frame = requestAnimationFrame(watch);
    };
    this.look(moment);
    this.frame = requestAnimationFrame(watch);
    try {
      await change();
    }
    finally {
      cancelAnimationFrame(this.frame);
      painted.port1.close();
    }
    this.look(moment);
  }

  public found(): readonly string[] {
    return this.faults;
  }

  public all(): readonly string[] {
    return this.frames;
  }

  private look(moment: string): void {
    const box = (selector: string): DOMRect | undefined => this.feed.all(selector)[0]?.getBoundingClientRect();
    const view = this.feed.view.viewport()?.getBoundingClientRect();
    const name = box("[data-message-id=m17] .nol-message-header");
    const row = box("[data-message-id=m17]");
    const text = box("[data-message-id=m17] .nol-markdown-view:has(> .nol-markdown-blocks:not([hidden]))");
    const read = box("[data-message-id=m15] .nol-markdown-view");
    if (Object.isUndefined(view) || Object.isUndefined(name) || Object.isUndefined(row))
      return;
    const tall = (element: Element | undefined): string => element === undefined ? "-" : element.getBoundingClientRect().height.toFixed(1);
    const parts = this.feed.all("[data-message-id=m17] .nol-message-content > *").map(t => `${(t.firstElementChild ?? t).className.toString().split(" ")[0]} ${tall(t)}`).join(" + ");
    const shown = `${moment}: name ${(name.top - view.top).toFixed(1)}, text ${text === undefined ? "-" : (text.top - name.top).toFixed(1)}, height ${row.height.toFixed(1)}`
      + ` [header ${tall(this.feed.all("[data-message-id=m17] .nol-message-header")[0])}, content ${tall(this.feed.all("[data-message-id=m17] .nol-message-content")[0])} = ${parts}, footer ${tall(this.feed.all("[data-message-id=m17] .nol-message-footer")[0])}]`
      + ` [m16 ${tall(this.feed.all("[data-message-id=m16]")[0])}, below ${(view.bottom - row.bottom).toFixed(1)}, scroll ${this.feed.view.viewport()?.scrollTop.toFixed(1)} of ${this.feed.view.viewport()?.scrollHeight}]`
;
    if (this.frames.at(-1) === shown)
      return;
    this.frames.push(shown);
    const fault = (what: string): void => {
      this.faults.push(`${what} at "${shown}", after ${this.frames.slice(-4, -1).join("; ")}`);
    };
    const nameTop = name.top - view.top;
    const loss = this.height - row.height;
    if (loss >= 0.5)
      fault(`the row lost ${loss.toFixed(1)} px`);
    this.height = Math.max(this.height, row.height);
    if (this.isUp && !Object.isUndefined(read)) {
      const readTop = read.top - view.top;
      if (!Object.isNull(this.readTop) && Math.abs(readTop - this.readTop) >= 0.5)
        fault(`the text read above moved by ${(readTop - this.readTop).toFixed(1)} px`);
      this.readTop = readTop;
    }
    if (!this.isUp && !Object.isNull(this.nameTop) && nameTop - this.nameTop >= 0.5)
      fault(`the name line moved down by ${(nameTop - this.nameTop).toFixed(1)} px`);
    this.nameTop = nameTop;
    if (!Object.isUndefined(text)) {
      const offset = text.top - name.top;
      if (!Object.isNull(this.textOffset) && Math.abs(offset - this.textOffset) >= 0.5)
        fault(`the text moved by ${(offset - this.textOffset).toFixed(1)} px under its name`);
      this.textOffset = offset;
    }
  }
}

describe("HistoryComponent with a short reply", () => {
  const one = "You're welcome.";
  const several = "The trail list now shows the elevation of each note. ".repeat(6);
  const running = (sequence: number, id: string = "t1"): MessageDetail => new MessageDetail(sequence, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: id }, SampleData.timestamp);
  const ran = (sequence: number, id: string = "t1"): MessageDetail => new MessageDetail(sequence, DetailKind.Command, "> npm test\n12 passing", { tool: "Bash", toolUseId: id, output: "12 passing" },
    SampleData.timestamp);
  const said = (sequence: number, text: string): MessageDetail => SampleData.detail(sequence, DetailKind.Text, text);
  const shapes: readonly (readonly [string, readonly (readonly [string, readonly MessageDetail[], MessageStatus])[]])[] = [
    ["text only, one line", [["text", [said(0, one)], MessageStatus.Running], ["end", [said(0, one)], MessageStatus.Completed]]],
    ["text only, several lines", [["text", [said(0, several)], MessageStatus.Running], ["end", [said(0, several)], MessageStatus.Completed]]],
    ["text, then a step", [["text", [said(0, one)], MessageStatus.Running], ["step", [said(0, one), running(1)], MessageStatus.Running],
      ["step done", [said(0, one), ran(1)], MessageStatus.Running], ["end", [said(0, one), ran(1)], MessageStatus.Completed]]],
    ["a step, then text", [["step", [running(0)], MessageStatus.Running], ["step done", [ran(0)], MessageStatus.Running],
      ["text", [ran(0), said(1, several)], MessageStatus.Running], ["end", [ran(0), said(1, several)], MessageStatus.Completed]]],
    ["a running step under a text, folded into its run", [["text", [ran(0), said(1, one)], MessageStatus.Running],
      ["step", [ran(0), said(1, one), running(2, "t2")], MessageStatus.Running], ["step done", [ran(0), said(1, one), ran(2, "t2")], MessageStatus.Running],
      ["next step", [ran(0), said(1, one), ran(2, "t2"), running(3, "t3")], MessageStatus.Running],
      ["folded", [ran(0), said(1, one), ran(2, "t2"), ran(3, "t3")], MessageStatus.Running], ["end", [ran(0), said(1, one), ran(2, "t2"), ran(3, "t3")], MessageStatus.Completed]]],
    ["steps only", [["step", [running(0)], MessageStatus.Running], ["step done", [ran(0)], MessageStatus.Running],
      ["next step", [ran(0), running(1, "t2")], MessageStatus.Running], ["folded", [ran(0), ran(1, "t2")], MessageStatus.Running],
      ["end", [ran(0), ran(1, "t2")], MessageStatus.Completed]]],
    ["an empty reply", [["end", [], MessageStatus.Completed]]]
  ];
  const cases = shapes.flatMap(([shape, moments]) => [false, true].flatMap(isLastTextOnly => [12, 13, 18].flatMap(size => [false, true].map(isUp =>
    [shape, isLastTextOnly ? "only the last text" : "every text", size, isUp ? "scrolled up" : "at the end", moments, isLastTextOnly, isUp] as const))));
  let feed: OtherChatsFeed;

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    feed.release();
  });

  it.each(cases)("%s, %s, Message text size %d, %s: keeps the name line and all above it in place, shows the text once at its place and never takes room back",
    async (shape, setting, size, place, moments, isLastTextOnly, isUp) => {
      feed = new OtherChatsFeed();
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      for (let minute = 0; minute < 8; minute++)
        feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
      await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("ty", 9).openAsync();
      await feed.scrollToEndAsync();
      if (isUp)
        await feed.scrollByAsync(-250);
      const frames = new ReplyFrames(feed, isUp);
      for (const [moment, details, status] of [["pending", [], MessageStatus.Pending], ["running", [], MessageStatus.Running], ...moments] as const)
        await frames.duringAsync(moment, () => feed.putAsync(17, "m16", details, status, 9));
      console.log(["FRAMES", shape, setting, size, place, ...frames.all()].join(" | "));

      expect(frames.found()).toEqual([]);
    });
});

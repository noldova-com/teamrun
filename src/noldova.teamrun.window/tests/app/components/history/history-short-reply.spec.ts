/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

class ReplyMoment {
  public readonly name: string;
  public readonly details: readonly MessageDetail[];
  public readonly status: MessageStatus;

  public constructor(name: string, details: readonly MessageDetail[], status: MessageStatus) {
    this.name = name;
    this.details = details;
    this.status = status;
  }
}

class ReplyShape {
  public readonly name: string;
  public readonly moments: readonly ReplyMoment[];

  public constructor(name: string, moments: readonly ReplyMoment[]) {
    this.name = name;
    this.moments = moments;
  }
}

class ShortReplyCase {
  public readonly shape: ReplyShape;
  public readonly isLastTextOnly: boolean;
  public readonly size: number;
  public readonly isUp: boolean;
  public readonly shapeName: string;
  public readonly setting: string;
  public readonly place: string;

  public constructor(shape: ReplyShape, isLastTextOnly: boolean, size: number, isUp: boolean) {
    this.shape = shape;
    this.isLastTextOnly = isLastTextOnly;
    this.size = size;
    this.isUp = isUp;
    this.shapeName = shape.name;
    this.setting = isLastTextOnly ? "only the last text" : "every text";
    this.place = isUp ? "scrolled up" : "at the end";
  }
}

class NameFrame {
  public readonly top: number;
  public readonly height: number;

  public constructor(top: number, height: number) {
    this.top = top;
    this.height = height;
  }
}

class NamePlace {
  private readonly isUp: boolean;
  private startTop: number | null = null;
  private startHeight: number = 0;
  private tallest: number = 0;
  private lastTop: number = 0;
  private lastHeight: number = 0;

  public constructor(isUp: boolean) {
    this.isUp = isUp;
  }

  public see(top: number, height: number): readonly string[] {
    const faults: string[] = [];
    if (Object.isNull(this.startTop)) {
      this.startTop = top;
      this.startHeight = height;
      this.lastTop = top;
      this.lastHeight = height;
    }
    this.tallest = Math.max(this.tallest, height);
    const drift = top - this.startTop;
    const growth = this.isUp ? 0 : Math.ceil(this.tallest - this.startHeight);
    if (drift >= 0.5)
      faults.push(`the name line moved down by ${drift.toFixed(1)} px`);
    if (drift <= -growth - 0.5)
      faults.push(`the name line moved up by ${(-drift).toFixed(1)} px while the row grew by ${growth.toFixed(1)} px`);
    const step = top - this.lastTop;
    const grown = this.isUp ? 0 : Math.ceil(Math.max(0, height - this.lastHeight));
    if (step >= 0.5)
      faults.push(`the name line moved back down by ${step.toFixed(1)} px from one frame to the next`);
    if (step <= -grown - 0.5)
      faults.push(`the name line moved up by ${(-step).toFixed(1)} px from one frame to the next while the row grew by ${grown.toFixed(1)} px`);
    this.lastTop = top;
    this.lastHeight = height;
    return faults;
  }
}

class ReplyFrames {
  private readonly feed: OtherChatsFeed;
  private readonly isUp: boolean;
  private readonly isLastTextOnly: boolean;
  private readonly frames: string[] = [];
  private readonly faults: string[] = [];
  private readonly namePlace: NamePlace;
  private frame: number = 0;
  private textOffset: number | null = null;
  private height: number = 0;
  private readTop: number | null = null;
  private isTextSeen: boolean = false;
  private isRowShown: boolean = false;
  private isTextShown: boolean = false;

  public constructor(feed: OtherChatsFeed, isUp: boolean, isLastTextOnly: boolean) {
    this.feed = feed;
    this.isUp = isUp;
    this.isLastTextOnly = isLastTextOnly;
    this.namePlace = new NamePlace(isUp);
  }

  public async duringAsync(moment: ReplyMoment, change: () => Promise<void>): Promise<void> {
    const painted = new MessageChannel();
    painted.port1.onmessage = (): void => this.look(moment.name);
    const watch = (): void => {
      painted.port2.postMessage(null);
      this.frame = requestAnimationFrame(watch);
    };
    this.look(moment.name);
    this.frame = requestAnimationFrame(watch);
    try {
      await change();
      if (this.isTextDue(moment))
        await Wait.until(() => {
          this.look(moment.name);
          expect(this.isTextShown || this.isUp && !this.isRowShown).toBe(true);
        }, MarkdownWait.coldImport).catch(() => undefined);
    }
    finally {
      cancelAnimationFrame(this.frame);
      painted.port1.close();
    }
    this.look(moment.name);
    if (!this.isRowShown && !this.isUp)
      this.fault(`the reply isn't shown once "${moment.name}" settled`);
    if (this.isRowShown && this.isTextDue(moment) && !this.isTextShown)
      this.fault(`the reply's text isn't shown once "${moment.name}" settled`);
  }

  public found(): readonly string[] {
    return this.faults;
  }

  public all(): readonly string[] {
    return this.frames;
  }

  private isTextDue(moment: ReplyMoment): boolean {
    return moment.details.some(t => t.kind === DetailKind.Text) && (!this.isLastTextOnly || moment.status !== MessageStatus.Running && !this.isUp);
  }

  private fault(what: string): void {
    this.faults.push(`${what}, after ${this.frames.slice(-4).join("; ")}`);
  }

  private look(moment: string): void {
    const box = (selector: string): DOMRect | undefined => this.feed.all(selector)[0]?.getBoundingClientRect();
    const view = this.feed.view.viewport()?.getBoundingClientRect();
    if (Object.isUndefined(view)) {
      this.fault(`the chat isn't shown at "${moment}"`);
      return;
    }
    const name = box("[data-message-id=m17] .nol-message-header");
    const row = box("[data-message-id=m17]");
    const text = box("[data-message-id=m17] .nol-markdown-view:has(> .nol-markdown-blocks:not([hidden]))");
    const read = box("[data-message-id=m15] .nol-markdown-view");
    const top = (rect: DOMRect | undefined, from: number): string => Object.isUndefined(rect) ? "-" : (rect.top - from).toFixed(1);
    const tall = (element: Element | undefined): string => Object.isUndefined(element) ? "-" : element.getBoundingClientRect().height.toFixed(1);
    const parts = this.feed.all("[data-message-id=m17] .nol-message-content > *").map(t => `${(t.firstElementChild ?? t).className.toString().split(" ")[0]} ${tall(t)}`).join(" + ");
    const shown = `${moment}: read ${top(read, view.top)}, name ${top(name, view.top)}, text ${Object.isUndefined(name) ? "-" : top(text, name.top)}, height ${Object.isUndefined(row) ? "-" : row.height.toFixed(1)}`
      + ` [header ${tall(this.feed.all("[data-message-id=m17] .nol-message-header")[0])}, content ${tall(this.feed.all("[data-message-id=m17] .nol-message-content")[0])} = ${parts}, footer ${tall(this.feed.all("[data-message-id=m17] .nol-message-footer")[0])}]`
      + ` [m16 ${tall(this.feed.all("[data-message-id=m16]")[0])}, below ${Object.isUndefined(row) ? "-" : (view.bottom - row.bottom).toFixed(1)}, scroll ${this.feed.view.viewport()?.scrollTop.toFixed(1)} of ${this.feed.view.viewport()?.scrollHeight}]`;
    this.isRowShown = !Object.isUndefined(row) && !Object.isUndefined(name);
    this.isTextShown = this.isRowShown && !Object.isUndefined(text);
    if (this.frames.at(-1) === shown)
      return;
    this.frames.push(shown);
    if (this.isUp)
      this.lookAtReader(read, view);
    if (Object.isUndefined(row) || Object.isUndefined(name))
      return;
    const loss = this.height - row.height;
    if (loss >= 0.5)
      this.fault(`the row lost ${loss.toFixed(1)} px`);
    this.height = Math.max(this.height, row.height);
    for (const fault of this.namePlace.see(name.top - view.top, row.height))
      this.fault(fault);
    if (Object.isUndefined(text)) {
      if (this.isTextSeen && !this.isLastTextOnly)
        this.fault("the text disappeared");
      return;
    }
    this.isTextSeen = true;
    const offset = text.top - name.top;
    if (!Object.isNull(this.textOffset) && Math.abs(offset - this.textOffset) >= 0.5)
      this.fault(`the text moved by ${(offset - this.textOffset).toFixed(1)} px under its name`);
    this.textOffset = offset;
  }

  private lookAtReader(read: DOMRect | undefined, view: DOMRect): void {
    if (Object.isUndefined(read)) {
      this.fault("the text read above isn't shown");
      return;
    }
    const readTop = read.top - view.top;
    if (!Object.isNull(this.readTop) && Math.abs(readTop - this.readTop) >= 0.5)
      this.fault(`the text read above moved by ${(readTop - this.readTop).toFixed(1)} px`);
    this.readTop = readTop;
  }
}

describe("The short reply's name line check", () => {
  const faultsOf = (isUp: boolean, ...frames: readonly NameFrame[]): readonly string[] => {
    const place = new NamePlace(isUp);
    return frames.flatMap(t => place.see(t.top, t.height));
  };
  const at = (top: number, height: number): NameFrame => new NameFrame(top, height);

  it("fails a name line that bounces back down and up again after its row grew, at the chat's end", () => {
    expect(faultsOf(false, at(300, 80), at(240, 140), at(260, 140), at(240, 140))).toEqual([
      "the name line moved back down by 20.0 px from one frame to the next",
      "the name line moved up by 20.0 px from one frame to the next while the row grew by 0.0 px"]);
  });

  it("passes a name line that moves up with its row's growth at the chat's end, rounded up to the whole pixel the list scrolls by", () => {
    expect(faultsOf(false, at(300, 80), at(284, 95.3), at(284, 95.7), at(276, 103.2))).toEqual([]);
  });

  it("fails any move of the name line while the reader is scrolled up", () => {
    expect(faultsOf(true, at(300, 80), at(300, 140), at(299, 140))).toEqual([
      "the name line moved up by 1.0 px while the row grew by 0.0 px",
      "the name line moved up by 1.0 px from one frame to the next while the row grew by 0.0 px"]);
  });
});

describe("HistoryComponent with a short reply", () => {
  const one = "You're welcome.";
  const several = "The trail list now shows the elevation of each note. ".repeat(6);
  const running = (sequence: number, id: string = "t1"): MessageDetail => new MessageDetail(sequence, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: id }, SampleData.timestamp);
  const ran = (sequence: number, id: string = "t1"): MessageDetail => new MessageDetail(sequence, DetailKind.Command, "> npm test\n12 passing", { tool: "Bash", toolUseId: id, output: "12 passing" },
    SampleData.timestamp);
  const said = (sequence: number, text: string): MessageDetail => SampleData.detail(sequence, DetailKind.Text, text);
  const working = (name: string, ...details: MessageDetail[]): ReplyMoment => new ReplyMoment(name, details, MessageStatus.Running);
  const ended = (...details: MessageDetail[]): ReplyMoment => new ReplyMoment("end", details, MessageStatus.Completed);
  const shapes: readonly ReplyShape[] = [
    new ReplyShape("text only, one line", [working("text", said(0, one)), ended(said(0, one))]),
    new ReplyShape("text only, several lines", [working("text", said(0, several)), ended(said(0, several))]),
    new ReplyShape("text, then a step", [working("text", said(0, one)), working("step", said(0, one), running(1)), working("step done", said(0, one), ran(1)), ended(said(0, one), ran(1))]),
    new ReplyShape("a step, then text", [working("step", running(0)), working("step done", ran(0)), working("text", ran(0), said(1, several)), ended(ran(0), said(1, several))]),
    new ReplyShape("a running step under a text, folded into its run", [working("text", ran(0), said(1, one)), working("step", ran(0), said(1, one), running(2, "t2")),
      working("step done", ran(0), said(1, one), ran(2, "t2")), working("next step", ran(0), said(1, one), ran(2, "t2"), running(3, "t3")),
      working("folded", ran(0), said(1, one), ran(2, "t2"), ran(3, "t3")), ended(ran(0), said(1, one), ran(2, "t2"), ran(3, "t3"))]),
    new ReplyShape("steps only", [working("step", running(0)), working("step done", ran(0)), working("next step", ran(0), running(1, "t2")), working("folded", ran(0), ran(1, "t2")),
      ended(ran(0), ran(1, "t2"))]),
    new ReplyShape("an empty reply", [ended()])
  ];
  const cases: readonly ShortReplyCase[] = shapes.flatMap(shape => [false, true].flatMap(isLastTextOnly => [12, 13, 18].flatMap(size => [false, true].map(isUp =>
    new ShortReplyCase(shape, isLastTextOnly, size, isUp)))));
  let feed: OtherChatsFeed;

  afterEach(() => {
    SizedChat.paint(TextSizeCase.default);
    feed.release();
  });

  it.each(cases)("$shapeName, $setting, Message text size $size, $place: keeps the name line and all above it in place, shows the text once at its place and never takes room back",
    async ({ shape, isLastTextOnly, size, isUp }) => {
      feed = new OtherChatsFeed();
      SizedChat.paint(TextSizeCase.default.withMessage(size));
      for (let minute = 0; minute < 8; minute++)
        feed.own("Go.", minute).reply("A long answer. ".repeat(60), minute);
      await feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("ty", 9).openAsync();
      await feed.scrollToEndAsync();
      if (isUp)
        await feed.scrollByAsync(-250);
      const frames = new ReplyFrames(feed, isUp, isLastTextOnly);
      for (const moment of [new ReplyMoment("pending", [], MessageStatus.Pending), new ReplyMoment("running", [], MessageStatus.Running), ...shape.moments])
        await frames.duringAsync(moment, () => feed.putAsync(17, "m16", moment.details, moment.status, 9));

      expect(frames.found(), frames.all().join("\n")).toEqual([]);
    });
});

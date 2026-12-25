/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { HistoryView } from "../../../fixtures/history-view.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { PressedLineCase } from "../../../fixtures/pressed-line-case.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent keeping the line of a live step where it was pressed", () => {
  const before = 12;
  const toggle = ".step-live-toggle";
  const command = (sequence: number, output: string): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, `> npm test ${sequence}\n${output}`, { tool: "Bash", toolUseId: `b${sequence}`, title: `Run ${sequence}` }, SampleData.timestamp);
  const text = SampleData.detail(1, DetailKind.Text, "Installed.");
  const long = Array.from({ length: 60 }, (_, index) => `Line ${index}.`).join("\n");
  const alone = [command(0, long)];
  const inRun = [command(0, "Installed."), command(1, long)];
  const inShortRun = [command(0, "Installed."), command(1, "Passed.")];
  const afterText = [command(0, "Installed."), text, command(2, long)];
  let feed: OtherChatsFeed;

  const middleOf = (selector: string): number => {
    const line = feed.all(selector).at(-1);
    return feed.view.insideOf(line) + (line?.getBoundingClientRect().height ?? Number.NaN) / 2;
  };
  const openAsync = async (steps: readonly MessageDetail[], isAtEnd: boolean, later: number = 0, earlier: number = before): Promise<void> => {
    for (let index = 0; index < earlier; index++)
      feed.own(`Message ${index}.\n\nIts second line.`, 0);
    feed.put(earlier, `m${earlier - 1}`, steps, MessageStatus.Running, 1);
    for (let index = 0; index < later; index++)
      feed.own(`Later ${index}.\n\nIts second line.`, 2);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(toggle)).toHaveLength(1), MarkdownWait.coldImport);
    if (!isAtEnd)
      await feed.scrollByAsync(-60);
    await feed.view.settleAsync();
  };
  const placesAsync = async (selector: string): Promise<readonly number[]> => {
    const places: number[] = [];
    Required.of(feed.all(toggle).at(-1)).click();
    for (let frame = 0; frame < 5; frame++) {
      await HistoryView.renderedFrameAsync();
      places.push(middleOf(selector));
    }
    await feed.view.settleAsync();
    return [...places, middleOf(selector)];
  };
  const movesOf = (places: readonly number[], place: number): readonly number[] => places.map(t => Math.round((t - place) * 10) / 10);
  const still: readonly number[] = [0, 0, 0, 0, 0, 0];

  const start = (): void => {
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, false);
  };

  beforeEach(start);

  afterEach(() => feed.release());

  it.each([true, false].flatMap(t => [
    new PressedLineCase("after an earlier step, which is then listed above it", inRun, t),
    new PressedLineCase("with a short result, after an earlier step", inShortRun, t)
  ]))("keeps the line $place, with the chat at its end: $isAtEnd", async ({ steps, isAtEnd }) => {
    await openAsync(steps, isAtEnd);
    const place = middleOf(toggle);
    const places = await placesAsync(".call-row");

    expect(feed.all(".call-row")).toHaveLength(2);
    expect(movesOf(places, place)).toEqual(still);
  });

  it.each([true, false].flatMap(t => [
    new PressedLineCase("alone in its reply", alone, t),
    new PressedLineCase("after a text", afterText, t),
    new PressedLineCase("alone in its reply, under the name", alone, t, true),
    new PressedLineCase("after a text, under the name", afterText, t, true),
    new PressedLineCase("after an earlier step, under the name", inRun, t, true)
  ]))(
    "keeps the line $place when its step opens under it, with the chat at its end: $isAtEnd", async ({ steps, isAtEnd, isLastTextOnly }) => {
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly);
      await openAsync(steps, isAtEnd);
      const place = middleOf(toggle);

      expect(movesOf(await placesAsync(toggle), place)).toEqual(still);
      expect(feed.all(".live-step-card")).toHaveLength(1);
    });

  it("moves the line by no more than a short chat can't scroll, and not at all once it can scroll far enough", async () => {
    const viewport = (): HTMLElement => Required.of(feed.view.viewport());
    const openAtAsync = async (height: number): Promise<number> => {
      feed.release();
      TestBed.resetTestingModule();
      start();
      await openAsync(inShortRun, true, 0, 1);
      feed.view.element().style.height = `${height}px`;
      await feed.view.settleAsync();
      const place = middleOf(toggle);
      return Required.of((await placesAsync(".call-row")).at(-1)) - place;
    };
    const whole = await openAtAsync(600);
    const unscrolled = viewport().scrollHeight - viewport().clientHeight;
    feed.view.element().style.height = "100px";
    await feed.view.settleAsync();
    const opened = viewport().scrollHeight;
    const part = await openAtAsync(opened - 10);
    const scrolled = viewport().scrollHeight - viewport().clientHeight;
    const none = await openAtAsync(opened - Math.ceil(whole) - 1);

    expect([unscrolled, scrolled]).toEqual([0, 10]);
    expect(whole).toBeGreaterThan(20);
    expect(Math.abs(whole - part - 10)).toBeLessThan(1);
    expect(Math.abs(none)).toBeLessThan(1);
  });

  it("keeps the line when its step closes under it, with messages below", async () => {
    await openAsync(alone, false, before);
    await feed.view.settleAsync();
    await feed.scrollByAsync(middleOf(toggle) - 200);
    await placesAsync(toggle);
    const place = middleOf(toggle);

    expect(movesOf(await placesAsync(toggle), place)).toEqual(still);
    expect(feed.all(".live-step-card")).toHaveLength(0);
  });

  it("follows the chat's end again once the step closes there", async () => {
    await openAsync(alone, true);
    await placesAsync(toggle);
    await placesAsync(toggle);
    const end = Math.round(feed.view.fromEnd());
    await feed.putAsync(before + 1, `m${before - 1}`, [SampleData.detail(0, DetailKind.Text, long.replaceAll("\n", "\n\n"))], MessageStatus.Completed, 2);
    await feed.view.settleAsync();

    expect([end, Math.round(feed.view.fromEnd())]).toEqual([0, 0]);
  });
});

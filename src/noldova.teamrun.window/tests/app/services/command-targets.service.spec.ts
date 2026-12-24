/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatFileActions } from "../../../src/app/models/chat-file-actions";
import { CommandTargetsService } from "../../../src/app/services/command-targets.service";
import { Resources } from "../../../src/resources";
import { RecordingWindowPartContext } from "../../fixtures/recording-window-part-context.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("CommandTargetsService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps one set of targets per window", () => {
    const context = new RecordingWindowPartContext();

    expect(CommandTargetsService.of(context)).toBe(CommandTargetsService.of(context));
    expect(CommandTargetsService.of(new RecordingWindowPartContext())).not.toBe(CommandTargetsService.of(context));
  });

  it("focuses the composer of the conversation asked for, ignoring an earlier composer's withdrawal", () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    const focused: string[] = [];
    const withdrawFirst = targets.provideComposer("c1", () => focused.push("first"));
    const withdrawSecond = targets.provideComposer("c1", () => focused.push("second"));
    targets.provideComposer("c2", () => focused.push("other"));

    targets.focusComposer("c1");
    withdrawFirst();
    targets.focusComposer("c1");
    withdrawSecond();

    expect(focused).toEqual(["second", "second"]);
    expect([targets.canFocusComposer("c1"), targets.canFocusComposer("c2")]).toEqual([false, true]);
  });

  it("opens the settings of the conversation's latest composer, and of none once it is withdrawn", () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    const opened: string[] = [];
    targets.provideComposer("c1", () => undefined, () => false, () => opened.push("first"));
    const withdraw = targets.provideComposer("c1", () => undefined, () => false, () => opened.push("second"));
    targets.provideComposer("c2", () => undefined);

    targets.openComposerSettings("c1");
    targets.openComposerSettings("c2");
    targets.openComposerSettings("c3");
    withdraw();
    targets.openComposerSettings("c1");

    expect(opened).toEqual(["second"]);
  });

  it("focuses a composer asked for before it exists once it appears, and only the one asked for last", async () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    const focused: string[] = [];

    targets.focusComposer("c3");
    targets.focusComposer("c1");
    targets.provideComposer("c3", () => focused.push("c3"));
    targets.provideComposer("c1", () => focused.push("c1"));
    expect(focused).toEqual([]);
    await Wait.until(() => expect(focused).toEqual(["c1"]));
    targets.provideComposer("c1", () => focused.push("again"));

    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    expect(focused).toEqual(["c1"]);
  });

  it("quotes into the composer of the chat asked for, and into one that isn't open yet once it appears, only once", async () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    const quoted: string[] = [];
    const provide = (id: string): () => void => targets.provideComposer(id, () => undefined, () => false, () => undefined, () => false, t => quoted.push(`${id}: ${t}`));
    provide("c1");

    targets.quote("c1", "open");
    targets.quote("c2", "early");
    targets.provideComposer("c3", () => undefined);
    targets.quote("c3", "ignored");
    const before = [...quoted];
    const withdraw = provide("c2");
    await Wait.until(() => expect(quoted).toEqual(["c1: open", "c2: early"]));
    withdraw();
    provide("c2");
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    expect([before, quoted]).toEqual([["c1: open"], ["c1: open", "c2: early"]]);
  });

  it("passes a file to the chat's latest conversation, and to none once it is withdrawn", () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    const asked: string[] = [];
    const provide = (name: string): () => void => targets.provideFiles("c1", new ChatFileActions(
      (path, messageId, sourceChatId) => asked.push(`${name} opens ${path} of ${messageId} from ${sourceChatId}`),
      (path, sourceChatId) => asked.push(`${name} shows ${path} from ${sourceChatId}`)));
    const withdrawFirst = provide("first");
    const withdrawSecond = provide("second");
    withdrawFirst();

    const offered = targets.canOpenFiles("c1");
    targets.openFile("c1", "a.md", "m1", "c9");
    targets.showFile("c1", "a.md", "c9");
    withdrawSecond();
    targets.openFile("c1", "b.md", null, "c1");
    targets.showFile("c1", "b.md", "c1");

    expect([offered, targets.canOpenFiles("c1"), asked]).toEqual([true, false, ["second opens a.md of m1 from c9", "second shows a.md from c9"]]);
  });

  it("leaves a chat with no composer to the runtime's answer, and counts one with a composer as fresh as its composer says", () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    let isFresh = true;
    const states = (): boolean[] => ["c1", "c2"].map(t => targets.isFresh(t));

    const withdraw = targets.provideComposer("c1", () => undefined, () => isFresh);
    targets.provideComposer("c2", () => undefined);
    const shown = states();
    isFresh = false;
    const typed = states();
    withdraw();

    expect([shown, typed, states()]).toEqual([[true, false], [false, false], [true, false]]);
  });

  it("says the person types in a chat while a composer says so, and not with a composer that doesn't say or none", () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    let typing = true;

    const none = targets.isTypingInAnyChat();
    const withdraw = targets.provideComposer("c1", () => undefined, () => false, () => undefined, () => typing);
    targets.provideComposer("c2", () => undefined);
    const typed = targets.isTypingInAnyChat();
    typing = false;
    const stopped = targets.isTypingInAnyChat();
    typing = true;
    withdraw();

    expect([none, typed, stopped, targets.isTypingInAnyChat()]).toEqual([false, true, false, false]);
  });

  it("says the person types for the settle time after a key, until a message is sent, and while a composer says so", () => {
    let now = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());

    const before = targets.isTyping();
    targets.keyPressed();
    const pressed = targets.isTyping();
    targets.messageSent();
    const sent = targets.isTyping();
    targets.keyPressed();
    now += Resources.typingSettleTime - 1;
    const pressedAgain = targets.isTyping();
    now += 1;
    const settled = targets.isTyping();
    targets.provideComposer("c1", () => undefined, () => false, () => undefined, () => true);

    expect([before, pressed, sent, pressedAgain, settled, targets.isTyping()]).toEqual([false, true, false, true, false, true]);
  });

  it("runs one start at a time, each after the one before has ended, also when that one failed", async () => {
    const targets = CommandTargetsService.of(new RecordingWindowPartContext());
    const steps: string[] = [];
    let release = (): void => undefined;
    const held = new Promise<void>(resolve => release = resolve);

    const first = targets.startOneAtATime(async () => {
      steps.push("first");
      await held;
      throw new Error("Refused");
    });
    const second = targets.startOneAtATime(async () => {
      steps.push("second");
      return 2;
    });
    await Promise.resolve();
    const waiting = [...steps];
    release();

    await expect(first).rejects.toThrow("Refused");
    await expect(second).resolves.toBe(2);
    expect([waiting, steps]).toEqual([["first"], ["first", "second"]]);
  });
});

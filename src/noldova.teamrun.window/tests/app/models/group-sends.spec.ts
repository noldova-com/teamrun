/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { GroupSends } from "../../../src/app/models/group-sends";
import { PendingValue } from "../../../src/app/models/pending-value";
import { Wait } from "../../fixtures/wait.fixture";

describe("GroupSends", () => {
  const marked = (sends: GroupSends): GroupSends => {
    sends.replies.set(new Set(["r1"]));
    sends.skipped.set(new Set(["bob"]));
    sends.stopAsked.set(true);
    return sends;
  };
  const marksOf = (sends: GroupSends): unknown[] => [[...sends.replies()], [...sends.skipped()], sends.stopAsked()];
  const kept = [["r1"], ["bob"], true];

  it("keeps a newer Stop when an earlier one ends", () => {
    const sends = new GroupSends();
    sends.askStop();
    const earlier = sends.lastStop;
    sends.askStop();

    sends.endStop(earlier);
    const isKept = sends.stopAsked();
    sends.endStop(sends.lastStop);

    expect([isKept, sends.stopAsked()]).toEqual([true, false]);
  });

  it("is preparing only while a send waits and none is being delivered", async () => {
    const sends = new GroupSends();
    const before = sends.isPreparing;
    const sending = sends.next(() => Promise.resolve(true));
    const waiting = sends.isPreparing;
    sends.sending.set(true);
    const delivering = sends.isPreparing;
    sends.sending.set(false);
    await sending;
    await Wait.until(() => expect(sends.pending()).toBe(0));

    expect([before, waiting, delivering, sends.isPreparing]).toEqual([false, true, false, false]);
  });

  it("lets go of the last send's marks when a panel opens while no other is open and nothing is sent", () => {
    const sends = marked(new GroupSends());

    sends.enter();

    expect(marksOf(sends)).toEqual([[], [], false]);
  });

  it("keeps the marks when a second panel opens beside the first, and lets them go once both were closed", () => {
    const sends = new GroupSends();
    sends.enter();
    marked(sends).enter();
    const both = marksOf(sends);
    sends.leave();
    sends.leave();

    sends.enter();

    expect([both, marksOf(sends)]).toEqual([kept, [[], [], false]]);
  });

  it("keeps the marks when a panel opens while a send runs", async () => {
    const sends = marked(new GroupSends());
    let finish = (_: boolean): void => undefined;
    const sending = sends.next(() => new Promise<boolean>(resolve => {
      finish = resolve;
    }));
    await Promise.resolve();

    sends.enter();
    finish(true);

    expect([marksOf(sends), await sending]).toEqual([kept, true]);
  });

  it("starts a send only after the one before, also when that one fails, and none that waited when a stop came", async () => {
    const sends = new GroupSends();
    const started: string[] = [];
    let fail = (_: Error): void => undefined;
    const send = (name: string): Promise<boolean> => {
      started.push(name);
      return Promise.resolve(true);
    };
    const first = sends.next(() => new Promise<boolean>((_, reject) => {
      started.push("first");
      fail = reject;
    }));
    const stopped = sends.next(() => send("stopped"));
    await Promise.resolve();
    sends.askStop();
    const second = sends.next(() => send("second"));
    const during = [...started];

    fail(new Error("Not sent."));

    await expect(first).rejects.toThrow("Not sent.");
    expect([during, await stopped, await second, started]).toEqual([["first"], false, true, ["first", "second"]]);
  });

  it("ends a send's wait at a stop at once, counts it until then, and lets a later one start only once the running one is over", async () => {
    const sends = new GroupSends();
    const running = new PendingValue<boolean>();
    const started: string[] = [];
    const first = sends.next(() => running.promise);
    const held = sends.next(() => Promise.resolve(true), new PendingValue<null>().promise);
    await Promise.resolve();
    const before = sends.pending();
    const stopped = sends.stopped;

    sends.askStop();
    const ended = [await stopped, await held];
    const later = sends.next(() => {
      started.push("later");
      return Promise.resolve(true);
    });
    await Promise.resolve();
    const during = [...started];
    running.resolve(true);

    expect([before, ended, during, await first, await later, started]).toEqual([2, [null, false], [], true, true, ["later"]]);
    await Wait.until(() => expect(sends.pending()).toBe(0));
  });

  it("holds a send's place until its message is ready, and starts it not at all when a stop came by then", async () => {
    const sends = new GroupSends();
    const started: string[] = [];
    const send = (name: string): (() => Promise<boolean>) => () => {
      started.push(name);
      return Promise.resolve(true);
    };
    const ready = [new PendingValue<null>(), new PendingValue<null>()];
    const first = sends.next(send("first"), ready[0]?.promise);
    const second = sends.next(send("second"));
    await Promise.resolve();
    const before = [...started];
    ready[0]?.resolve(null);
    const both = [await first, await second];
    const stopped = sends.next(send("stopped"), ready[1]?.promise);
    sends.askStop();
    ready[1]?.resolve(null);

    expect([before, both, await stopped, started]).toEqual([[], [true, true], false, ["first", "second"]]);
  });
});

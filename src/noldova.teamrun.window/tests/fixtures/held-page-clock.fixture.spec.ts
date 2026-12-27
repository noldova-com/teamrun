/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HeldPageClock } from "./held-page-clock.fixture";
import { SetPageTime } from "./set-page-time.fixture";

describe("HeldPageClock", () => {
  let page: SetPageTime;
  let clock: HeldPageClock;

  const check = (duration: number = 0): void => clock.run(() => page.pass(duration));

  beforeEach(() => {
    page = new SetPageTime();
    clock = new HeldPageClock(page);
  });

  it("never passes on the first check, however long that takes", () => {
    check(5_000);
    const passed = [clock.hasPassed(1)];
    page.drawTwice();
    check();
    clock.hasPassed(1);
    page.drawTwice();
    passed.push(clock.hasPassed(1));

    expect(passed).toEqual([false, true]);
  });

  it("counts a hold for 20 ms, so a page held for longer than the limit doesn't use it up", () => {
    check();
    page.pass(5_000);
    check();
    const passed = [clock.hasPassed(21)];
    page.drawTwice();
    passed.push(clock.hasPassed(21), clock.hasPassed(20));
    page.drawTwice();
    passed.push(clock.hasPassed(20));

    expect(passed).toEqual([false, false, false, true]);
  });

  it("passes only once the page has had two frames after the limit, each with a turn, also when nothing held the page", () => {
    check();
    page.drawTwice();
    page.pass(20);
    check();
    const passed = [clock.hasPassed(20)];
    for (let frame = 0; frame < 2; frame++) {
      page.turn();
      passed.push(clock.hasPassed(20));
      page.draw();
      passed.push(clock.hasPassed(20));
      page.turn();
      passed.push(clock.hasPassed(20));
    }

    expect(passed).toEqual([false, false, false, false, false, false, true]);
  });

  it("isn't put off by holds that come after the one at which the limit passed", () => {
    check();
    page.pass(400);
    check();
    const passed = [clock.hasPassed(1)];
    page.draw();
    page.pass(400);
    check();
    page.turn();
    page.draw();
    page.turn();
    page.pass(400);
    passed.push(clock.hasPassed(1));

    expect(passed).toEqual([false, true]);
  });

  it("counts the whole time of the wait's own checks, and as no hold", () => {
    check(60);
    check(60);
    const error = new Error("Not yet.");
    const explained = clock.explain(error);
    const passed = [clock.hasPassed(121)];
    clock.hasPassed(120);
    page.drawTwice();
    passed.push(clock.hasPassed(121), clock.hasPassed(120));

    expect([passed, explained === error, error.message]).toEqual([[false, false, true], true, "Not yet."]);
  });

  it("adds the time the page was held to the check's own error, or to a new one with that error as its cause when its message is read-only", () => {
    page.pass(400);
    check();
    page.pass(300);
    const error = new Error("Not yet.");
    const readOnly = new DOMException("Not there.");
    const held = "\nThe page was held for 700 ms of this wait.";

    const explained = [clock.explain(error), clock.explain(readOnly)];

    expect(explained[0]).toBe(error);
    expect(error.message).toBe(`Not yet.${held}`);
    expect(explained[1]).toEqual(new Error(`Not there.${held}`, { cause: readOnly }));
    expect(readOnly.message).toBe("Not there.");
  });
});

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { RequestSightService } from "../../../src/app/services/request-sight.service";
import { RequestList } from "../../fixtures/request-list.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("RequestSightService", () => {
  const lists: RequestList[] = [];
  let sight: RequestSightService;

  const list = (rows: number = 10, isDrawn: boolean = true): RequestList => {
    const added = new RequestList(rows, isDrawn);
    lists.push(added);
    return added;
  };
  const lookAsync = async (at: RequestList): Promise<readonly string[]> => {
    const before = sight.looks();
    sight.look(at.viewport);
    await Wait.until(() => expect(sight.looks()).toBeGreaterThan(before));
    return [...sight.inView()];
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [RequestSightService] });
    sight = TestBed.inject(RequestSightService);
  });

  afterEach(() => lists.splice(0).forEach(t => t.release()));

  it("sees a hand at the edge even inside the inset used for request cards", async () => {
    const shown = list();
    const hand = shown.add(16);
    shown.list.prepend(hand);
    shown.viewport.scrollTop = 0;
    const leave = sight.watchHand(hand, "reply");
    await Wait.until(() => expect(sight.hasHand("reply")).toBe(true));
    expect(sight.hasHand("another")).toBe(false);
    shown.viewport.scrollTop = 10;
    await Wait.until(() => expect(sight.hasHand("reply")).toBe(false));
    shown.viewport.scrollTop = 0;
    await Wait.until(() => expect(sight.hasHand("reply")).toBe(true));
    leave();
    expect(sight.hasHand("reply")).toBe(false);
  });

  it("knows which requests are in view, until each one leaves", async () => {
    const shown = list();
    const above = shown.add(50);
    shown.list.prepend(above);
    const last = shown.add(50);
    shown.viewport.scrollTop = shown.viewport.scrollHeight;
    const leaveAbove = sight.watch(above, "above");
    const leave = sight.watch(last, "last");
    const atEnd = await lookAsync(shown);
    shown.viewport.scrollTop = 0;
    await Wait.until(() => expect([...sight.inView()]).toEqual(["above"]));
    leave();
    const before = sight.looks();
    leaveAbove();
    await Wait.until(() => expect(sight.looks()).toBeGreaterThan(before));

    expect([atEnd, [...sight.inView()]]).toEqual([["last"], []]);
  });

  it("watches the requests it knows in the next list too", async () => {
    const first = list();
    const second = list();
    sight.watch(second.add(50), "moved");
    second.viewport.scrollTop = second.viewport.scrollHeight;
    const elsewhere = await lookAsync(first);

    expect([elsewhere, await lookAsync(second)]).toEqual([[], ["moved"]]);
  });

  it("looks at nothing without a list, before the list has its rows, and in a request outside a list", () => {
    const outside = document.createElement("div");
    sight.look(null);
    sight.look(list(0, false).viewport);
    sight.watch(outside, "outside")();

    expect([sight.looks(), [...sight.inView()]]).toEqual([0, []]);
  });

  it("keeps what it knows while its list is hidden", async () => {
    const shown = list();
    sight.watch(shown.add(50), "last");
    shown.viewport.scrollTop = shown.viewport.scrollHeight;
    await lookAsync(shown);
    shown.host.style.display = "none";
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

    expect([...sight.inView()]).toEqual(["last"]);
  });
});

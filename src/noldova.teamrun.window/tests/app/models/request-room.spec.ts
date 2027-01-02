/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { RequestRoom } from "../../../src/app/models/request-room";
import { RequestList } from "../../fixtures/request-list.fixture";

describe("RequestRoom", () => {
  let list: RequestList;
  let room: RequestRoom;

  const start = (rows: number = 10, isDrawn: boolean = true): void => {
    list = new RequestList(rows, isDrawn);
    room = new RequestRoom(list.host, list.viewport, () => list.isAtEnd);
  };
  const changedAsync = (): Promise<void> => Promise.resolve();

  afterEach(() => {
    room.stop();
    list.release();
  });

  it("gives the room at once while the chat opens and while the reader isn't at its end", () => {
    start();
    room.want(60.2, true);
    const opening = list.room;
    room.want(0, true);
    const left = list.room;
    list.isAtEnd = false;
    room.want(60, false);

    expect([opening, left, list.room]).toEqual(["61px", "0px", "60px"]);
  });

  it("marks the chat while the list gives room, also once the row is gone and until the place it leaves is used", () => {
    start();
    const marks = [list.givesRoom];
    room.want(60, true);
    marks.push(list.givesRoom);
    room.want(0, false);
    marks.push(list.givesRoom);
    room.want(0, true);
    marks.push(list.givesRoom);
    room.want(60, true);
    room.stop();
    marks.push(list.givesRoom);

    expect(marks).toEqual([false, true, true, false, false]);
  });

  it("waits at the chat's end until the reader scrolls down by the wheel or a key", () => {
    start();
    room.want(60, false);
    list.wheel(-10);
    list.press("ArrowUp");
    const before = list.room;
    list.wheel(10);
    const wheeled = list.room;
    room.want(80, false);
    list.press("End");

    expect([before, wheeled, list.room]).toEqual(["", "60px", "80px"]);
  });

  it("says how much of the row still lies over the list, until the list gives it the room or the row leaves", () => {
    start();
    const overs = [list.over];
    room.want(60, false);
    overs.push(list.over);
    list.wheel(10);
    overs.push(list.over);
    room.want(80, false);
    overs.push(list.over);
    room.want(0, false);
    overs.push(list.over);
    room.stop();
    overs.push(list.over);

    expect(overs).toEqual(["", "60px", "0px", "20px", "0px", ""]);
  });

  it("gives no room for a key or a wheel turn that doesn't scroll the list", () => {
    start();
    room.want(60, false);
    const scroller = list.hold("div", "height: 20px; overflow-y: auto");
    const words = document.createElement("p");
    words.style.cssText = "height: 80px; margin: 0";
    scroller.append(words);
    const handled = list.hold("div");
    handled.addEventListener("keydown", t => t.preventDefault());
    list.press(" ", list.hold("button"));
    list.press(" ", list.hold("textarea"));
    list.press("End", list.hold("input"));
    list.press("PageDown", words);
    list.press("ArrowDown", handled);
    list.press(" ", list.viewport, { shiftKey: true });
    list.press("End", list.viewport, { ctrlKey: true });
    list.press("ArrowDown", list.viewport, { altKey: true });
    list.wheel(10, words);
    list.wheel(10, list.viewport, { ctrlKey: true });
    const kept = list.room;
    list.press("ArrowDown", list.hold("button"));

    expect([kept, list.room]).toEqual(["", "60px"]);
  });

  it("gives the room for a key the list itself handles, and for a wheel turn over a row", () => {
    start();
    list.viewport.addEventListener("keydown", t => t.preventDefault());
    room.want(60, false);
    list.press("PageDown");
    const pressed = list.room;
    room.want(80, false);
    list.wheel(10, list.hold("p"));

    expect([pressed, list.room]).toEqual(["60px", "80px"]);
  });

  it("gives the room with the next growth of a whole pixel, and with none of what stands above the first row in view", async () => {
    start();
    room.want(60, false);
    list.list.firstElementChild?.setAttribute("style", "height: 90px");
    await changedAsync();
    list.add(0.5);
    await changedAsync();
    const before = list.room;
    list.add(0.6);
    await changedAsync();

    expect([before, list.room]).toEqual(["", "60px"]);
  });

  it("takes the room of a row that left by the whole pixels of each growth, and keeps the rest of a pixel for the next", async () => {
    start();
    room.want(60, true);
    room.want(0, false);
    const rooms = [list.room];
    for (const height of [20.5, 20.5, 40]) {
      list.add(height);
      await changedAsync();
      rooms.push(list.room);
    }

    expect(rooms).toEqual(["60px", "40px", "19px", "0px"]);
  });

  it("takes the room of a row that left while the reader is away from the end, as far as nothing in view moves", async () => {
    start();
    room.want(60, true);
    list.isAtEnd = false;
    list.viewport.scrollTop = list.viewport.scrollHeight - list.viewport.clientHeight - 25;
    room.want(0, false);
    const near = list.room;
    list.viewport.scrollTop = 0;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

    expect([near, list.room]).toEqual(["35px", "0px"]);
  });

  it("starts anew when the row it measured from leaves the list, and in a list that draws no row yet", async () => {
    start();
    room.want(60, false);
    list.list.replaceChildren();
    list.add(300);
    await changedAsync();
    const replaced = list.room;
    list.add(20);
    await changedAsync();
    const grown = list.room;
    room.stop();
    list.release();
    start(0, false);
    room.want(60, false);
    list.viewport.append(document.createElement("p"));
    await changedAsync();

    expect([replaced, grown, list.room]).toEqual(["", "60px", ""]);
  });
});

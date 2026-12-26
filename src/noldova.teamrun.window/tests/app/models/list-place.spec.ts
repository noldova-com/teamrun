/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ListPlace } from "../../../src/app/models/list-place";

describe("ListPlace", () => {
  const room = "--room";
  let host: HTMLElement;
  let content: HTMLElement;
  let place: ListPlace;

  const partOf = (height: number): HTMLElement => {
    const part = document.createElement("p");
    part.style.cssText = `height: ${height}px; margin: 0`;
    return part;
  };
  const topOf = (part: HTMLElement): number => part.getBoundingClientRect().top - host.getBoundingClientRect().top;

  beforeEach(() => {
    host = document.createElement("div");
    host.style.cssText = "height: 100px; overflow-y: auto; overflow-anchor: none";
    content = document.createElement("div");
    content.style.cssText = `padding-bottom: var(${room}, 0)`;
    host.append(content);
    content.append(...Array.from({ length: 10 }, () => partOf(50)));
    document.body.append(host);
    place = new ListPlace(host, "p", room);
  });

  afterEach(() => host.remove());

  it("keeps a scroll to the new end when resize runs before the scroll event", () => {
    host.scrollTop = host.scrollHeight;
    place.see();
    content.append(partOf(260));
    place.hold();
    expect(host.scrollTop).toBe(400);

    host.scrollTop = host.scrollHeight;
    place.hold();

    expect(host.scrollTop).toBe(660);
    expect(host.scrollHeight).toBe(760);
  });

  it("adds only the height inserted above a row to a scroll that has yet to be reported", () => {
    host.scrollTop = 100;
    place.see();
    host.scrollTop = 90;
    content.prepend(partOf(30));

    place.hold();

    expect(host.scrollTop).toBe(120);
  });

  it("keeps the pointed row when a shorter list forces the scroll to a fractional end", () => {
    host.style.zoom = "2";
    host.style.transform = "scale(0.5)";
    const pointed = partOf(50);
    const last = partOf(50);
    content.replaceChildren(...Array.from({ length: 8 }, () => partOf(50)), pointed, last);
    host.scrollTop = 400;
    place.point(pointed);
    const before = topOf(pointed);

    last.style.height = "10.5px";
    expect(host.scrollTop).toBe(360.5);
    expect(host.scrollHeight - host.clientHeight).not.toBe(host.scrollTop);
    place.hold();

    const held = topOf(pointed);
    expect(Math.abs(held - before)).toBeLessThan(1);
    place.hold();
    expect(topOf(pointed)).toBe(held);
  });

  it("keeps a scroll above the new end when the list also gets shorter", () => {
    host.scrollTop = 400;
    place.see();
    host.scrollTop = 300;
    content.lastElementChild?.remove();

    place.hold();

    expect(host.scrollTop).toBe(300);
  });

  const holdShortList = (): HTMLElement => {
    host.style.height = "384px";
    const pointed = partOf(30);
    content.replaceChildren(...Array.from({ length: 8 }, (_, i) => i === 3 ? pointed : partOf(30)));
    place.point(pointed);
    content.prepend(...Array.from({ length: 6 }, () => partOf(30)));
    place.hold();
    expect([topOf(pointed), host.scrollTop]).toEqual([90, 180]);
    return pointed;
  };

  it("releases the remaining room when a scroll reaches the start", () => {
    holdShortList();
    host.scrollTop = 0;
    place.see();
    expect(host.style.getPropertyValue(room)).toBe("0px");
  });

  it("releases only the room a small scroll no longer needs, then lets the list end at its last row", () => {
    const pointed = holdShortList();
    place.see();
    expect(topOf(pointed)).toBe(90);
    host.scrollTop -= 10;
    place.see();
    expect([topOf(pointed), host.scrollTop]).toEqual([100, 170]);
    expect(host.scrollHeight).toBeLessThanOrEqual(555);
    host.scrollTop = 36;
    place.see();
    expect([host.scrollHeight, host.style.getPropertyValue(room)]).toEqual([420, "0px"]);
  });

  it("keeps the first visible row on an update after the pointer moves into the space below the rows", () => {
    const pointed = holdShortList();
    place.point(content);
    content.append(partOf(30));
    place.hold();
    expect([topOf(pointed), host.scrollTop]).toEqual([90, 180]);
    expect(host.scrollHeight).toBeLessThanOrEqual(565);
  });

  it("keeps the part under the pointer in place, with no room below a list long enough to scroll that far", () => {
    const pointed = content.children[2] as HTMLElement;
    host.scrollTop = 80;
    place.point(pointed);

    content.prepend(partOf(30));
    place.hold();

    expect([topOf(pointed), host.scrollTop, host.style.getPropertyValue(room)]).toEqual([20, 110, "0px"]);
  });

  it("adds room below a list too short to scroll that far, until the pointer leaves", () => {
    const pointed = content.children[9] as HTMLElement;
    host.scrollTop = 400;
    place.point(pointed);

    content.firstElementChild!.remove();
    content.firstElementChild!.remove();
    const last = content.children[7] as HTMLElement;
    last.style.height = "10px";
    place.hold();
    const held = [topOf(pointed), host.scrollTop];
    place.leave();

    expect([held, host.style.getPropertyValue(room), host.scrollTop]).toEqual([[50, 300], "0px", 260]);
  });

  it("keeps no part when the pointer is over none and the list is at its start or scrolled past its last part", () => {
    for (const top of [0, 400]) {
      content.replaceChildren(partOf(50));
      host.style.setProperty(room, "600px");
      host.scrollTop = top;
      place.point(null);

      content.prepend(partOf(30));
      place.hold();

      expect(host.scrollTop).toBe(top);
    }
  });

  it("restores the scroll after the dock returns and accepts the next scroll before its event", () => {
    host.scrollTop = 200;
    place.see();
    host.remove();
    place.hold();
    document.body.append(host);
    place.hold();
    expect(host.scrollTop).toBe(200);

    host.scrollTop = 0;
    place.hold();
    expect(host.scrollTop).toBe(0);
  });

  it("keeps the place it had while its list isn't drawn", () => {
    const first = content.children[2] as HTMLElement;
    host.scrollTop = 100;
    place.see();

    host.style.display = "none";
    place.see();
    content.prepend(partOf(30));
    place.hold();
    host.style.display = "";
    place.hold();

    expect(topOf(first)).toBe(0);
  });
});

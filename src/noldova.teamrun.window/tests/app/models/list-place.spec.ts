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

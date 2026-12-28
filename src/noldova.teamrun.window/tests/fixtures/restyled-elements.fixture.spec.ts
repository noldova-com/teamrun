/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { RestyledElements } from "./restyled-elements.fixture";

describe("RestyledElements", () => {
  let list: HTMLElement;
  let style: HTMLStyleElement;
  let restyled: RestyledElements;

  beforeEach(() => {
    list = document.body.appendChild(document.createElement("div"));
    list.className = "restyled-list";
    list.append(...["a", "b", "c"].map(t => Object.assign(document.createElement("p"), { id: t })));
    style = document.head.appendChild(document.createElement("style"));
    restyled = new RestyledElements(".restyled-list");
  });

  afterEach(() => {
    restyled.release();
    style.remove();
    list.remove();
  });

  const foundIds = (): string[] => restyled.found().map(t => t.id);

  it("finds nothing while nothing changes", () => {
    restyled.watch();

    expect(foundIds()).toEqual([]);
  });

  it("finds only the element whose style changes after it starts to watch", () => {
    list.children[0]?.setAttribute("style", "order: 1");
    restyled.watch();

    list.children[1]?.setAttribute("style", "order: 1");

    expect(foundIds()).toEqual(["b"]);
  });

  it.each([
    ["none for a rule that looks at no other element", ".restyled-list p { color: red }", []],
    ["every one for a rule that looks through the list with :has()", ".restyled-list:has(> i:last-child) p { color: red }", ["a", "b", "c"]]
  ])("finds of the elements already there, when one comes after them, %s", (_, rule, expected) => {
    style.textContent = rule;
    restyled.watch();

    list.append(document.createElement("i"));

    expect(foundIds()).toEqual(expected);
  });

  it("gives its elements only once", () => {
    restyled.watch();
    restyled.found();

    expect(() => restyled.found()).toThrow("read already");
  });

  it("doesn't start where there is nothing to watch", () => {
    list.replaceChildren();

    expect(() => restyled.watch()).toThrow("no elements to watch");
  });
});

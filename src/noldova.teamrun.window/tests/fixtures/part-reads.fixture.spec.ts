/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PartReadError } from "./part-read-error.fixture";
import { PartReads } from "./part-reads.fixture";

describe("PartReads", () => {
  it("gives back the element, button, input and image it reads, unchanged", () => {
    const section = document.createElement("section");
    const button = document.createElement("button");
    const input = document.createElement("input");
    const image = document.createElement("img");

    expect(PartReads.elementOf(section)).toBe(section);
    expect(PartReads.buttonOf(button)).toBe(button);
    expect(PartReads.inputOf(input)).toBe(input);
    expect(PartReads.imageOf(image)).toBe(image);
  });

  it("throws a PartReadError naming an element when it reads nothing or a node that isn't an element", () => {
    expect(() => PartReads.elementOf(null)).toThrow(new PartReadError("The part the spec reads isn't an element."));
    expect(() => PartReads.elementOf(document.createTextNode("text"))).toThrow(new PartReadError("The part the spec reads isn't an element."));
  });

  it("throws a PartReadError naming a button when it reads nothing or an element of another kind", () => {
    expect(() => PartReads.buttonOf(null)).toThrow(new PartReadError("The part the spec reads isn't a button."));
    expect(() => PartReads.buttonOf(document.createElement("div"))).toThrow(new PartReadError("The part the spec reads isn't a button."));
  });

  it("throws a PartReadError naming an input when it reads nothing or an element of another kind", () => {
    expect(() => PartReads.inputOf(null)).toThrow(new PartReadError("The part the spec reads isn't an input."));
    expect(() => PartReads.inputOf(document.createElement("button"))).toThrow(new PartReadError("The part the spec reads isn't an input."));
  });

  it("throws a PartReadError naming an image when it reads nothing or an element of another kind", () => {
    expect(() => PartReads.imageOf(null)).toThrow(new PartReadError("The part the spec reads isn't an image."));
    expect(() => PartReads.imageOf(document.createElement("canvas"))).toThrow(new PartReadError("The part the spec reads isn't an image."));
  });

  it("throws errors a spec can tell from others by their type and name", () => {
    let thrown: unknown = null;
    try {
      PartReads.inputOf(null);
    }
    catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(PartReadError);
    expect(thrown).toHaveProperty("name", "PartReadError");
  });

  it("gives the first part matching a selector, and throws a PartReadError naming the selector when none matches", () => {
    const root = document.createElement("div");
    root.innerHTML = "<span class=\"note\">first</span><span class=\"note\">second</span>";

    expect(PartReads.one(root, ".note")).toBe(root.firstElementChild);
    expect(() => PartReads.one(root, ".missing")).toThrow(new PartReadError("The part shows no .missing."));
  });
});

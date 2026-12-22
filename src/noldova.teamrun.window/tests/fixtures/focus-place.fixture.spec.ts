/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FocusPlace } from "./focus-place.fixture";
import { Required } from "./required.fixture";

describe("FocusPlace", () => {
  let button: HTMLButtonElement;

  beforeEach(() => {
    button = document.body.appendChild(document.createElement("button"));
    button.className = "title cut";
  });

  afterEach(() => button.remove());

  it("names the focused element and says the spec's document has the page's focus", () => {
    button.focus();

    expect(FocusPlace.read()).toBe("the spec's document had the page's focus, with button.title.cut as its active element; "
      + "the runner's document around it had the page's focus, with iframe as its active element");
  });

  it("says the spec's document lost the page's focus once the runner's document took it", () => {
    button.focus();
    button.blur();
    Required.of([...window.parent.document.querySelectorAll("iframe")].find(t => t.contentWindow === window)).blur();

    expect(FocusPlace.read()).toBe("the spec's document didn't have the page's focus, with body as its active element; "
      + "the runner's document around it had the page's focus, with body as its active element");
  });
});

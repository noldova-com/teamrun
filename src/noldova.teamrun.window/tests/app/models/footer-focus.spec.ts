/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { FooterFocus } from "../../../src/app/models/footer-focus";
import { Required } from "../../fixtures/required.fixture";

describe("FooterFocus", () => {
  const footer = `<div class="nol-message-footer"><button class="cancel"></button><button class="nol-message-copy"></button></div>`;
  let row: HTMLElement;

  beforeEach(() => {
    row = document.createElement("div");
    row.dataset["messageId"] = "m1";
    document.body.append(row);
  });

  afterEach(() => row.remove());

  const buttonOf = (selector: string): HTMLElement => Required.of(row.querySelector<HTMLElement>(selector));

  it("holds nothing while the focus is outside the row's own buttons, as in those of a message inside it", () => {
    row.innerHTML = `<div data-message-id="s1">${footer}</div>`;
    const before = FooterFocus.heldIn("m1", row);
    buttonOf(".cancel").focus();

    expect([before, FooterFocus.heldIn("m1", row)]).toEqual([null, null]);
  });

  it("leaves the focus where it is while the button stays, or once the person moved it", () => {
    row.innerHTML = `<input />${footer}`;
    buttonOf(".nol-message-copy").focus();
    const held = Required.of(FooterFocus.heldIn("m1", row));
    held.restoreIn(row);
    const kept = document.activeElement;
    buttonOf(".nol-message-copy").remove();
    buttonOf("input").focus();
    held.restoreIn(row);

    expect(kept?.className).toBe("nol-message-copy");
    expect(document.activeElement).toBe(buttonOf("input"));
  });

  it("goes to the row's other button, and nowhere when there is no button or reply to take it", () => {
    row.innerHTML = footer;
    buttonOf(".nol-message-copy").focus();
    const copy = Required.of(FooterFocus.heldIn("m1", row));
    buttonOf(".nol-message-copy").remove();
    copy.restoreIn(row);
    const moved = document.activeElement?.className;
    const stop = Required.of(FooterFocus.heldIn("m1", row));
    buttonOf(".cancel").remove();
    stop.restoreIn(row);

    expect(moved).toBe("cancel");
    expect(document.activeElement).toBe(document.body);
  });

  it("goes to the reply itself when no button of the row is left", () => {
    const reply = document.createElement("div");
    reply.setAttribute("role", "article");
    reply.tabIndex = -1;
    document.body.append(reply);
    reply.append(row);
    row.innerHTML = footer;
    buttonOf(".nol-message-copy").focus();
    const copy = Required.of(FooterFocus.heldIn("m1", row));
    buttonOf(".nol-message-copy").remove();
    buttonOf(".cancel").remove();
    copy.restoreIn(row);
    const focused = document.activeElement;
    reply.remove();

    expect(focused).toBe(reply);
  });
});

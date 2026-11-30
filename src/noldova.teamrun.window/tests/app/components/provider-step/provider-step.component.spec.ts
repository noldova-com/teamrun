/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, EventName, MethodName, ProviderIdParams, SignInLinkPayload } from "@noldova/teamrun.protocol";
import { LinkGesture } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { ProviderStepPart } from "../../../fixtures/provider-step-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderStepComponent", () => {
  const url = "https://auth.example.com/oauth/authorize?state=1";
  let part: ProviderStepPart;

  afterEach(() => part.release());

  it("offers Sign in, named for the provider, as the primary action for a signed-out provider", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut));
    const button = part.one(".nol-teamrun-step-sign-in");

    expect([part.labels, button.getAttribute("aria-label"), [...button.classList].some(t => /^nol-button-(outlined|secondary|text)$/u.test(t)), getComputedStyle(part.root).display])
      .toEqual([[Resources.signInLabel], Resources.formatKindAction(Resources.signInLabel, "Desk"), false, "contents"]);
  });

  it("offers Sign in again after a failed check", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.Error, "Not logged in."));

    expect(part.labels).toEqual([Resources.signInAgainLabel]);
  });

  it("offers nothing for a signed-in provider", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    expect(part.labels).toEqual([]);
  });

  it("keeps only Cancel while a browser sign-in waits, then offers its page beside a note once it has one, all on one row", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut));
    part.one(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect(part.labels).toEqual([Resources.cancelLabel]));

    part.context.emit(EventName.SignInLink, new SignInLinkPayload("a1", url).toJson());
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-step-note")).not.toBeNull());
    const boxes = [".nol-teamrun-step-note", ".nol-teamrun-step-copy-link", ".nol-teamrun-step-open-sign-in", ".nol-teamrun-step-cancel"]
      .map(t => part.one(t).getBoundingClientRect());

    expect([part.labels, boxes.every((t, i) => i === 0 || (boxes[i - 1]?.right ?? Infinity) <= t.left)])
      .toEqual([[Resources.copyLinkLabel, Resources.openSignInLabel, Resources.cancelLabel], true]);
    AppearanceFixture.expectPixels(boxes[1]?.top ?? 0, boxes[3]?.top ?? 1);
  });

  it("copies and opens the sign-in page, says when the copy fails, and cancels the sign-in", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut));
    part.one(".nol-teamrun-step-sign-in").click();
    part.context.emit(EventName.SignInLink, new SignInLinkPayload("a1", url).toJson());
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-step-copy-link")).not.toBeNull());

    part.one(".nol-teamrun-step-copy-link").click();
    await Wait.until(() => expect(part.clipboard.texts).toEqual([url]));
    part.clipboard.answer = () => Promise.resolve(false);
    part.one(".nol-teamrun-step-copy-link").click();
    await Wait.until(() => expect(part.reports).toEqual([Resources.signInLinkNotCopied]));
    part.one(".nol-teamrun-step-open-sign-in").click();
    await Wait.until(() => expect(part.context.links).toContain(url));
    const cancel = part.one(".nol-teamrun-step-cancel");
    cancel.click();
    await Wait.until(() => expect(part.context.count(MethodName.ProviderSignInCancel)).toBe(1));

    expect([ProviderIdParams.fromJson(part.context.parametersOf(MethodName.ProviderSignInCancel)).providerId, cancel.getAttribute("aria-label")])
      .toEqual(["a1", Resources.formatKindAction(Resources.cancelSignInLabel, "Desk")]);
  });

  it("opens the sign-in page again on a middle click and not on another button's", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut));
    part.one(".nol-teamrun-step-sign-in").click();
    part.context.emit(EventName.SignInLink, new SignInLinkPayload("a1", url).toJson());
    await Wait.until(() => expect([part.root.querySelector(".nol-teamrun-step-open-sign-in") !== null, part.context.linkGestures])
      .toEqual([true, [LinkGesture.Plain]]));
    const open = part.one(".nol-teamrun-step-open-sign-in");

    open.dispatchEvent(new MouseEvent("auxclick", { button: 2, bubbles: true }));
    open.dispatchEvent(new MouseEvent("auxclick", { button: 1, bubbles: true }));
    await Wait.until(() => expect(part.context.linkGestures).toContain(LinkGesture.Middle));

    expect([part.context.links, part.context.linkGestures]).toEqual([[url, url], [LinkGesture.Plain, LinkGesture.Middle]]);
  });

  it("offers no Copy link where the window has no clipboard, keeping the page's button beside the note", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut), ProviderStepPart.grok, false);
    part.one(".nol-teamrun-step-sign-in").click();
    part.context.emit(EventName.SignInLink, new SignInLinkPayload("a1", url).toJson());
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-step-note")).not.toBeNull());
    const note = part.one(".nol-teamrun-step-note").getBoundingClientRect();
    const open = part.one(".nol-teamrun-step-open-sign-in").getBoundingClientRect();

    expect([part.labels, note.right <= open.left, open.width > 0]).toEqual([[Resources.openSignInLabel, Resources.cancelLabel], true, true]);
  });

  it("offers Show terminal and Cancel while a terminal sign-in runs, asks to show the terminal from the one and stops the sign-in from the other", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "claude"), ProviderStepPart.inTerminal);
    part.one(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect(part.terminals.launches).toHaveLength(1));
    await Wait.until(() => expect(part.labels).toEqual([Resources.showTerminalLabel, Resources.cancelLabel]));
    const show = part.one(".nol-teamrun-step-show-terminal").getBoundingClientRect();
    const cancel = part.one(".nol-teamrun-step-cancel");
    const label = cancel.getAttribute("aria-label");
    const beside = show.right <= cancel.getBoundingClientRect().left;

    part.one(".nol-teamrun-step-show-terminal").click();
    const shown = part.terminalsShown;
    cancel.click();
    await Wait.until(() => expect(part.terminals.closes).toEqual([0]));
    await Wait.until(() => expect(part.labels).toEqual([Resources.signInLabel]));

    expect([shown, beside, label, part.context.count(MethodName.ProviderSignInCancel)])
      .toEqual([1, true, Resources.formatKindAction(Resources.cancelSignInLabel, "Desk"), 0]);
  });

  it("offers Sign in again once a terminal sign-in's terminal closed before it finished", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "claude"), ProviderStepPart.inTerminal);
    const first = part.labels;
    part.one(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect(part.terminals.launches).toHaveLength(1));

    part.terminals.end(0);
    await Wait.until(() => expect(part.context.count(MethodName.ProviderCheck)).toBe(1));
    await Wait.until(() => expect(part.labels).toEqual([Resources.signInAgainLabel]));

    expect([first, part.one(".nol-teamrun-step-sign-in").getAttribute("aria-label")])
      .toEqual([[Resources.signInLabel], Resources.formatKindAction(Resources.signInAgainLabel, "Desk")]);
  });
});

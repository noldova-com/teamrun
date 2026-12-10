/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  AuthStatus,
  EventName,
  MethodName,
  ProviderIdParams,
  ProviderKind,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderKindParams,
  ProviderProfile,
  SignInLinkPayload
} from "@noldova/teamrun.protocol";
import { LinkGesture } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderStepPart } from "../../../fixtures/provider-step-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderStepComponent", () => {
  const url = "https://auth.example.com/oauth/authorize?state=1";
  const signsOutInTerminal = new ProviderKind("claude", "Claude Code", true, false, null, new ProviderProfile("CLAUDE_CONFIG_DIR", "claude auth login", null, "claude"),
    false, "/logout");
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

  it("offers Sign in again for a signed-out provider whose last check left a message", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, "Not logged in."));

    expect(part.labels).toEqual([Resources.signInAgainLabel]);
  });

  it("offers Sign in again for a provider in error with no message", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.Error));

    expect(part.labels).toEqual([Resources.signInAgainLabel]);
  });

  it("offers nothing for a turned-off provider that is signed out", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "grok", false));

    expect(part.labels).toEqual([]);
  });

  it("offers nothing for a signed-out provider whose type can't sign in from here", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut), new ProviderKind("grok", "Grok", true, false));

    expect(part.labels).toEqual([]);
  });

  it("offers Install, named for the provider, as the primary action for a provider with no tool path whose type isn't installed", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "grok", true, null), ProviderStepPart.grok, true,
      [new ProviderKindInstallation("grok", ProviderKindInstallState.NotInstalled)]);
    const button = part.one(".nol-teamrun-step-install");

    expect([part.labels, button.getAttribute("aria-label"), button.getAttribute("aria-busy"),
      [...button.classList].some(t => /^nol-button-(outlined|secondary|text)$/u.test(t))])
      .toEqual([[Resources.installLabel], Resources.formatKindAction(Resources.installLabel, "Desk"), null, false]);
  });

  it("holds Install busy while its type installs", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "grok", true, null), ProviderStepPart.grok, true,
      [new ProviderKindInstallation("grok", ProviderKindInstallState.Installing, null, 420, 1000)]);

    expect([part.labels, part.one(".nol-teamrun-step-install").getAttribute("aria-busy")]).toEqual([[Resources.installLabel], "true"]);
  });

  it("offers Sign in, not Install, for a provider that runs a chosen tool while its type isn't installed", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut), ProviderStepPart.grok, true,
      [new ProviderKindInstallation("grok", ProviderKindInstallState.NotInstalled)]);

    expect(part.labels).toEqual([Resources.signInLabel]);
  });

  it("offers nothing for a turned-off provider whose type isn't installed", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "grok", false, null), ProviderStepPart.grok, true,
      [new ProviderKindInstallation("grok", ProviderKindInstallState.NotInstalled)]);

    expect(part.labels).toEqual([]);
  });

  it("offers nothing for a provider with no tool path whose type can't be installed here", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "grok", true, null), ProviderStepPart.grok, true,
      [new ProviderKindInstallation("grok", ProviderKindInstallState.Unavailable, "Installing Grok needs unzip.")]);

    expect(part.labels).toEqual([]);
  });

  it("installs the type from Install, checks the provider once it's installed and offers Sign in in its place", async () => {
    const install = new DeferredResponse();
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "grok", true, null), ProviderStepPart.grok, true,
      [new ProviderKindInstallation("grok", ProviderKindInstallState.NotInstalled)]);
    part.context.answer(MethodName.ProviderKindInstall, () => install.promise);

    part.one(".nol-teamrun-step-install").click();
    await Wait.until(() => expect(part.context.count(MethodName.ProviderKindInstall)).toBe(1));
    const checked = part.context.count(MethodName.ProviderCheck);
    install.resolve(new ProviderKindInstallation("grok", ProviderKindInstallState.Installed).toJson());
    await Wait.until(() => expect(part.labels).toEqual([Resources.signInLabel]));

    expect([ProviderKindParams.fromJson(part.context.parametersOf(MethodName.ProviderKindInstall)).kind, checked, part.context.count(MethodName.ProviderCheck),
      ProviderIdParams.fromJson(part.context.parametersOf(MethodName.ProviderCheck)).providerId, part.reports]).toEqual(["grok", 0, 1, "a1", []]);
  });

  it("keeps Install and reports why when the type's install fails, checking nothing", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "grok", true, null), ProviderStepPart.grok, true,
      [new ProviderKindInstallation("grok", ProviderKindInstallState.NotInstalled)]);
    part.context.fail(MethodName.ProviderKindInstall, "The download stopped: the connection closed.");

    part.one(".nol-teamrun-step-install").click();
    await Wait.until(() => expect(part.reports).toEqual(["The download stopped: the connection closed."]));

    expect([part.labels, part.context.count(MethodName.ProviderCheck)]).toEqual([[Resources.installLabel], 0]);
  });

  it("holds Sign in while another action runs and lets it go once that action ends", async () => {
    const forgot = new DeferredResponse();
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut));
    part.context.answer(MethodName.ProjectForget, () => forgot.promise);
    const free = PartReads.buttonOf(part.one(".nol-teamrun-step-sign-in")).disabled;

    const forgetting = part.store.forgetProject("p-gone");
    await Wait.until(() => expect(PartReads.buttonOf(part.one(".nol-teamrun-step-sign-in")).disabled).toBe(true));
    forgot.resolve(null);
    await forgetting;
    await Wait.until(() => expect(PartReads.buttonOf(part.one(".nol-teamrun-step-sign-in")).disabled).toBe(false));

    expect(free).toBe(false);
  });

  it("offers no Sign in while the provider signs out in a terminal, and offers it again once that terminal closes", async () => {
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.Expired, null, "claude"), signsOutInTerminal);
    const first = part.labels;

    const signingOut = part.store.signOutInTerminal("a1");
    await Wait.until(() => expect(part.terminals.launches).toHaveLength(1));
    await Wait.until(() => expect(part.labels).toEqual([]));
    part.terminals.end(0);
    await signingOut;
    await Wait.until(() => expect(part.labels).toEqual([Resources.signInLabel]));

    expect(first).toEqual([Resources.signInLabel]);
  });

  it("keeps only Cancel while a terminal sign-in's terminal starts, and adds Show terminal once it runs", async () => {
    const command = new DeferredResponse();
    part = await ProviderStepPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "claude"), ProviderStepPart.inTerminal);
    part.context.answer(MethodName.ProviderSignInCommand, () => command.promise);

    part.one(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect([part.context.count(MethodName.ProviderSignInCommand), part.labels]).toEqual([1, [Resources.cancelLabel]]));
    const launched = part.terminals.launches.length;
    command.resolve(null);
    await Wait.until(() => expect(part.labels).toEqual([Resources.showTerminalLabel, Resources.cancelLabel]));

    expect(launched).toBe(0);
  });
});

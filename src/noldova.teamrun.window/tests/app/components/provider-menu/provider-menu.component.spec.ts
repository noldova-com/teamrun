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
  ProviderEnabledParams,
  ProviderIdParams,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderSignIns
} from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderMenuPart } from "../../../fixtures/provider-menu-part.fixture";
import { ProviderStepPart } from "../../../fixtures/provider-step-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderMenuComponent", () => {
  let part: ProviderMenuPart;

  afterEach(async () => {
    await part.closeAsync();
    part.release();
  });

  it("opens a menu named for the provider from its button, below the button and ending with Remove below its separator", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));
    const menu = await part.openAsync();
    const trigger = part.trigger.getBoundingClientRect();
    const remove = PartReads.one(menu, ".nol-teamrun-remove");

    expect([part.trigger.getAttribute("aria-label"), menu.getAttribute("aria-label"), menu.getBoundingClientRect().top >= trigger.bottom,
      PartReads.texts(menu, "button[nol-menu-item] .nol-menu-item-label").at(-1),
      PartReads.one(menu, "nol-menu-separator").getBoundingClientRect().bottom <= remove.getBoundingClientRect().top,
      getComputedStyle(part.root).display])
      .toEqual([Resources.formatProviderMenu("Desk"), Resources.formatProviderMenu("Desk"), true, Resources.removeProviderLabel, true, "contents"]);
  });

  it("shows Remove in a color of its own, apart from Edit's, in light and dark", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));
    onTestFinished(() => AppearanceFixture.reset());
    const colors: string[][] = [];
    for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
      AppearanceFixture.apply(FixtureTheme.theme, mode);
      const menu = await part.openAsync();
      colors.push([getComputedStyle(PartReads.one(menu, ".nol-teamrun-remove")).color, getComputedStyle(PartReads.one(menu, ".nol-teamrun-edit")).color]);
      await part.closeAsync();
    }

    expect(colors.map(t => t[0] !== t[1])).toEqual([true, true]);
  });

  it("offers edit, check, the profile folder, disable and remove for an enabled provider", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    expect(await part.labelsAsync())
      .toEqual(expect.arrayContaining([Resources.editProviderMenuLabel, Resources.checkProviderLabel, Resources.showProfileFolderLabel,
      Resources.disableProviderLabel, Resources.removeProviderLabel]));
  });

  it("offers Enable and no check for a disabled provider", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn).withEnabled(false));
    const labels = await part.labelsAsync();

    expect([labels.includes(Resources.enableProviderLabel), labels.includes(Resources.disableProviderLabel), labels.includes(Resources.checkProviderLabel)])
      .toEqual([true, false, false]);
  });

  it("disables the provider from its menu", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    await part.chooseAsync(".nol-teamrun-disable");
    await Wait.until(() => expect(part.context.count(MethodName.ProviderSetEnabled)).toBe(1));

    expect(ProviderEnabledParams.fromJson(part.context.parametersOf(MethodName.ProviderSetEnabled))).toMatchObject({ providerId: "a1", enabled: false });
  });

  it("enables a disabled provider from its menu", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn).withEnabled(false));

    await part.chooseAsync(".nol-teamrun-enable");
    await Wait.until(() => expect(part.context.count(MethodName.ProviderSetEnabled)).toBe(1));

    expect(ProviderEnabledParams.fromJson(part.context.parametersOf(MethodName.ProviderSetEnabled))).toMatchObject({ providerId: "a1", enabled: true });
  });

  it("offers only the profile folder and Remove for a provider whose kind isn't known", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.Unknown, null, "gone"));

    expect(await part.labelsAsync()).toEqual([Resources.showProfileFolderLabel, Resources.removeProviderLabel]);
  });

  it("offers Sign in to a provider without a server of its own only while its kind is installed", async () => {
    part = await ProviderMenuPart.createAsync(ProviderMenuPart.withoutServer(AuthStatus.Unknown));
    const installed = (await part.labelsAsync()).includes(Resources.signInLabel);

    part.context.emit(EventName.ProviderKindInstallationChanged, new ProviderKindInstallation("grok", ProviderKindInstallState.NotInstalled).toJson());
    await Wait.until(() => expect(part.store.isInstalled("grok")).toBe(false));

    expect([installed, (await part.labelsAsync()).includes(Resources.signInLabel)]).toEqual([true, false]);
  });

  it("holds every action but the profile folder while the chat is busy", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.Unknown), [ProviderMenuPart.signsOut]);
    const answer = new DeferredResponse();
    part.context.answer(MethodName.ProviderSetEnabled, () => answer.promise);
    await part.chooseAsync(".nol-teamrun-disable");
    await Wait.until(() => expect(part.store.isBusy()).toBe(true));

    const unknown = await part.disabledLabelsAsync();
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));
    const signedIn = await part.disabledLabelsAsync();
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn).withEnabled(false));
    const disabled = await part.disabledLabelsAsync();
    answer.resolve(ProviderStepPart.provider(AuthStatus.Unknown).withEnabled(false).toJson());
    await Wait.until(() => expect(part.store.isBusy()).toBe(false));

    expect([unknown, signedIn, disabled, await part.disabledLabelsAsync()]).toEqual([
      [Resources.signInLabel, Resources.editProviderMenuLabel, Resources.checkProviderLabel, Resources.disableProviderLabel, Resources.removeProviderLabel],
      [Resources.signOutLabel, Resources.editProviderMenuLabel, Resources.checkProviderLabel, Resources.disableProviderLabel, Resources.removeProviderLabel],
      [Resources.editProviderMenuLabel, Resources.enableProviderLabel, Resources.removeProviderLabel],
      []]);
  });

  it("offers no sign-in, sign-out or check and holds edit and remove while the provider signs in elsewhere", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.Unknown), [ProviderMenuPart.signsOut]);
    part.context.emit(EventName.ProviderSignInsChanged, new ProviderSignIns(["a1"]).toJson());
    await Wait.until(() => expect(part.store.signingIn().has("a1")).toBe(true));

    const unknown = [await part.labelsAsync(), await part.disabledLabelsAsync()];
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));
    const signedIn = await part.labelsAsync();
    part.context.emit(EventName.ProviderSignInsChanged, new ProviderSignIns([]).toJson());
    await Wait.until(() => expect(part.store.signingIn().size).toBe(0));

    expect([unknown, signedIn, (await part.labelsAsync()).includes(Resources.signOutLabel)]).toEqual([
      [[Resources.editProviderMenuLabel, Resources.showProfileFolderLabel, Resources.disableProviderLabel, Resources.removeProviderLabel],
        [Resources.editProviderMenuLabel, Resources.removeProviderLabel]],
      [Resources.editProviderMenuLabel, Resources.showProfileFolderLabel, Resources.disableProviderLabel, Resources.removeProviderLabel],
      true]);
  });

  it("offers no sign-in or sign-out and holds edit while a terminal sign-in runs", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.Unknown, null, "copilot"), [ProviderMenuPart.signsOutInTerminal]);
    await part.chooseAsync(".nol-teamrun-sign-in");
    await Wait.until(() => expect(part.store.terminalSignIns().has("a1")).toBe(true));

    const unknown = [await part.labelsAsync(), await part.disabledLabelsAsync()];
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn, null, "copilot"));
    const signedIn = await part.labelsAsync();
    part.terminals.end(0);
    await Wait.until(() => expect(part.store.terminalSignIns().size).toBe(0));

    expect([part.terminals.launches.length, unknown, signedIn]).toEqual([1,
      [[Resources.editProviderMenuLabel, Resources.checkProviderLabel, Resources.showProfileFolderLabel, Resources.disableProviderLabel, Resources.removeProviderLabel],
        [Resources.editProviderMenuLabel]],
      [Resources.editProviderMenuLabel, Resources.checkProviderLabel, Resources.showProfileFolderLabel, Resources.disableProviderLabel, Resources.removeProviderLabel]]);
  });

  it("asks its owner to remove the provider", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    await part.chooseAsync(".nol-teamrun-remove");

    expect(part.removals).toEqual(["a1"]);
  });

  it("offers Sign in for a provider not checked yet, before its other actions, and signs it in from there", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.Unknown));
    const menu = await part.openAsync();
    const signIn = PartReads.one(menu, ".nol-teamrun-sign-in").getBoundingClientRect();
    const edit = PartReads.one(menu, ".nol-teamrun-edit").getBoundingClientRect();
    await part.closeAsync();

    await part.chooseAsync(".nol-teamrun-sign-in");
    await Wait.until(() => expect(part.context.count(MethodName.ProviderSignIn)).toBe(1));

    expect([signIn.height > 0, signIn.bottom <= edit.top + 0.5, ProviderIdParams.fromJson(part.context.parametersOf(MethodName.ProviderSignIn)).providerId])
      .toEqual([true, true, "a1"]);
  });

  it("offers Sign in on a signed-in provider only when its kind confirms sign-in at its prompt, and never on a signed-out or disabled one", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn), [ProviderStepPart.grok, ProviderMenuPart.confirmsAtPrompt]);
    const signedIn = (await part.labelsAsync()).includes(Resources.signInLabel);
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedOut));
    const signedOut = (await part.labelsAsync()).includes(Resources.signInLabel);
    await part.showAsync(ProviderStepPart.provider(AuthStatus.Unknown).withEnabled(false));
    const disabled = (await part.labelsAsync()).includes(Resources.signInLabel);
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn, null, "devin"));

    expect([signedIn, signedOut, disabled, (await part.labelsAsync()).includes(Resources.signInLabel)]).toEqual([false, false, false, true]);
  });

  it("checks the provider again from its menu", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    await part.chooseAsync(".nol-teamrun-check");
    await Wait.until(() => expect(part.context.count(MethodName.ProviderCheck)).toBe(1));

    expect(ProviderIdParams.fromJson(part.context.parametersOf(MethodName.ProviderCheck)).providerId).toBe("a1");
  });

  it("signs the provider out only once the person confirms, and not when they close the question", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn), [ProviderMenuPart.signsOut]);

    await part.chooseAsync(".nol-teamrun-sign-out");
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog p")?.textContent?.trim()).toBe(Resources.formatSignOut("Desk", "Grok")));
    await part.answerAsync(".nol-teamrun-cancel");
    const cancelled = part.context.count(MethodName.ProviderSignOut);
    await part.chooseAsync(".nol-teamrun-sign-out");
    await part.answerAsync(".nol-teamrun-confirm");
    await Wait.until(() => expect(part.context.count(MethodName.ProviderSignOut)).toBe(1));

    expect([cancelled, ProviderIdParams.fromJson(part.context.parametersOf(MethodName.ProviderSignOut)).providerId]).toEqual([0, "a1"]);
  });

  it("shows Sign out disabled, with the reason on hover, on a signed-in provider whose kind can't sign out here, and none on a signed-out or disabled one", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn, null, "pi"), [ProviderMenuPart.refusesSignOut]);
    const signOut = PartReads.one(await part.openAsync(), ".nol-teamrun-sign-out");
    const item = signOut.getBoundingClientRect();

    await userEvent.hover(signOut);
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim())
      .toBe("Pi can't sign out here: TeamRun doesn't support this for it yet."));
    const tooltip = PartReads.one(document, ".cdk-overlay-container nol-tooltip").getBoundingClientRect();
    const off = signOut.getAttribute("aria-disabled");
    signOut.click();
    await userEvent.unhover(signOut);
    await part.closeAsync();
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedOut, null, "pi"));
    const signedOut = (await part.labelsAsync()).includes(Resources.signOutLabel);
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn, null, "pi").withEnabled(false));

    expect([off, tooltip.width > 0, tooltip.top >= item.bottom - 0.5 || tooltip.bottom <= item.top + 0.5, part.context.count(MethodName.ProviderSignOut),
      signedOut, (await part.labelsAsync()).includes(Resources.signOutLabel)]).toEqual(["true", true, true, 0, false, false]);
  });

  it("offers Stop sign-out in place of Sign out, and holds edit, while a terminal sign-out runs on an enabled provider, and stops it from there", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn, null, "copilot"), [ProviderMenuPart.signsOutInTerminal]);
    await part.chooseAsync(".nol-teamrun-sign-out");
    await part.answerAsync(".nol-teamrun-confirm");
    await Wait.until(() => expect(part.terminals.launches).toHaveLength(1));
    const running = await part.labelsAsync();
    const held = await part.disabledLabelsAsync();
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn, null, "copilot").withEnabled(false));
    const disabled = await part.labelsAsync();
    await part.showAsync(ProviderStepPart.provider(AuthStatus.LoggedIn, null, "copilot"));

    await part.chooseAsync(".nol-teamrun-stop-sign-out");
    await Wait.until(() => expect(part.terminals.closes).toEqual([0]));
    await Wait.until(async () => expect(await part.labelsAsync()).toContain(Resources.signOutLabel));

    expect([running[0], running.includes(Resources.signOutLabel), held, disabled.includes(Resources.stopSignOutLabel), part.context.count(MethodName.ProviderCheck)])
      .toEqual([Resources.stopSignOutLabel, false, [Resources.editProviderMenuLabel], false, 0]);
  });

  it("opens the provider's editor from its menu, starting from its name", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    await part.chooseAsync(".nol-teamrun-edit");
    await Wait.until(() => expect(document.querySelector(".nol-dialog-title")?.textContent).toBe(Resources.editProviderLabel));
    const name = PartReads.one(document, ".nol-teamrun-provider-name");
    const box = name.getBoundingClientRect();
    const value = name instanceof HTMLInputElement ? name.value : null;
    await part.answerAsync(".nol-teamrun-cancel");

    expect([value, box.width > 0, box.height > 0]).toEqual(["Desk", true, true]);
  });

  it("shows the profile folder, and reports why when the window can't, from an error or a plain reason", async () => {
    part = await ProviderMenuPart.createAsync(ProviderStepPart.provider(AuthStatus.LoggedIn));

    await part.chooseAsync(".nol-teamrun-show-folder");
    await Wait.until(() => expect(part.context.shownInFolder).toEqual(["D:\\profiles\\grok"]));
    const shown = [...part.reports];
    part.context.showInFolderFailure = "No file can be read at the path.";
    await part.chooseAsync(".nol-teamrun-show-folder");
    await Wait.until(() => expect(part.reports).toHaveLength(1));
    vi.spyOn(part.context, "showInFolderAsync").mockRejectedValue("The window was closed.");
    await part.chooseAsync(".nol-teamrun-show-folder");
    await Wait.until(() => expect(part.reports).toHaveLength(2));

    expect([shown, part.reports]).toEqual([[], [Resources.formatProfileFolderNotShown("No file can be read at the path."),
      Resources.formatProfileFolderNotShown("The window was closed.")]]);
  });
});

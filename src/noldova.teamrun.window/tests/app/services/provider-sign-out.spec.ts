/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AuthStatus, MethodName, ProviderKind, ProviderKindListParams, ProviderProfile } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ProviderSignOut } from "../../../src/app/services/provider-sign-out";
import { Resources } from "../../../src/resources";
import { ConfirmDialogPart } from "../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { FakeTerminalLauncher } from "../../fixtures/fake-terminal-launcher.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ProviderSignOut", () => {
  const provider = SampleData.provider;
  const profile = new ProviderProfile("CODEX_HOME", null, "D:\\profiles\\codex", null, {}, {}, [provider.profileDir]);
  const toolProfile = new ProviderProfile("CODEX_HOME", null, "D:\\profiles\\codex", "codex");
  let context: FakeWindowPartContext;
  let terminals: FakeTerminalLauncher;
  let kind: ProviderKind;
  let checked: AuthStatus;
  let reports: string[];

  beforeEach(() => {
    reports = [];
    checked = AuthStatus.LoggedIn;
    terminals = new FakeTerminalLauncher();
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [kind.toJson()])
      .answer(MethodName.ProviderSignOut, () => provider.withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null).toJson())
      .answer(MethodName.ProviderCheck, () => provider.withCheck(checked, null, "1.0", SampleData.timestamp, null).toJson());
    TestBed.configureTestingModule({});
  });

  afterEach(async () => {
    await ConfirmDialogPart.closedAsync();
    ChatStoreService.release(context);
  });

  it("asks with the shared text for a kind with one sign-in and a profile, opening on Cancel, and signs out through the store once confirmed", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile, false, null, false, "One sign-in.");
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.text.includes(Resources.formatSignOutShared(provider.label, "Codex")), dialog.confirmLabel, dialog.isOpenedOnCancel];
    await ConfirmDialogPart.answerAsync(true);
    const confirmed = await confirming;

    const signedOut = await ProviderSignOut.signOutAsync(store, provider, t => reports.push(t));

    expect([asked, confirmed, signedOut, context.count(MethodName.ProviderSignOut), terminals.launches.length, reports])
      .toEqual([[Resources.signOutLabel, true, Resources.signOutLabel, true], true, true, 1, 0, []]);
  });

  it("asks with the plain text for a kind whose folder is no person's, and keeps the sign-in when declined", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile);
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const plain = [dialog.text.includes(Resources.formatSignOut(provider.label, "Codex")), dialog.isOpenedOnCancel];
    await ConfirmDialogPart.answerAsync(false);

    expect([plain, await confirming, context.count(MethodName.ProviderSignOut)]).toEqual([[true, true], false, 0]);
  });

  it("asks with the plain text when the kind's person folders are other folders than the provider's", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, new ProviderProfile("CODEX_HOME", null, "D:\\profiles\\codex", null, {}, {}, ["D:\\profiles\\other"]));
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const texts = [dialog.text.includes(Resources.formatSignOut(provider.label, "Codex")), dialog.text.includes(Resources.formatSignOutPersonal(provider.label, "Codex"))];
    await ConfirmDialogPart.answerAsync(false);

    expect([texts, await confirming]).toEqual([[true, false], false]);
  });

  it("asks with the personal text for a kind with one sign-in and no profile, without rereading the kinds", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, null, false, null, false, "One sign-in.");
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const listed = context.count(MethodName.ProviderKindList);
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.text.includes(Resources.formatSignOutPersonal(provider.label, "Codex")), dialog.confirmLabel, dialog.isOpenedOnCancel];
    await ConfirmDialogPart.answerAsync(false);

    expect([asked, await confirming, context.count(MethodName.ProviderKindList) - listed]).toEqual([[true, Resources.signOutLabel, true], false, 0]);
  });

  it("rereads the kind's person folders before asking with the personal text, and asks nothing when they can't be read", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, profile);
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const listed = context.count(MethodName.ProviderKindList);
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [context.count(MethodName.ProviderKindList) - listed, dialog.text.includes(Resources.formatSignOutPersonal(provider.label, "Codex")),
      dialog.isOpenedOnCancel,
      ProviderKindListParams.fromJson(context.requests.filter(t => t.method === "teamrun.providerKindList").at(-1)?.parameters).refresh];
    await ConfirmDialogPart.answerAsync(false);
    await confirming;
    context.fail(MethodName.ProviderKindList, "Not readable");

    const unread = await ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));

    expect([asked, unread, ConfirmDialogPart.isOpen, reports]).toEqual([[1, true, true, true], false, false, [Resources.signOutKindsNotRead]]);
  });

  it("asks to run the kind's own sign-out command in a terminal, and takes the terminal's result when the command ends though the check still finds a sign-in",
    async () => {
      kind = new ProviderKind("codex", "Codex", true, false, null, toolProfile, false, "codex logout", true);
      const store = ChatStoreService.of(context, terminals);
      await Wait.until(() => expect([store.kinds().length, store.providers().length]).toEqual([1, 1]));
      const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
      const dialog = await ConfirmDialogPart.openedAsync();
      const asked = [dialog.text.includes(Resources.formatSignOutByCommand(provider.label, "Codex", "codex logout", provider.profileDir)), dialog.confirmLabel,
        dialog.isOpenedOnCancel];
      await ConfirmDialogPart.answerAsync(true);
      const confirmed = await confirming;

      const signingOut = ProviderSignOut.signOutAsync(store, provider, t => reports.push(t));
      await Wait.until(() => expect(terminals.launches).toHaveLength(1));
      terminals.endCommand(0, 0);
      const signedOut = await signingOut;

      expect([asked, confirmed, signedOut, terminals.launches[0]?.request.command, context.count(MethodName.ProviderCheck), store.providers()[0]?.authStatus,
        context.count(MethodName.ProviderSignOut), reports]).toEqual([[true, Resources.openTerminalLabel, true], true, true, "codex logout", 1, AuthStatus.LoggedIn, 0, []]);
    });

  it("asks to open the kind's own session to type its sign-out command, and reads the sign-out from the check once the terminal closes", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, toolProfile, false, "/logout");
    const store = ChatStoreService.of(context, terminals);
    await Wait.until(() => expect([store.kinds().length, store.providers().length]).toEqual([1, 1]));
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.text.includes(Resources.formatSignOutInTool(provider.label, "Codex", "/logout", provider.profileDir)), dialog.confirmLabel,
      dialog.isOpenedOnCancel];
    await ConfirmDialogPart.answerAsync(true);
    await confirming;

    const stillIn = ProviderSignOut.signOutAsync(store, provider, t => reports.push(t));
    await Wait.until(() => expect(terminals.launches).toHaveLength(1));
    terminals.end(0);
    const keptSignIn = await stillIn;
    checked = AuthStatus.LoggedOut;
    const out = ProviderSignOut.signOutAsync(store, provider, t => reports.push(t));
    await Wait.until(() => expect(terminals.launches).toHaveLength(2));
    terminals.end(1);
    const signedOut = await out;

    expect([asked, keptSignIn, signedOut, terminals.launches.map(t => t.request.command), context.count(MethodName.ProviderSignOut), reports])
      .toEqual([[true, Resources.openTerminalLabel, true], false, true, ["codex", "codex"], 0, []]);
  });
});

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AuthStatus, MethodName, ProviderKind, ProviderProfile } from "@noldova/teamrun.protocol";
import { DialogService } from "@noldova/ui.components.angular";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ProviderSignOut } from "../../../src/app/services/provider-sign-out";
import { Resources } from "../../../src/resources";
import { ConfirmDialogPart } from "../../fixtures/confirm-dialog-part.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ProviderSignOut", () => {
  const provider = SampleData.provider;
  const profile = new ProviderProfile("CODEX_HOME", null, "D:\\profiles\\codex", null, {}, {}, [provider.profileDir]);
  let context: FakeWindowPartContext;
  let kind: ProviderKind;
  let reports: string[];

  beforeEach(() => {
    reports = [];
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [kind.toJson()])
      .answer(MethodName.ProviderSignOut, () => provider.withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null).toJson());
    TestBed.configureTestingModule({});
  });

  afterEach(async () => {
    await ConfirmDialogPart.closedAsync();
    ChatStoreService.release(context);
  });

  it("asks with the shared text for a kind with one sign-in and a profile, and signs out through the store once confirmed", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile, false, null, false, "One sign-in.");
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [dialog.title, dialog.text.includes(Resources.formatSignOutShared(provider.label, "Codex")), dialog.confirmLabel];
    await ConfirmDialogPart.answerAsync(true);
    const confirmed = await confirming;

    const signedOut = await ProviderSignOut.signOutAsync(store, provider, t => reports.push(t));

    expect([asked, confirmed, signedOut, context.count(MethodName.ProviderSignOut), reports])
      .toEqual([[Resources.signOutLabel, true, Resources.signOutLabel], true, true, 1, []]);
  });

  it("asks with the plain text for a kind whose folder is no person's, and keeps the sign-in when declined", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, SampleData.codex.profile);
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const plain = dialog.text.includes(Resources.formatSignOut(provider.label, "Codex"));
    await ConfirmDialogPart.answerAsync(false);

    expect([plain, await confirming, context.count(MethodName.ProviderSignOut)]).toEqual([true, false, 0]);
  });

  it("rereads the kind's person folders before asking with the personal text, and asks nothing when they can't be read", async () => {
    kind = new ProviderKind("codex", "Codex", true, false, null, profile);
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(1));
    const listed = context.count(MethodName.ProviderKindList);
    const confirming = ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));
    const dialog = await ConfirmDialogPart.openedAsync();
    const asked = [context.count(MethodName.ProviderKindList) - listed, dialog.text.includes(Resources.formatSignOutPersonal(provider.label, "Codex"))];
    await ConfirmDialogPart.answerAsync(false);
    await confirming;
    context.fail(MethodName.ProviderKindList, "Not readable");

    const unread = await ProviderSignOut.confirmAsync(TestBed.inject(DialogService), store, provider, t => reports.push(t));

    expect([asked, unread, ConfirmDialogPart.isOpen, reports]).toEqual([[1, true], false, false, [Resources.signOutKindsNotRead]]);
  });
});

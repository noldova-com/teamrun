/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { AuthStatus, DiscoveredProfile, MethodName, Provider, ProviderIdentity, ProviderKind, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ProviderRows } from "../../../src/app/services/provider-rows";
import { UsageFormatterService } from "../../../src/app/services/usage-formatter.service";
import { Resources } from "../../../src/resources";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ProviderRows", () => {
  const ann = new ProviderIdentity("Ann@example.com", "pro_plus", "Acme");
  let context: FakeWindowPartContext;
  let rows: ProviderRows;

  beforeEach(async () => {
    context = SampleData.createContext().answer(MethodName.ProviderKindList, () => [new ProviderKind("pi", "Pi", true, false).toJson(), SampleData.codex.toJson()]);
    TestBed.configureTestingModule({});
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.kinds().length).toBe(2));
    rows = new ProviderRows(store, TestBed.inject(UsageFormatterService));
  });

  afterEach(() => ChatStoreService.release(context));

  it("orders kinds by the fixed order, then as the store lists them, then by name, each once, and names a kind it doesn't know by its id", () => {
    expect([rows.kindsInOrder(["zed", "pi", "claude", "codex", "claude", "abc"]), rows.kindNameOf("pi"), rows.kindNameOf("zed")])
      .toEqual([["codex", "claude", "pi", "abc", "zed"], "Pi", "zed"]);
  });

  it("notes a turned-off or unchecked provider, shows a signed-in provider's check error as an error, and marks a later provider on the same account", () => {
    const group = rows.groupOf("codex", [
      new Provider("a1", "codex", "Work", "D:\\profiles\\a1", AuthStatus.LoggedIn, ann, "1.0", SampleData.timestamp, null, SampleData.timestamp),
      new Provider("a2", "codex", "Home", "D:\\profiles\\a2", AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com"), "1.0", SampleData.timestamp, null,
        SampleData.timestamp),
      new Provider("a3", "codex", "Off", "D:\\profiles\\a3", AuthStatus.LoggedIn, ann, "1.0", SampleData.timestamp, null, SampleData.timestamp).withEnabled(false),
      new Provider("a4", "codex", "Broken", "D:\\profiles\\a4", AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, "Check failed", SampleData.timestamp),
      new Provider("a5", "codex", "Unchecked", "D:\\profiles\\a5", AuthStatus.Unknown, null, "1.0", SampleData.timestamp, null, SampleData.timestamp)]);

    expect([group.kind, group.name, group.rows.map(t => [t.status, t.account, t.isNote, t.isFailed, t.isError, t.sameAccountAs])]).toEqual(["codex", "Codex", [
      [Resources.providerStatusLabels[AuthStatus.LoggedIn], ProviderIdentity.describeAccount(AuthStatus.LoggedIn, ann), false, false, false, null],
      [Resources.providerStatusLabels[AuthStatus.LoggedIn], "ann@example.com", false, false, false, "Work"],
      [Resources.disabledProviderLabel, Resources.disabledProviderLabel, true, false, false, null],
      [Resources.providerStatusLabels[AuthStatus.Error], "Check failed", true, true, true, null],
      [Resources.providerStatusLabels[AuthStatus.Unknown], Resources.providerStatusLabels[AuthStatus.Unknown], true, false, false, null]]]);
    expect([group.rows[0]?.plan, group.rows[0]?.accountDetail.includes("Acme"), group.rows[4]?.plan]).toEqual(["Pro Plus", true, Resources.noPlanTag]);
  });

  it("describes an unchecked found profile as checked once added, and a signed-in one by its account, organization and plan", () => {
    const unchecked = rows.foundRowOf(new DiscoveredProfile("pi", "D:\\profiles\\pi", "Pi", true, AuthStatus.Unknown));
    const signedIn = rows.foundRowOf(new DiscoveredProfile("pi", "D:\\profiles\\pi", "Pi", true, AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com", "MAX", "Acme")));

    expect([[unchecked.account, unchecked.state, unchecked.isNote, unchecked.plan], [signedIn.account, signedIn.isNote, signedIn.plan,
      signedIn.accountDetail.includes("Acme")]]).toEqual([[ProtocolResources.accountNotReported, Resources.checksWhenAdded, true, null],
      [ProviderIdentity.describeAccount(AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com")), false, "MAX", true]]);
  });
});

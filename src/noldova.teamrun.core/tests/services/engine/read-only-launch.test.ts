/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type LaunchServers, ReadOnlyLaunch, SharedMcpSelection } from "@noldova/teamrun.core";
import { AuthStatus, Provider, ProviderMode, RequestedSettings, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";

import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";

@TestClass
export class ReadOnlyLaunchTests {
  private static readonly provider: Provider = new Provider("p1", "fake", "Work", "/profiles/work", AuthStatus.Unknown, null, null, null, null, "t", true,
    true);

  @TestMethod
  public isReadOnlyWhenItPlansFirstOrItsModeOrElseTheDefaultModeOnlyReads(): void {
    const adapter = new FakeProviderAdapter();
    adapter.modeIds = ["plan", "ask"];
    adapter.readOnlyModes = ["plan"];

    const read = [new RequestedSettings("fake", null, null, null, "ask", true), new RequestedSettings("fake", null, null, null, "plan"),
      new RequestedSettings("fake", null, null, null, null), new RequestedSettings("fake", null, null, null, "ask"),
      new RequestedSettings("fake", null, null, null, "gone")].map(t => ReadOnlyLaunch.isReadOnly(t, adapter));

    Assert.areEqual("true,true,true,false,false", read.join(","));
  }

  @TestMethod
  public readsOnlyWhilePlanningWhateverThePlanModeSaysOrInAModeMarkedSo(): void {
    const plan = new ProviderMode("plan", "Plan", "Plans first.", false, false, false, true);
    const read = new ProviderMode("read", "Read only", null, false, true);

    const answers = [ReadOnlyLaunch.readsOnly(plan, true), ReadOnlyLaunch.readsOnly(plan, false), ReadOnlyLaunch.readsOnly(read, false),
      ReadOnlyLaunch.readsOnly(null, true), ReadOnlyLaunch.readsOnly(null, false)];

    Assert.areEqual("true,false,true,true,false", answers.join(","));
  }

  @TestMethod
  public givesAPlanningTurnsToolsAReadOnlyCopyOfAPlanModeNotMarkedSoAndKeepsAnyOtherMode(): void {
    const plan = new ProviderMode("plan", "Plan", "Plans first.", false, false, false, true);
    const read = new ProviderMode("read", "Read only", null, false, true);

    const copy = ReadOnlyLaunch.toolModeOf(plan, true);

    Assert.areEqual(JSON.stringify(["plan", "Plan", "Plans first.", true, false, false]),
      JSON.stringify([copy?.id, copy?.name, copy?.description, copy?.readOnly, copy?.unrestricted, plan.readOnly]));
    Assert.areEqual(plan, ReadOnlyLaunch.toolModeOf(plan, false));
    Assert.areEqual(read, ReadOnlyLaunch.toolModeOf(read, true));
    Assert.isNull(ReadOnlyLaunch.toolModeOf(null, true));
  }

  @TestMethod
  public async launchesAReadOnlyRunOnACopyWithItsOwnServersOffAndOnAProviderWhoseAreOffOrNoneAsItIs(): Promise<void> {
    const off = ReadOnlyLaunchTests.provider.withOwnMcpServers(false);

    const launched: (Provider | null)[] = [];
    for (const provider of [ReadOnlyLaunchTests.provider, off, null])
      launched.push((await ReadOnlyLaunch.serversAsync(true, provider, () => Promise.reject(new Error("selected")))).provider);

    const [copy, kept, none] = launched;
    Assert.areEqual(JSON.stringify([false, "p1", true]), JSON.stringify([copy?.ownMcpServers, copy?.id, ReadOnlyLaunchTests.provider.ownMcpServers]));
    Assert.areEqual(off, kept);
    Assert.isNull(none);
  }

  @TestMethod
  public async launchesAReadOnlyRunOnItsProviderWithItsOwnServersOffAndNoSharedOnesWithoutSelectingAndAnotherOnWhatTheSelectionGives(): Promise<void> {
    const selection = new SharedMcpSelection([new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null)], ["left out"]);
    const selected: (Provider | null)[] = [];

    const launches: LaunchServers[] = [];
    for (const readOnly of [true, false])
      launches.push(await ReadOnlyLaunch.serversAsync(readOnly, ReadOnlyLaunchTests.provider, provider => {
        selected.push(provider);
        return Promise.resolve(selection);
      }));

    const [read, work] = launches;
    Assert.isDefined(read);
    Assert.isDefined(work);
    Assert.areEqual(JSON.stringify(["p1", false, "", ""]),
      JSON.stringify([read.provider?.id, read.provider?.ownMcpServers, read.shared.servers.map(t => t.name).join(), read.shared.notes.join()]));
    Assert.areEqual(ReadOnlyLaunchTests.provider, work.provider);
    Assert.areEqual(selection, work.shared);
    Assert.areEqual(JSON.stringify(["p1"]), JSON.stringify(selected.map(t => t?.id)));
  }
}

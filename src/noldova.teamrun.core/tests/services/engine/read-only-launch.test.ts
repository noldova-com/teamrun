/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type LaunchServers, ReadOnlyLaunch, Resources, SharedMcpSelection } from "@noldova/teamrun.core";
import { AuthStatus, OwnMcpServer, OwnMcpServerState, Provider, ProviderKind, RequestedSettings, SharedMcpServerDefinition,
  SharedMcpTransport } from "@noldova/teamrun.protocol";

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
  public turnsTheProvidersOwnServersOffInACopyAndKeepsAProviderWhoseAreOffOrNone(): void {
    const off = ReadOnlyLaunchTests.provider.withOwnMcpServers(false);

    const copy = ReadOnlyLaunch.providerOf(ReadOnlyLaunchTests.provider);

    Assert.areEqual(JSON.stringify([false, "p1", true]), JSON.stringify([copy?.ownMcpServers, copy?.id, ReadOnlyLaunchTests.provider.ownMcpServers]));
    Assert.areEqual(off, ReadOnlyLaunch.providerOf(off));
    Assert.isNull(ReadOnlyLaunch.providerOf(null));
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

  @TestMethod
  public async refusesOnlyAKindThatCantTurnItsOwnServersOffWhileItsListHasSomeReadsNullOrFails(): Promise<void> {
    const stuck = new FakeProviderAdapter("stuck", false, false, null, "it always runs them");
    const switches = new FakeProviderAdapter("switches");
    const untabled = new FakeProviderAdapter("untabled");
    untabled.descriptor = new ProviderKind("untabled", "Untabled", true, false, null);
    const unlisted = new FakeProviderAdapter("unlisted", false, false, null, "it has no servers of its own");
    const answers: (readonly OwnMcpServer[] | null)[] = [[new OwnMcpServer("files", OwnMcpServerState.Enabled)], null, []];
    const listed: (Provider | null)[] = [];
    for (const adapter of [switches, untabled])
      adapter.listOwnMcpServers = () => Promise.resolve(answers[0] ?? null);
    stuck.listOwnMcpServers = provider => {
      listed.push(provider);
      const answer = answers.shift();
      return Object.isUndefined(answer) ? Promise.reject(new Error("unreadable")) : Promise.resolve(answer);
    };
    const refusal = Resources.formatReadOnlyOwnServersRefused("Fake provider", "Fake provider always runs them");

    const others = await Promise.all([switches, untabled, unlisted].map(t => ReadOnlyLaunch.refusalAsync(t, ReadOnlyLaunchTests.provider)));
    const refusals: (string | null)[] = [];
    for (let step = 0; step < 4; step++)
      refusals.push(await ReadOnlyLaunch.refusalAsync(stuck, step === 0 ? null : ReadOnlyLaunchTests.provider));

    Assert.areEqual(JSON.stringify([null, null, null]), JSON.stringify(others));
    Assert.areEqual(JSON.stringify([refusal, refusal, null, refusal]), JSON.stringify(refusals));
    Assert.areEqual(JSON.stringify([null, "p1", "p1", "p1"]), JSON.stringify(listed.map(t => t?.id ?? null)));
  }

  @TestMethod
  public namesTheReasonInARefusalOnlyWhenThereIsOne(): void {
    Assert.areEqual("Grok can't work read-only here, because its own MCP servers can't be turned off for a run: Grok runs them. They can change things "
      + "outside TeamRun, so TeamRun didn't start it. Turn them off in Grok's own settings, or use a work mode.",
    Resources.formatReadOnlyOwnServersRefused("Grok", "Grok runs them"));
    Assert.areEqual("Grok can't work read-only here, because its own MCP servers can't be turned off for a run. They can change things "
      + "outside TeamRun, so TeamRun didn't start it. Turn them off in Grok's own settings, or use a work mode.",
    Resources.formatReadOnlyOwnServersRefused("Grok", null));
  }
}

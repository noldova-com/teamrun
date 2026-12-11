/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { type LaunchServers, ReadOnlyLaunch, Resources, SharedMcpSelection, TimeoutException } from "@noldova/teamrun.core";
import { AbilityCell, AuthStatus, OwnMcpServer, OwnMcpServerState, Provider, ProviderKind, ProviderMode, RequestedSettings, SharedMcpServerDefinition,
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

  @TestMethod
  public async refusesAKindThatCantTurnItsOwnServersOffWhileItsListWithProjectFilesHasSomeReadsNullOrFails(): Promise<void> {
    const cell = AbilityCell.notBuilt("TeamRun doesn't support this for it yet");
    const unbuilt = FakeProviderAdapter.withOwnServersSwitch("unbuilt", cell);
    unbuilt.listsProjectMcpServers = true;
    const answers: (readonly OwnMcpServer[] | null)[] = [[new OwnMcpServer("files", OwnMcpServerState.Enabled)], null, []];
    const listed: string[] = [];
    unbuilt.listOwnMcpServers = (provider, folders) => {
      listed.push(`${provider?.id ?? "none"}:${(folders ?? []).join("+")}`);
      const answer = answers.shift();
      return Object.isUndefined(answer) ? Promise.reject(new TimeoutException("unreadable")) : Promise.resolve(answer);
    };
    const running = Resources.formatReadOnlyOwnServersRunning("Fake provider", cell.reasonFor("Fake provider"));

    const refusals: (string | null)[] = [];
    for (let step = 0; step < 4; step++)
      refusals.push(await ReadOnlyLaunch.refusalAsync(unbuilt, step === 0 ? null : ReadOnlyLaunchTests.provider, ["/work", "/extra"]));

    Assert.areEqual(JSON.stringify([running, running, null, running]), JSON.stringify(refusals));
    Assert.areEqual("none:/work+/extra,p1:/work+/extra,p1:/work+/extra,p1:/work+/extra", listed.join());
  }

  @TestMethod
  public async refusesAKindWhoseListLeavesOutProjectFilesOrThatOffersNoneWhateverItHolds(): Promise<void> {
    const stuck = new FakeProviderAdapter("stuck", false, false, null, "it always runs them");
    stuck.listOwnMcpServers = () => Promise.resolve([]);
    const unlisted = new FakeProviderAdapter("unlisted", false, false, null, "it always runs them");
    unlisted.listsProjectMcpServers = true;
    const untabled = new FakeProviderAdapter("untabled");
    untabled.descriptor = new ProviderKind("untabled", "Untabled", true, false, null, null, false, null, false, null, false, null, null, false, false,
      { resume: false, fork: false, ownMcpServersUnavailable: "Untabled can't switch them." });
    untabled.listsProjectMcpServers = true;
    untabled.listOwnMcpServers = () => Promise.resolve(null);
    const always = Resources.formatReadOnlyOwnServersRefused("Fake provider", "Fake provider always runs them");

    const refusals = await Promise.all([stuck, unlisted, untabled].map(t => ReadOnlyLaunch.refusalAsync(t, ReadOnlyLaunchTests.provider, ["/work"])));

    Assert.areEqual(JSON.stringify([always, always, Resources.formatReadOnlyOwnServersRunning("Untabled", "Untabled can't switch them.")]),
      JSON.stringify(refusals));
  }

  @TestMethod
  public async startsAKindThatTurnsItsOwnServersOffStartsNoneRefusesTheirToolsReadOnlyOrIsUntabledWithNoReasonWhateverItLists(): Promise<void> {
    const switches = new FakeProviderAdapter("switches");
    const none = new FakeProviderAdapter("none", false, false, null, "it has no servers of its own");
    none.startsNoOwnServers = true;
    const guarded = new FakeProviderAdapter("guarded", false, false, null, "they run as you set them up");
    guarded.readOnlyRefusesOwnServerTools = true;
    const untabled = new FakeProviderAdapter("untabled");
    untabled.descriptor = new ProviderKind("untabled", "Untabled", true, false, null);
    for (const adapter of [switches, none, guarded, untabled])
      adapter.listOwnMcpServers = () => Promise.resolve([new OwnMcpServer("files", OwnMcpServerState.Enabled)]);

    const refusals = await Promise.all([switches, none, guarded, untabled].map(t => ReadOnlyLaunch.refusalAsync(t, ReadOnlyLaunchTests.provider, ["/work"])));

    Assert.areEqual(JSON.stringify([null, null, null, null]), JSON.stringify(refusals));
  }

  @TestMethod
  public async letsAFailureOfItsOwnServersReaderThatIsntAnExceptionSurface(): Promise<void> {
    const unbuilt = FakeProviderAdapter.withOwnServersSwitch("unbuilt", AbilityCell.notBuilt("TeamRun doesn't support this for it yet"));
    unbuilt.listsProjectMcpServers = true;
    const broken = new TypeError("list is not a function");
    unbuilt.listOwnMcpServers = () => Promise.reject(broken);

    const thrown = await Assert.throwsAsync(() => ReadOnlyLaunch.refusalAsync(unbuilt, ReadOnlyLaunchTests.provider, ["/work"]), TypeError);

    Assert.isTrue(thrown === broken);
  }

  @TestMethod
  public namesTheReasonInARefusalOnlyWhenThereIsOne(): void {
    Assert.areEqual("Grok can't work read-only here, because its own MCP servers can't be turned off for a run: Grok runs them. They can change things "
      + "outside TeamRun, so TeamRun didn't start it. Turn them off in Grok's own settings and in the folders' project server files, or use a work mode.",
    Resources.formatReadOnlyOwnServersRunning("Grok", "Grok runs them"));
    Assert.areEqual("Grok can't work read-only here, because its own MCP servers can't be turned off for a run: Grok runs them. They can change things "
      + "outside TeamRun, so TeamRun didn't start it. Use a work mode, or another provider for read-only work.",
    Resources.formatReadOnlyOwnServersRefused("Grok", "Grok runs them"));
    Assert.areEqual("Grok can't work read-only here, because its own MCP servers can't be turned off for a run. They can change things "
      + "outside TeamRun, so TeamRun didn't start it. Use a work mode, or another provider for read-only work.",
    Resources.formatReadOnlyOwnServersRefused("Grok", null));
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { TurnRequest, WakeReach, WakeTurn } from "@noldova/teamrun.core";
import { AuthStatus, Provider, RequestedSettings, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";
import { LaunchReach } from "@noldova/teamrun.providers";

@TestClass
export class LaunchReachTests {
  private static readonly docs = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], null);
  private static readonly search = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null);

  @TestMethod
  public readsTheAccountItsServerAddressAndTheServersATurnLaunchesWith(): void {
    const reach = LaunchReach.of(LaunchReachTests.request(LaunchReachTests.provider("acc-1", "key-1", true, "http://models.example"), true), true);

    Assert.areEqual(JSON.stringify(["acc-1", "key-1", "/profiles/acc-1", "http://models.example", true, ["docs", "search"]]),
      JSON.stringify([reach.providerId, reach.apiKeyId, reach.profileDir, reach.serverAddress, reach.ownServers, reach.sharedServers]));
  }

  @TestMethod
  public async letsAWakeRunWhenNoLaunchIsKnownOrItsReachIsUnknownAndStopsItWhenItsReachExceedsTheLaunch(): Promise<void> {
    const launched = LaunchReach.of(LaunchReachTests.request(null, true), false);
    let asked = 0;
    const wake = (reach: WakeReach | null): WakeTurn => new WakeTurn({}, false, undefined, null, () => {
      asked += 1;
      return Promise.resolve(reach);
    });

    const unknownLaunch = await LaunchReach.exceedsAsync(undefined, wake(new WakeReach(true, null, [])));
    const askedFirst = asked;
    const unknownReach = await LaunchReach.exceedsAsync(launched, wake(null));
    const readOnly = await LaunchReach.exceedsAsync(launched, wake(new WakeReach(true, null, [])));

    Assert.areEqual(JSON.stringify([false, 0, false, true, 2]), JSON.stringify([unknownLaunch, askedFirst, unknownReach, readOnly, asked]));
  }

  @TestMethod
  public readsNoAccountAndNoServersForATurnOnTheProvidersOwnSignIn(): void {
    const reach = LaunchReach.of(LaunchReachTests.request(null, false), false);

    Assert.areEqual(JSON.stringify([null, null, null, null, false, []]),
      JSON.stringify([reach.providerId, reach.apiKeyId, reach.profileDir, reach.serverAddress, reach.ownServers, reach.sharedServers]));
  }

  @TestMethod
  @TestData(false, false, false)
  @TestData(true, false, true)
  @TestData(false, true, true)
  public stopsAReadOnlyWakeOnlyWhenItsSessionHasAnyServer(ownServers: boolean, sharedServers: boolean, exceeds: boolean): void {
    const provider = LaunchReachTests.provider("acc-1", null, ownServers);
    const reach = new LaunchReach("acc-1", null, "/profiles/acc-1", null, ownServers, sharedServers ? ["docs"] : []);

    Assert.areEqual(exceeds, reach.exceeds(new WakeReach(true, provider, [])));
    Assert.isFalse(reach.exceeds(new WakeReach(false, provider, ["docs"])));
  }

  @TestMethod
  public stopsAWakeForAnotherAccountKeyProfileOrServerAddressThanTheSessionLaunchedWith(): void {
    const reach = new LaunchReach("acc-1", "key-1", "/profiles/acc-1", "http://models.example", false, []);
    const moved = new Provider("acc-1", "codex", "Work", "/profiles/acc-2", AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z",
      true, false, null, "key-1", "http://models.example");

    Assert.areEqual("false,true,true,true,true,true", [
      reach.exceeds(new WakeReach(false, LaunchReachTests.provider("acc-1", "key-1", false, "http://models.example"), [])),
      reach.exceeds(new WakeReach(false, LaunchReachTests.provider("acc-2", "key-1", false, "http://models.example"), [])),
      reach.exceeds(new WakeReach(false, LaunchReachTests.provider("acc-1", "key-2", false, "http://models.example"), [])),
      reach.exceeds(new WakeReach(false, moved, [])),
      reach.exceeds(new WakeReach(false, LaunchReachTests.provider("acc-1", "key-1", false, "http://other.example"), [])),
      reach.exceeds(new WakeReach(false, null, []))
    ].join(","));
  }

  @TestMethod
  public stopsAWakeOnTheProvidersOwnSignInOnlyWhenTheSessionLaunchedOnAnAccount(): void {
    Assert.isFalse(new LaunchReach(null, null, null, null, false, []).exceeds(new WakeReach(false, null, [])));
    Assert.isTrue(new LaunchReach(null, null, null, null, false, []).exceeds(new WakeReach(false, LaunchReachTests.provider("acc-1", null, false), [])));
  }

  @TestMethod
  public stopsAWakeWhoseProviderKeepsItsOwnServersOffOnlyWhenTheSessionStartedThem(): void {
    const off = new WakeReach(false, LaunchReachTests.provider("acc-1", null, false), []);
    const on = new WakeReach(false, LaunchReachTests.provider("acc-1", null, true), []);

    Assert.areEqual("true,false,false,false", [
      new LaunchReach("acc-1", null, "/profiles/acc-1", null, true, []).exceeds(off),
      new LaunchReach("acc-1", null, "/profiles/acc-1", null, true, []).exceeds(on),
      new LaunchReach("acc-1", null, "/profiles/acc-1", null, false, []).exceeds(off),
      new LaunchReach("acc-1", null, "/profiles/acc-1", null, false, []).exceeds(on)
    ].join(","));
  }

  @TestMethod
  public stopsAWakeWhenOneOfTheSharedServersTheSessionWasGivenIsNoLongerAssignedButNotForOneAddedSince(): void {
    const provider = LaunchReachTests.provider("acc-1", null, false);
    const reach = new LaunchReach("acc-1", null, "/profiles/acc-1", null, false, ["docs", "search"]);

    Assert.areEqual("false,true,false", [
      reach.exceeds(new WakeReach(false, provider, ["docs", "search"])),
      reach.exceeds(new WakeReach(false, provider, ["docs"])),
      reach.exceeds(new WakeReach(false, provider, ["docs", "search", "wiki"]))
    ].join(","));
  }

  private static provider(id: string, apiKeyId: string | null, ownMcpServers: boolean, serverAddress: string | null = null): Provider {
    return new Provider(id, "codex", "Work", `/profiles/${id}`, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z", true,
      ownMcpServers, null, apiKeyId, serverAddress);
  }

  private static request(provider: Provider | null, shared: boolean): TurnRequest {
    return new TurnRequest(provider, "/work", "Hello", new RequestedSettings("codex", null, null), null, [], null, null, {}, false, null,
      shared ? [LaunchReachTests.docs, LaunchReachTests.search] : []);
  }
}

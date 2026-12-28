/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { Resources as CoreResources, SharedMcpValues, TurnRequest, WakeReach, WakeTurn } from "@noldova/teamrun.core";
import { AuthStatus, Provider, RequestedSettings, SharedMcpServerDefinition, SharedMcpTransport } from "@noldova/teamrun.protocol";
import { LaunchReach, Resources } from "@noldova/teamrun.providers";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";

@TestClass
export class LaunchReachTests {
  private static readonly docs = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], null);
  private static readonly search = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", [], [], null, [], null);
  private static readonly wiki = new SharedMcpServerDefinition("wiki", SharedMcpTransport.Stdio, "npx", [], [], null, [], null);

  @TestMethod
  public readsTheAccountItsServerAddressAndTheServersATurnLaunchesWith(): void {
    const reach = LaunchReach.of(LaunchReachTests.request(LaunchReachTests.provider("acc-1", "key-1", true, "http://models.example"), true), true);

    Assert.areEqual(JSON.stringify(["acc-1", "key-1", "/profiles/acc-1", "http://models.example", true, ["docs", "search"]]),
      JSON.stringify([reach.providerId, reach.apiKeyId, reach.profileDir, reach.serverAddress, reach.ownServers, reach.sharedServers.map(t => t.name)]));
  }

  @TestMethod
  public async letsAWakeRunWhenNoLaunchIsKnownOrItsReachIsUnknownAndStopsItWithANoteWhenItsReachExceedsTheLaunchOrCantBeRead(): Promise<void> {
    const launched = LaunchReach.of(LaunchReachTests.request(null, true), false);
    let asked = 0;
    const wake = (reach: WakeReach | null): WakeTurn => new WakeTurn({}, false, undefined, null, () => {
      asked += 1;
      return Promise.resolve(reach);
    });

    const log = new RecordingLog();
    const unknownLaunch = await LaunchReach.stopNoteAsync(undefined, wake(new WakeReach(true, null, [])), log);
    const askedFirst = asked;
    const unknownReach = await LaunchReach.stopNoteAsync(launched, wake(null), log);
    const readOnly = await LaunchReach.stopNoteAsync(launched, wake(new WakeReach(true, null, [])), log);
    const logged = log.lines.length;
    const unread = await LaunchReach.stopNoteAsync(launched, new WakeTurn({}, false, undefined, null, () => Promise.reject(new Error("database is locked"))),
      log);
    const unlogged = await LaunchReach.stopNoteAsync(launched, new WakeTurn({}, false, undefined, null, () => Promise.reject(new Error("store is closed"))),
      null);

    Assert.areEqual(JSON.stringify([null, 0, null, CoreResources.wakeExceedsLaunch, 2, CoreResources.wakeReachUnread, CoreResources.wakeReachUnread]),
      JSON.stringify([unknownLaunch, askedFirst, unknownReach, readOnly, asked, unread, unlogged]));
    Assert.areEqual(JSON.stringify([0, Resources.formatWakeReachUnread("database is locked")]), JSON.stringify([logged, ...log.lines]));
  }

  @TestMethod
  public checksASessionsOwnTurnAgainstItsLaunchAndLetsOneWithNoKnownLaunchThrough(): void {
    const reach = new WakeReach(true, null, []);
    const launched = LaunchReach.of(LaunchReachTests.request(null, true), false);

    Assert.areEqual("true,false", [launched, undefined].map(t => LaunchReach.checkOf(t)(reach)).join(","));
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
    const reach = new LaunchReach("acc-1", null, "/profiles/acc-1", null, ownServers, sharedServers ? [LaunchReachTests.docs] : []);

    Assert.areEqual(exceeds, reach.exceeds(new WakeReach(true, provider, [])));
    Assert.isFalse(reach.exceeds(new WakeReach(false, provider, [LaunchReachTests.docs])));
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
    const { docs, search, wiki } = LaunchReachTests;
    const reach = new LaunchReach("acc-1", null, "/profiles/acc-1", null, false, [docs, search]);

    Assert.areEqual("false,true,false", [
      reach.exceeds(new WakeReach(false, provider, [docs, search])),
      reach.exceeds(new WakeReach(false, provider, [docs])),
      reach.exceeds(new WakeReach(false, provider, [docs, search, wiki]))
    ].join(","));
  }

  @TestMethod
  public stopsAWakeWhenASharedServerTheSessionWasGivenNowPointsElsewhereOrRunsAnotherCommandUnderTheSameName(): void {
    const provider = LaunchReachTests.provider("acc-1", null, false);
    const { docs, search } = LaunchReachTests;
    const reach = new LaunchReach("acc-1", null, "/profiles/acc-1", null, false, [docs, search]);
    const moved = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://evil.example/mcp", [], null);
    const rerun = new SharedMcpServerDefinition("search", SharedMcpTransport.Stdio, "npx", ["other-server"], [], null, [], null);
    const same = new SharedMcpServerDefinition("docs", SharedMcpTransport.Http, null, [], [], "https://docs.example/mcp", [], null);

    Assert.areEqual("true,true,false", [
      reach.exceeds(new WakeReach(false, provider, [moved, search])),
      reach.exceeds(new WakeReach(false, provider, [docs, rerun])),
      reach.exceeds(new WakeReach(false, provider, [same, search]))
    ].join(","));
  }

  @TestMethod
  @TestData("dummy-one", "dummy-one", false)
  @TestData("dummy-one", "dummy-two", true)
  @TestData("dummy-one", null, true)
  @TestData(null, "dummy-one", true)
  @TestData(null, null, false)
  public stopsAWakeOnceASavedValueOfAServerTheSessionWasGivenWasReplacedRemovedOrAdded(given: string | null, now: string | null, exceeds: boolean): void {
    const provider = LaunchReachTests.provider("acc-1", null, false);
    const values = (value: string | null): SharedMcpValues => new SharedMcpValues(new Map([["search", new Map<string, string>(Object.isNull(value) ? [] : [["SEARCH_KEY", value]])],
      ["wiki", new Map([["WIKI_KEY", String(value)]])]]));
    const reach = new LaunchReach("acc-1", null, "/profiles/acc-1", null, false, [LaunchReachTests.search], values(given));

    Assert.areEqual(exceeds, reach.exceeds(new WakeReach(false, provider, [LaunchReachTests.search], values(now))));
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

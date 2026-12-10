/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IModuleSecrets } from "@noldova/desktop.runtime";
import type { SharedMcpAccess } from "@noldova/teamrun.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { SharedMcpOauth } from "@noldova/teamrun.runtime";

import { OauthTestServer } from "../fixtures/oauth-test-server.fixture.js";

@TestClass
export class SharedMcpOauthFlowTests {
  private static readonly reference = "teamrun.mcpSignIn0123456789abcdef0123456789abcdef";
  private static readonly start = Date.parse("2026-11-02T10:00:00.000Z");

  @TestMethod
  public async registersAsTeamRunForCodesAndRefreshesWithItsCallbackAndKeepsTheClientTheServerGave(): Promise<void> {
    await using server = await OauthTestServer.startAsync();
    const [secrets, saved] = SharedMcpOauthFlowTests.secrets();
    const oauth = SharedMcpOauthFlowTests.oauthOf(secrets);
    const finished = Promise.withResolvers<SharedMcpAccess>();

    const started = new URL(await oauth.startAsync(server.url, SharedMcpOauthFlowTests.reference, t => finished.resolve(t)) ?? String.empty);
    const redirect = started.searchParams.get("redirect_uri") ?? String.empty;
    await server.signInInTheBrowserAsync(started.toString());
    await finished.promise;

    const kept = saved.get(SharedMcpOauthFlowTests.reference) ?? String.empty;
    for (const part of ["\"client_name\":\"TeamRun\"", "\"authorization_code\"", "\"refresh_token\"", "client-1", JSON.stringify([redirect])])
      Assert.isTrue(kept.includes(part), `${part} in ${kept}`);
  }

  @TestMethod
  public async startsEachSignInWithItsOwnStateAndAProofKeyThatItsExchangeShows(): Promise<void> {
    await using server = await OauthTestServer.startAsync();
    const [secrets] = SharedMcpOauthFlowTests.secrets();
    const oauth = SharedMcpOauthFlowTests.oauthOf(secrets);
    const finished = Promise.withResolvers<SharedMcpAccess>();

    const first = new URL(await oauth.startAsync(server.url, SharedMcpOauthFlowTests.reference, () => undefined) ?? String.empty);
    const second = new URL(await oauth.startAsync(server.url, SharedMcpOauthFlowTests.reference, t => finished.resolve(t)) ?? String.empty);
    await server.signInInTheBrowserAsync(second.toString());

    Assert.areNotEqual(first.searchParams.get("state"), second.searchParams.get("state"));
    Assert.areEqual(JSON.stringify(["S256", true]), JSON.stringify([second.searchParams.get("code_challenge_method"),
      (second.searchParams.get("code_challenge") ?? String.empty).length > 0]));
    Assert.areEqual("access-1", (await finished.promise).token);
  }

  private static oauthOf(secrets: IModuleSecrets): SharedMcpOauth {
    return new SharedMcpOauth(secrets, { write: () => undefined }, () => new AbortController().signal, () => SharedMcpOauthFlowTests.start);
  }

  private static secrets(): [IModuleSecrets, Map<string, string>] {
    const saved = new Map<string, string>();
    return [{
      saveAsync: (name, value) => {
        saved.set(name, value);
        return Promise.resolve();
      },
      readAsync: name => Promise.resolve(saved.get(name) ?? null),
      removeAsync: name => {
        saved.delete(name);
        return Promise.resolve();
      },
      isSetAsync: name => Promise.resolve(saved.has(name))
    }, saved];
  }
}

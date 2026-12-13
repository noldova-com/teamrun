/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ErrorCode } from "@noldova/teamrun.protocol";
import { ClaudeDiagnostics, ClaudeKeyHandoff, ClaudeKeyHandoffs, ClaudeKeyServer, InvalidOperationException, Resources } from "@noldova/teamrun.providers";
import { ServiceException } from "@noldova/teamrun.services";

import { ClaudeTestHost } from "../../fixtures/claude-test-host.fixture.js";
import { FixedApiKeys } from "../../fixtures/fixed-api-keys.fixture.js";
import { KeyCommandRun } from "../../fixtures/key-command-run.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { RefusingServer } from "../../fixtures/refusing-server.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

@TestClass
export class ClaudeKeyHandoffsTests {
  private static readonly MARKER: string = "marker-diagnostic-837";

  @TestMethod
  public async handsTheKeyOnDescriptorThreeFromTheGatedVersionWithThePinnedRouteAndNoHelper(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs = new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve("keys"), "linux", undefined, undefined, ClaudeKeyHandoffsTests.noManaged);

    const handoff = await handoffs.handOffAsync(host.createProvider().withApiKey("k1"), Resources.claudeKeyDescriptorVersion);
    const value = Object.isNull(handoff.secret) ? null : handoff.secret.take();
    await handoffs.revokeAsync(handoff);

    Assert.areEqual(FixedApiKeys.value, value);
    Assert.areEqual(JSON.stringify({ CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR: "3" }), JSON.stringify(handoff.environment));
    Assert.areEqual("https://api.anthropic.com|||", [handoff.settingsEnvironment["ANTHROPIC_BASE_URL"], handoff.settingsEnvironment["ANTHROPIC_AUTH_TOKEN"],
      handoff.settingsEnvironment["ANTHROPIC_API_KEY"], handoff.settingsEnvironment["CLAUDE_CODE_USE_BEDROCK"]].join("|"));
    Assert.isNull(handoff.grant);
    Assert.isUndefined(handoff.flagSettings.apiKeyHelper);
    Assert.areEqual("[secret] and more", handoff.hide(`${FixedApiKeys.value} and more`));
    Assert.isFalse(existsSync(folder.resolve("keys")));
  }

  @TestMethod
  public async keepsAMaskForEveryStoredKeyOnEveryHandoffAndRefusesOneNamingTheKeyTheStoreCantGiveButThrowsAnyOtherFailureAsItIs(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const keys = new NamedApiKeys();
    const stored = NamedApiKeys.valueOf("stored-work-key-0123456789");
    const current = NamedApiKeys.valueOf("current-home-key-9876543210");
    keys.vendorKeys.push(stored);
    const diagnostics = new ClaudeDiagnostics();
    const handoffs = new ClaudeKeyHandoffs(keys, folder.resolve("keys"), "linux", undefined, undefined, ClaudeKeyHandoffsTests.noManaged, diagnostics);
    const own = host.createProvider();
    const keyed = host.createProvider().withApiKey("current-home-key-9876543210");

    const ownHandoff = await handoffs.handOffAsync(own, null);
    const keyedHandoff = await handoffs.handOffAsync(keyed, Resources.claudeKeyDescriptorVersion);
    await handoffs.revokeAsync(keyedHandoff);
    keys.vendorFailure = new ServiceException(ErrorCode.Unavailable, "The API key Work couldn't be read from the secret store.", ["k1"]);
    const refusals = [await Assert.throwsAsync(() => handoffs.handOffAsync(own, null), InvalidOperationException),
      await Assert.throwsAsync(() => handoffs.handOffAsync(keyed, Resources.claudeKeyDescriptorVersion), InvalidOperationException),
      await Assert.throwsAsync(() => handoffs.keepStoredMasksAsync(), InvalidOperationException)];
    const missing = new ServiceException(ErrorCode.NotFound, "There's no API key k1.", ["k1"]);
    keys.vendorFailure = missing;
    const notFound = await Assert.throwsAsync(() => handoffs.keepStoredMasksAsync(), ServiceException);
    const broken = new Error("The database is closed.");
    keys.vendorFailure = broken;
    const other = await Assert.throwsAsync(() => handoffs.handOffAsync(own, null), Error);

    Assert.isTrue(ownHandoff === ClaudeKeyHandoff.none);
    Assert.areEqual("[secret] and [secret]", diagnostics.hide(`${stored} and ${current}`));
    const refusal = Resources.formatClaudeStoredKeyUnreadable("The API key Work couldn't be read from the secret store.");
    Assert.areEqual(JSON.stringify([refusal, refusal, refusal]), JSON.stringify(refusals.map(t => t.message)));
    Assert.isTrue(refusals[0]?.message.startsWith("The API key Work couldn't be read from the secret store. TeamRun can't hide that key") ?? false);
    Assert.isTrue(notFound === missing);
    Assert.isTrue(other === broken);
    Assert.areEqual(7, keys.vendorsRead.length);
  }

  @TestMethod
  public async usesTheHelperOnWindowsBelowTheGateAndForAnUnreadVersionWithTheKeyItReadUntilTheHandoffIsRevoked(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const keys = new FixedApiKeys();
    const handoffs = new ClaudeKeyHandoffs(keys, folder.resolve("keys"), process.platform, undefined, undefined, ClaudeKeyHandoffsTests.noManaged);

    const handoff = await handoffs.handOffAsync(host.createProvider().withApiKey("k1"), "2.0.0");
    keys.stored = "changed-value-not-a-key";
    const helper = String(handoff.settings.apiKeyHelper);
    const before = await KeyCommandRun.runAsync(helper);
    const tokenFolder = Object.isNull(handoff.grant) ? String.empty : dirname(handoff.grant.tokenFile);
    await handoffs.revokeAsync(handoff);
    const after = await KeyCommandRun.runAsync(helper);

    Assert.areEqual(`0|${FixedApiKeys.value}`, before);
    Assert.areEqual("1|", after);
    Assert.isNull(handoff.secret);
    Assert.areEqual(helper, handoff.flagSettings.apiKeyHelper);
    Assert.areEqual("https://api.anthropic.com", handoff.settingsEnvironment["ANTHROPIC_BASE_URL"]);
    Assert.areEqual(JSON.stringify(handoff.settingsEnvironment), JSON.stringify(handoff.flagSettings.env));
    Assert.areEqual("{}", JSON.stringify(handoff.environment));
    Assert.isFalse(existsSync(tokenFolder));
    Assert.isFalse(ClaudeKeyHandoffs.readsDescriptor("linux", null));
    Assert.isFalse(ClaudeKeyHandoffs.readsDescriptor("linux", "not a version"));
    Assert.isFalse(ClaudeKeyHandoffs.readsDescriptor("win32", "99.0.0"));
    Assert.isTrue(ClaudeKeyHandoffs.readsDescriptor("darwin", "99.0.0"));
  }

  @TestMethod
  public async writesTheHelperCommandForTheChosenPlatform(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs = new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve("keys"), "win32", undefined, undefined, ClaudeKeyHandoffsTests.noManaged);

    const handoff = await handoffs.handOffAsync(host.createProvider().withApiKey("k1"), "99.0.0");
    await handoffs.revokeAsync(handoff);

    Assert.isTrue(String(handoff.settings.apiKeyHelper).startsWith("set ELECTRON_RUN_AS_NODE=1&& \""), String(handoff.settings.apiKeyHelper));
    Assert.isNull(handoff.secret);
  }

  @TestMethod
  public async handsNothingOverForAProviderWithoutAKeyOrWithoutAProvider(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs = new ClaudeKeyHandoffs(null, folder.resolve("keys"), "linux", undefined, undefined, ClaudeKeyHandoffsTests.noManaged);

    const handoffList = [await handoffs.handOffAsync(null, "99.0.0"), await handoffs.handOffAsync(host.createProvider(), "99.0.0")];

    Assert.isTrue(handoffList.every(t => t === ClaudeKeyHandoff.none));
    Assert.isFalse(ClaudeKeyHandoff.none.isKeyed);
    Assert.areEqual("text", ClaudeKeyHandoff.none.hide("text"));
  }

  @TestMethod
  public async refusesAKeyedProviderWhoseKeyCannotBeReadWithAFixedMessageOnEitherRoute(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const keyed = host.createProvider().withApiKey("k1");
    const failing = new FixedApiKeys(new Error(`The store said ${ClaudeKeyHandoffsTests.MARKER}.`));
    const routes = [
      new ClaudeKeyHandoffs(null, folder.resolve("none"), "linux", undefined, undefined, ClaudeKeyHandoffsTests.noManaged),
      new ClaudeKeyHandoffs(new FixedApiKeys(null, null), folder.resolve("empty"), "linux", undefined, undefined, ClaudeKeyHandoffsTests.noManaged),
      new ClaudeKeyHandoffs(failing, folder.resolve("failing"), "linux", undefined, undefined, ClaudeKeyHandoffsTests.noManaged),
      new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve("server"), "win32", new ClaudeKeyServer(folder.resolve("server"), new RefusingServer()),
        undefined, ClaudeKeyHandoffsTests.noManaged)
    ];

    const messages: string[] = [];
    for (const route of routes)
      messages.push((await Assert.throwsAsync(() => route.handOffAsync(keyed, "99.0.0"), InvalidOperationException)).message);

    Assert.isTrue(messages.every(t => t === Resources.apiKeyUnreadable), JSON.stringify(messages));
    Assert.isFalse(messages.join().includes(ClaudeKeyHandoffsTests.MARKER));
  }

  @TestMethod
  public async refusesTheKeyWhenManagedSettingsRerouteItOrCannotBeRead(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const keyed = host.createProvider().withApiKey("k1");
    const environments: NodeJS.ProcessEnv[] = [];
    const routes = [Resources.claudePolicyReroutes, Resources.claudePolicyHelper, "unknown"].map(t => new ClaudeKeyHandoffs(new FixedApiKeys(),
      folder.resolve(t), "linux", undefined, undefined, (environment: NodeJS.ProcessEnv) => Promise.resolve(t).finally(() => environments.push(environment))));
    const unread = new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve("b"), "linux", undefined, undefined,
      () => Promise.reject(new Error(ClaudeKeyHandoffsTests.MARKER)));

    const messages: string[] = [];
    for (const route of routes)
      messages.push((await Assert.throwsAsync(() => route.handOffAsync(keyed, "99.0.0", { CLAUDE_CONFIG_DIR: "/profiles/work" }), InvalidOperationException))
        .message);
    const unreadError = await Assert.throwsAsync(() => unread.handOffAsync(keyed, "99.0.0"), InvalidOperationException);

    Assert.areEqual(JSON.stringify([Resources.claudeManagedRoute, Resources.claudeManagedHelper, Resources.claudeManagedRouteUnread]),
      JSON.stringify(messages));
    Assert.isTrue(environments.every(t => t["CLAUDE_CONFIG_DIR"] === "/profiles/work"));
    Assert.areEqual(Resources.claudeManagedRouteUnread, unreadError.message);
    Assert.isTrue(Resources.claudeManagedHelper.includes("profile's own sign-in") && Resources.claudeManagedHelper.includes("administrator"));
    Assert.areEqual(Resources.claudePolicyReroutes, ClaudeKeyHandoffs.verdictOf([{ policyHelper: { path: "/opt/helper" } }, { apiKeyHelper: "echo other" }]));
    Assert.areEqual(Resources.claudePolicyHelper, ClaudeKeyHandoffs.verdictOf([{ model: "opus" }, { policyHelper: { path: "/opt/helper" } }]));
    Assert.areEqual(Resources.claudePolicyClear, ClaudeKeyHandoffs.verdictOf([{ model: "opus" }]));
    Assert.isTrue(ClaudeKeyHandoffs.reroutes({ apiKeyHelper: "echo other" }));
    Assert.isTrue(ClaudeKeyHandoffs.reroutes({ env: { ANTHROPIC_AUTH_TOKEN: "other" } }));
    Assert.isFalse(ClaudeKeyHandoffs.reroutes({ env: { ANTHROPIC_BASE_URL: "https://api.anthropic.com", OTHER: "1" } }));
    Assert.isFalse(ClaudeKeyHandoffs.reroutes({ model: "opus" }));
  }

  @TestMethod
  public async revokingAnUnusedHandoffSpendsItsSecret(): Promise<void> {
    using host = new ClaudeTestHost();
    using folder = new TemporaryDirectory();
    const handoffs = new ClaudeKeyHandoffs(new FixedApiKeys(), folder.resolve("keys"), "linux", undefined, undefined, ClaudeKeyHandoffsTests.noManaged);

    const handoff = await handoffs.handOffAsync(host.createProvider().withApiKey("k1"), "99.0.0");
    await handoffs.revokeAsync(handoff);

    const secret = handoff.secret;
    Assert.isFalse(Object.isNull(secret));
    if (!Object.isNull(secret)) {
      Assert.isTrue(secret.isSpent);
      Assert.isNull(secret.take());
    }
  }

  @TestMethod
  public async readsThePolicyInAChildProcessWithTheEnvironmentClaudeCodeGetsAndRefusesAnyOtherAnswer(): Promise<void> {
    using folder = new TemporaryDirectory();
    const script = folder.resolve("policy.mjs");
    writeFileSync(script, "process.stdout.write(process.env.ELECTRON_RUN_AS_NODE !== '1' ? 'no-node' "
      + ": String(process.env.CLAUDE_CONFIG_DIR).endsWith('work') ? 'reroutes\\n' : 'clear');");
    const odd = folder.resolve("odd.mjs");
    writeFileSync(odd, "process.stdout.write('maybe');");

    const work = await ClaudeKeyHandoffs.readPolicyAsync({ ...process.env, CLAUDE_CONFIG_DIR: folder.resolve("work") }, script);
    const home = await ClaudeKeyHandoffs.readPolicyAsync({ ...process.env, CLAUDE_CONFIG_DIR: folder.resolve("home") }, script);
    const own = await ClaudeKeyHandoffs.readPolicyAsync({ ...process.env, CLAUDE_CONFIG_DIR: folder.resolve("profile") });
    const refused = await Assert.throwsAsync(() => ClaudeKeyHandoffs.readPolicyAsync(process.env, odd), InvalidOperationException);

    Assert.areEqual(`${Resources.claudePolicyReroutes}|${Resources.claudePolicyClear}`, `${work}|${home}`);
    Assert.isTrue(Resources.claudePolicyVerdicts.includes(own), own);
    Assert.areEqual(Resources.claudeManagedRouteUnread, refused.message);
  }

  @TestMethod
  public async readsTheManagedTierThroughTheAgentSdk(): Promise<void> {
    const managed = await ClaudeKeyHandoffs.readManagedAsync();
    const given = await ClaudeKeyHandoffs.readManagedAsync({ settingSources: [], managedSettings: { permissions: { deny: ["Bash(teamrun-managed:*)"] } } });

    Assert.isTrue(Array.isArray(managed));
    Assert.isTrue(JSON.stringify(given).includes("Bash(teamrun-managed:*)"), JSON.stringify(given));
  }

  private static noManaged(): Promise<string> {
    return Promise.resolve(Resources.claudePolicyClear);
  }
}

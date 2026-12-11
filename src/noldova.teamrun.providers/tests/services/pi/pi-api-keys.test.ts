/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { IProviderApiKeys } from "@noldova/teamrun.core";
import { ApiKeyVendor, AuthStatus, Provider } from "@noldova/teamrun.protocol";
import { PiApiKeys, Resources, SignInException } from "@noldova/teamrun.providers";

import { KeyCommandRun } from "../../fixtures/key-command-run.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";
import { TemporaryDirectory } from "../../fixtures/temporary-directory.fixture.js";

class KeylessVendorKeys implements IProviderApiKeys {
  public readAsync(): Promise<string | null> {
    return Promise.resolve(null);
  }

  public readLabelAsync(): Promise<string | null> {
    return Promise.resolve(null);
  }

  public readVendorAsync(): Promise<ApiKeyVendor | null> {
    return Promise.resolve(ApiKeyVendor.Anthropic);
  }
}

@TestClass
export class PiApiKeysTests {
  private static readonly OWN: string = JSON.stringify({ type: "oauth", access: "a", refresh: "r", expires: 1 });

  @TestMethod
  public async keepsAnEntryThatRunsTheHelperWhileAnyProcessHoldsTheProviderAndRemovesOnlyItAfterTheLast(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    PiApiKeysTests.writeAuth(provider, { "openai-codex": JSON.parse(PiApiKeysTests.OWN) as unknown, note: "text" });
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    await Promise.all([keys.holdAsync(provider), keys.holdAsync(provider)]);
    const written = PiApiKeysTests.readAuth(provider);
    const key = String((written["anthropic"] as Record<string, unknown>)["key"]);
    const read = await KeyCommandRun.runAsync(key.slice(1), KeyCommandRun.posixShell);
    await keys.releaseAsync(provider);
    const afterOne = Object.keys(PiApiKeysTests.readAuth(provider));
    await keys.releaseAsync(provider);
    await keys.releaseAsync(provider);
    await keys.releaseAsync(null);
    await keys.releaseAsync(undefined);

    Assert.areEqual("api_key", (written["anthropic"] as Record<string, unknown>)["type"]);
    Assert.isTrue(key.startsWith("!") && key.includes(Resources.apiKeyScriptName));
    Assert.isFalse(key.includes(NamedApiKeys.valueOf("k1")));
    Assert.areEqual(`0|${NamedApiKeys.valueOf("k1")}`, read);
    Assert.areEqual(JSON.stringify(["openai-codex", "note", "anthropic"]), JSON.stringify(afterOne));
    Assert.areEqual(JSON.stringify(["openai-codex", "note"]), JSON.stringify(Object.keys(PiApiKeysTests.readAuth(provider))));
    Assert.areEqual("1|", await KeyCommandRun.runAsync(key.slice(1), KeyCommandRun.posixShell));
    Assert.areEqual(0, readdirSync(directory.resolve("keys")).filter(t => t.startsWith(Resources.apiKeyFolderPrefix)).length);
  }

  @TestMethod
  public async writesAnOpenAiKeyUnderOpenAiAndDropsTheEntryItLeftForAnotherVendor(): Promise<void> {
    using directory = new TemporaryDirectory();
    const apiKeys = new NamedApiKeys();
    apiKeys.vendors.set("k2", ApiKeyVendor.OpenAI);
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k2");
    PiApiKeysTests.writeAuth(provider, { anthropic: { type: "api_key", key: `!node ${Resources.apiKeyScriptName} 1 token` } });
    const keys = new PiApiKeys(apiKeys, directory.resolve("keys"));

    await keys.holdAsync(provider);
    const held = Object.keys(PiApiKeysTests.readAuth(provider));
    await keys.releaseAsync(provider);

    Assert.areEqual(JSON.stringify(["openai"]), JSON.stringify(held));
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(provider)));
  }

  @TestMethod
  public async refusesToReplaceThePersonsOwnSignInForTheKeysVendorAndGrantsNothing(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    PiApiKeysTests.writeAuth(provider, { anthropic: JSON.parse(PiApiKeysTests.OWN) as unknown });
    const before = readFileSync(join(provider.profileDir, "auth.json"), "utf8");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    const refused = await Promise.all([Assert.throwsAsync(() => keys.holdAsync(provider), SignInException),
      Assert.throwsAsync(() => keys.holdAsync(provider), SignInException)]);
    const afterRefusal = readFileSync(join(provider.profileDir, "auth.json"), "utf8");
    PiApiKeysTests.writeAuth(provider, {});
    await keys.holdAsync(provider);
    const later = Object.keys(PiApiKeysTests.readAuth(provider));
    await keys.releaseAsync(provider);

    Assert.areEqual(JSON.stringify([Resources.formatPiOwnSignIn("anthropic"), Resources.formatPiOwnSignIn("anthropic")]),
      JSON.stringify(refused.map(t => t.message)));
    Assert.areEqual(before, afterRefusal);
    Assert.areEqual(JSON.stringify(["anthropic"]), JSON.stringify(later));
    Assert.areEqual(0, readdirSync(directory.resolve("keys")).filter(t => t.startsWith(Resources.apiKeyFolderPrefix)).length);
  }

  @TestMethod
  public async removesWhatTeamRunLeftForAProviderWithoutAKeyAndOtherwiseLeavesTheProfileAlone(): Promise<void> {
    using directory = new TemporaryDirectory();
    const left = PiApiKeysTests.provider(directory, "pi-1");
    const plain = PiApiKeysTests.provider(directory, "pi-2");
    const empty = PiApiKeysTests.provider(directory, "pi-3");
    const vendorOnly = PiApiKeysTests.provider(directory, "pi-4").withApiKey("k1");
    PiApiKeysTests.writeAuth(left, { anthropic: { type: "api_key", key: `!sh ${Resources.apiKeyScriptName}` }, openai: { type: "api_key", key: "sk-own" } });
    PiApiKeysTests.writeAuth(plain, { openai: { type: "api_key", key: "!pass show openai" }, other: { type: "api_key" } });
    PiApiKeysTests.writeAuth(vendorOnly, { anthropic: { type: "api_key", key: `!sh ${Resources.apiKeyScriptName}` } });
    const plainBefore = readFileSync(join(plain.profileDir, "auth.json"), "utf8");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    for (const provider of [left, plain, empty, null])
      await keys.holdAsync(provider);
    await new PiApiKeys(new KeylessVendorKeys(), directory.resolve("keys")).holdAsync(vendorOnly);
    await new PiApiKeys(null, directory.resolve("keys")).holdAsync(PiApiKeysTests.provider(directory, "pi-5").withApiKey("k1"));

    Assert.areEqual(JSON.stringify({ openai: { type: "api_key", key: "sk-own" } }), JSON.stringify(PiApiKeysTests.readAuth(left)));
    Assert.areEqual(plainBefore, readFileSync(join(plain.profileDir, "auth.json"), "utf8"));
    Assert.isFalse(existsSync(join(empty.profileDir, "auth.json")));
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(vendorOnly)));
    Assert.isFalse(existsSync(join(directory.resolve("pi-5"), "auth.json")));
  }

  @TestMethod
  public async leavesAnEntrySomeoneElseWroteMeanwhileWhenTheLastProcessEnds(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const removed = PiApiKeysTests.provider(directory, "pi-2").withApiKey("k2");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    await keys.holdAsync(provider);
    await keys.holdAsync(removed);
    PiApiKeysTests.writeAuth(provider, { anthropic: JSON.parse(PiApiKeysTests.OWN) as unknown });
    PiApiKeysTests.writeAuth(removed, {});

    await keys.releaseAsync(provider);
    await keys.releaseAsync(removed);

    Assert.areEqual(PiApiKeysTests.OWN, JSON.stringify(PiApiKeysTests.readAuth(provider)["anthropic"]));
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(removed)));
    Assert.areEqual(0, readdirSync(directory.resolve("keys")).filter(t => t.startsWith(Resources.apiKeyFolderPrefix)).length);
  }

  @TestMethod
  public async sweepsWhatTeamRunLeftOnlyOnceNoProcessHoldsTheProviderAndNeverWithoutKeys(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));
    await keys.holdAsync(provider);

    await keys.sweepAsync(provider);
    const held = Object.keys(PiApiKeysTests.readAuth(provider));
    await new PiApiKeys(null, directory.resolve("other")).sweepAsync(provider);
    const keyless = Object.keys(PiApiKeysTests.readAuth(provider));
    await keys.releaseAsync(provider);
    PiApiKeysTests.writeAuth(provider, { anthropic: { type: "api_key", key: `!sh ${Resources.apiKeyScriptName}` } });
    await keys.sweepAsync(provider);

    Assert.areEqual(JSON.stringify([["anthropic"], ["anthropic"]]), JSON.stringify([held, keyless]));
    Assert.areEqual("{}", JSON.stringify(PiApiKeysTests.readAuth(provider)));
  }

  @TestMethod
  public async sweepsAfterAHoldBeingSetUpFailsAndLeavesThePersonsOwnSignIn(): Promise<void> {
    using directory = new TemporaryDirectory();
    const provider = PiApiKeysTests.provider(directory, "pi-1").withApiKey("k1");
    PiApiKeysTests.writeAuth(provider, { anthropic: JSON.parse(PiApiKeysTests.OWN) as unknown });
    const keys = new PiApiKeys(new NamedApiKeys(), directory.resolve("keys"));

    const holding = keys.holdAsync(provider);
    const sweeping = keys.sweepAsync(provider);
    const refused = await Assert.throwsAsync(() => holding, SignInException);
    await sweeping;

    Assert.areEqual(Resources.formatPiOwnSignIn("anthropic"), refused.message);
    Assert.areEqual(PiApiKeysTests.OWN, JSON.stringify(PiApiKeysTests.readAuth(provider)["anthropic"]));
  }

  private static provider(directory: TemporaryDirectory, id: string): Provider {
    const folder = directory.resolve(id);
    mkdirSync(folder, { recursive: true });
    return new Provider(id, "pi", "Work", folder, AuthStatus.Unknown, null, null, null, null, "2026-11-01T00:00:00.000Z");
  }

  private static writeAuth(provider: Provider, entries: Readonly<Record<string, unknown>>): void {
    writeFileSync(join(provider.profileDir, "auth.json"), JSON.stringify(entries));
  }

  private static readAuth(provider: Provider): Record<string, unknown> {
    return JSON.parse(readFileSync(join(provider.profileDir, "auth.json"), "utf8")) as Record<string, unknown>;
  }
}

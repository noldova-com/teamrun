/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonException } from "@noldova/context.json";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeyVendor, AuthStatus, Provider, ProviderIdentity } from "@noldova/teamrun.protocol";

@TestClass
export class ProviderTests {
  private static readonly json: object = {
    id: "acc-1", kind: "codex", label: "Work", profileDir: "/profiles/work", authStatus: "LoggedIn",
    identity: { email: "person@example.com" }, harnessVersion: "0.50.0", lastCheckedAt: "2026-09-08T10:00:00Z", lastError: null, createdAt: "2026-09-08T09:00:00Z",
    enabled: true,
    ownMcpServers: true,
    binaryPath: "/opt/agy/agy_acp_server",
    apiKeyId: "k1",
    serverAddress: "http://127.0.0.1:11434"
  };

  @TestMethod
  public holdsTheProviderAndItsObservedState(): void {
    const profile = new Provider(
      "acc-1", "claude", "Personal", "/profiles/personal", AuthStatus.Unknown, null, null, null, null, "2026-09-08T09:00:00Z");

    Assert.areEqual("claude", profile.kind);
    Assert.areEqual(AuthStatus.Unknown, profile.authStatus);
    Assert.isNull(profile.identity);
    Assert.isNull(profile.harnessVersion);
    Assert.isNull(profile.toJson()["identity"]);
  }

  @TestMethod
  public rejectsBlankRequiredText(): void {
    Assert.throws(() => new Provider(" ", "codex", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t"), ArgumentException);
    Assert.throws(() => new Provider("acc", " ", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t"), ArgumentException);
    Assert.throws(() => new Provider("acc", "codex", String.empty, "/p", AuthStatus.Unknown, null, null, null, null, "t"), ArgumentException);
    Assert.throws(() => new Provider("acc", "codex", "Work", String.empty, AuthStatus.Unknown, null, null, null, null, "t"), ArgumentException);
    Assert.throws(() => new Provider("acc", "codex", "Work", "/p", AuthStatus.Unknown, null, null, null, null, String.empty), ArgumentException);
  }

  @TestMethod
  public roundTripsThroughJson(): void {
    const profile = Provider.fromJson(ProviderTests.json);

    Assert.areEqual("acc-1", profile.id);
    Assert.areEqual("codex", profile.kind);
    Assert.areEqual(AuthStatus.LoggedIn, profile.authStatus);
    Assert.isInstanceOf(profile.identity, ProviderIdentity);
    Assert.areEqual("person@example.com", profile.identity?.email);
    Assert.areEqual("0.50.0", profile.harnessVersion);
    Assert.isNull(profile.lastError);
    Assert.areEqual(JSON.stringify(ProviderTests.json), JSON.stringify(profile.toJson()));
  }

  @TestMethod
  public keepsTheProvidersOwnMcpServersOffUnlessSwitchedOn(): void {
    const stored = Provider.fromJson({ ...ProviderTests.json, ownMcpServers: undefined });
    const switched = stored.withOwnMcpServers(true);

    Assert.isFalse(stored.ownMcpServers);
    Assert.isFalse(new Provider("a1", "codex", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t").ownMcpServers);
    Assert.isTrue(switched.ownMcpServers);
    Assert.areEqual(JSON.stringify({ ...stored.toJson(), ownMcpServers: true }), JSON.stringify(switched.toJson()));
    Assert.isTrue(switched.withCheck(AuthStatus.LoggedIn, null, null, "t2", null).ownMcpServers);
    Assert.isTrue(switched.withProfile("Other", switched.profileDir).ownMcpServers);
    Assert.isTrue(switched.withProfile("Work", "/profiles/other").ownMcpServers);
    Assert.areEqual("$.ownMcpServers", Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, ownMcpServers: "yes" }), JsonException).path);
  }

  @TestMethod
  public keepsItsChosenServerThroughItsCopiesAndClearsItsCheckForAnother(): void {
    const identity = new ProviderIdentity("person@example.com");
    const chosen = Provider.fromJson({ ...ProviderTests.json, identity: identity.toJson(), lastError: "Sign in again." });
    const stored = Provider.fromJson({ ...ProviderTests.json, binaryPath: undefined });
    const moved = chosen.withBinaryPath("/usr/local/bin/agy_acp_server");
    const cleared = chosen.withBinaryPath(null);

    Assert.areEqual("/opt/agy/agy_acp_server", chosen.binaryPath);
    Assert.isNull(stored.binaryPath);
    Assert.isNull(Provider.fromJson({ ...ProviderTests.json, binaryPath: null }).binaryPath);
    Assert.isNull(new Provider("a1", "antigravity", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t").binaryPath);
    Assert.areEqual(chosen.binaryPath, chosen.withCheck(AuthStatus.LoggedIn, null, null, "t2", null).binaryPath);
    Assert.areEqual(chosen.binaryPath, chosen.withProfile("Other", chosen.profileDir).binaryPath);
    Assert.areEqual(chosen.binaryPath, chosen.withProfile("Work", "/profiles/other").binaryPath);
    Assert.areEqual(chosen.binaryPath, chosen.withEnabled(false).binaryPath);
    Assert.areEqual(chosen.binaryPath, chosen.withOwnMcpServers(false).binaryPath);
    Assert.isTrue(chosen.withBinaryPath(chosen.binaryPath) === chosen);
    Assert.areEqual(JSON.stringify({ ...chosen.toJson(), authStatus: AuthStatus.Unknown, identity: null, harnessVersion: null, lastCheckedAt: null,
      lastError: null, binaryPath: "/usr/local/bin/agy_acp_server" }), JSON.stringify(moved.toJson()));
    Assert.isNull(cleared.binaryPath);
    Assert.areEqual(AuthStatus.Unknown, cleared.authStatus);
    Assert.throws(() => chosen.withBinaryPath(" "), ArgumentException);
    Assert.areEqual("$.binaryPath", Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, binaryPath: 1 }), JsonException).path);
  }

  @TestMethod
  public keepsItsServerAddressThroughItsCopiesAndClearsItsCheckForAnother(): void {
    const chosen = Provider.fromJson({ ...ProviderTests.json, identity: null, lastError: "Not answering." });
    const moved = chosen.withServerAddress("https://models.example.com");
    const cleared = chosen.withServerAddress(null);

    Assert.areEqual("http://127.0.0.1:11434", chosen.serverAddress);
    Assert.isNull(Provider.fromJson({ ...ProviderTests.json, serverAddress: undefined }).serverAddress);
    Assert.isNull(new Provider("a1", "local", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t").serverAddress);
    Assert.areEqual(chosen.serverAddress, chosen.withCheck(AuthStatus.LoggedIn, null, null, "t2", null).serverAddress);
    Assert.areEqual(chosen.serverAddress, chosen.withProfile("Work", "/profiles/other").serverAddress);
    Assert.areEqual(chosen.serverAddress, chosen.withEnabled(false).serverAddress);
    Assert.areEqual(chosen.serverAddress, chosen.withOwnMcpServers(false).serverAddress);
    Assert.areEqual(chosen.serverAddress, chosen.withBinaryPath(null).serverAddress);
    Assert.isTrue(chosen.withServerAddress(chosen.serverAddress) === chosen);
    Assert.areEqual(JSON.stringify({ ...chosen.toJson(), authStatus: AuthStatus.Unknown, harnessVersion: null, lastCheckedAt: null, lastError: null,
      serverAddress: "https://models.example.com" }), JSON.stringify(moved.toJson()));
    Assert.isNull(cleared.serverAddress);
    Assert.throws(() => chosen.withServerAddress(" "), ArgumentException);
    Assert.areEqual("$.serverAddress", Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, serverAddress: 1 }), JsonException).path);
  }

  @TestMethod
  public readsAServerAddressThePersonTyped(): void {
    Assert.areEqual("http://127.0.0.1:11434", Provider.serverAddressOf(" http://127.0.0.1:11434/v1/ "));
    Assert.areEqual("https://models.example.com/lab", Provider.serverAddressOf("https://models.example.com/lab/"));
    Assert.areEqual("http://localhost:1234", Provider.serverAddressOf("http://localhost:1234"));
    Assert.isNull(Provider.serverAddressOf("127.0.0.1:11434"));
    Assert.isNull(Provider.serverAddressOf("ftp://127.0.0.1"));
    Assert.isNull(Provider.serverAddressOf("http://person:secret@127.0.0.1:11434"));
    Assert.isNull(Provider.serverAddressOf("http://127.0.0.1:11434/?key=1"));
    Assert.isNull(Provider.serverAddressOf("http://127.0.0.1:11434/#models"));
    Assert.isNull(Provider.serverAddressOf("not an address"));
  }

  @TestMethod
  public takesAModelServersKeyOnlyWithAServerAddressAndAnyOtherVendorsOnlyWithoutOne(): void {
    const server = "http://127.0.0.1:11434";

    Assert.areEqual("true,false,false,true", [Provider.takesKeyOf(ApiKeyVendor.ModelServer, server), Provider.takesKeyOf(ApiKeyVendor.ModelServer, null),
      Provider.takesKeyOf(ApiKeyVendor.Anthropic, server), Provider.takesKeyOf(ApiKeyVendor.Anthropic, null)].join(","));
  }

  @TestMethod
  public tellsAnUnencryptedAddressOnTheNetwork(): void {
    Assert.isTrue(Provider.isUnencryptedAddress("http://192.168.1.20:11434"));
    Assert.isTrue(Provider.isUnencryptedAddress("http://models.example.com"));
    Assert.isFalse(Provider.isUnencryptedAddress("http://127.0.0.1:11434"));
    Assert.isFalse(Provider.isUnencryptedAddress("http://127.1.2.3:11434"));
    Assert.isFalse(Provider.isUnencryptedAddress("http://localhost:1234"));
    Assert.isFalse(Provider.isUnencryptedAddress("http://[::1]:1234"));
    Assert.isFalse(Provider.isUnencryptedAddress("https://models.example.com"));
    Assert.isFalse(Provider.isUnencryptedAddress("not an address"));
    Assert.isFalse(Provider.fromJson(ProviderTests.json).sendsUnencrypted);
    Assert.isTrue(Provider.fromJson({ ...ProviderTests.json, serverAddress: "http://192.168.1.20:11434" }).sendsUnencrypted);
    Assert.isFalse(Provider.fromJson({ ...ProviderTests.json, serverAddress: null }).sendsUnencrypted);
  }

  @TestMethod
  public keepsTheApiKeyItRunsOnThroughItsCopiesAndClearsItsCheckForAnother(): void {
    const chosen = Provider.fromJson({ ...ProviderTests.json, identity: new ProviderIdentity("person@example.com").toJson() });
    const other = chosen.withApiKey("k2");
    const own = chosen.withApiKey(null);

    Assert.areEqual("k1", chosen.apiKeyId);
    Assert.isNull(Provider.fromJson({ ...ProviderTests.json, apiKeyId: undefined }).apiKeyId);
    Assert.isNull(Provider.fromJson({ ...ProviderTests.json, apiKeyId: null }).apiKeyId);
    Assert.isNull(new Provider("a1", "claude", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t").apiKeyId);
    Assert.areEqual(JSON.stringify(Array(7).fill("k1")), JSON.stringify([chosen.withCheck(AuthStatus.LoggedIn, null, null, "t2", null),
      chosen.withProfile("Other", chosen.profileDir), chosen.withProfile("Work", "/profiles/other"), chosen.withEnabled(false), chosen.withOwnMcpServers(false),
      chosen.withBinaryPath(null), chosen.withBinaryPath(chosen.binaryPath)].map(t => t.apiKeyId)));
    Assert.isTrue(chosen.withApiKey("k1") === chosen);
    Assert.areEqual(JSON.stringify({ ...chosen.toJson(), authStatus: AuthStatus.Unknown, identity: null, harnessVersion: null, lastCheckedAt: null,
      lastError: null, apiKeyId: "k2" }), JSON.stringify(other.toJson()));
    Assert.isNull(own.apiKeyId);
    Assert.throws(() => chosen.withApiKey(" "), ArgumentException);
    Assert.throws(() => new Provider("a1", "claude", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t", true, false, null, ""), ArgumentException);
    Assert.areEqual("$.apiKeyId", Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, apiKeyId: 1 }), JsonException).path);
  }

  @TestMethod
  public readsWhetherItIsEnabledAndKeepsItThroughItsCopies(): void {
    const disabled = Provider.fromJson({ ...ProviderTests.json, enabled: false });
    const stored = Provider.fromJson({ ...ProviderTests.json, enabled: undefined });

    Assert.isFalse(disabled.enabled);
    Assert.isFalse(disabled.toJson()["enabled"] as boolean);
    Assert.isTrue(stored.enabled);
    Assert.isTrue(new Provider("a1", "claude", "Work", "/p", AuthStatus.Unknown, null, null, null, null, "t").enabled);
    Assert.isFalse(disabled.withCheck(AuthStatus.LoggedIn, null, null, "t2", null).enabled);
    Assert.isFalse(disabled.withProfile("Home", disabled.profileDir).enabled);
    Assert.isFalse(disabled.withProfile("Home", "/profiles/home").enabled);
    Assert.areEqual(JSON.stringify({ ...disabled.toJson(), enabled: true }), JSON.stringify(disabled.withEnabled(true).toJson()));
    Assert.areEqual("$.enabled", Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, enabled: "no" }), JsonException).path);
  }

  @TestMethod
  public readsANullIdentity(): void {
    const profile = Provider.fromJson({ ...ProviderTests.json, identity: null });

    Assert.isNull(profile.identity);
    Assert.isNull(profile.toJson()["identity"]);
  }

  @TestMethod
  public rejectsUnknownValuesWithTheirPath(): void {
    const blankKind = Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, kind: String.empty }), JsonException);
    Assert.areEqual("$.kind", blankKind.path);
    Assert.areEqual("$.authStatus", Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, authStatus: "ok" }), JsonException).path);
    const nested = Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, identity: { email: 1 } }), JsonException);
    Assert.areEqual("$.identity.email", nested.path);
    Assert.areEqual("$.identity", Assert.throws(() => Provider.fromJson({ ...ProviderTests.json, identity: "none" }), JsonException).path);
  }

  @TestMethod
  public producesACheckedCopy(): void {
    const provider = new Provider("a1", "codex", "Work", "D:/profiles/codex", AuthStatus.Unknown, null, null, null, null, "t1");
    const identity = new ProviderIdentity("person@example.com", "plus", undefined, "chatgpt");

    const checked = provider.withCheck(AuthStatus.LoggedIn, identity, "0.50.0", "t2", null);
    const failed = provider.withCheck(AuthStatus.Error, null, null, "t3", "codex.exe not found");

    Assert.areEqual(AuthStatus.Unknown, provider.authStatus);
    Assert.areEqual(AuthStatus.LoggedIn, checked.authStatus);
    Assert.areEqual("person@example.com", checked.identity?.email);
    Assert.areEqual("0.50.0", checked.harnessVersion);
    Assert.areEqual("t2", checked.lastCheckedAt);
    Assert.areEqual("codex.exe not found", failed.lastError);
    Assert.areEqual(provider.id, failed.id);
  }

  @TestMethod
  public keepsItsCheckForTheSameProfileAndClearsItForAnother(): void {
    const identity = new ProviderIdentity("person@example.com", "plus", undefined, "chatgpt");
    const provider = new Provider("a1", "codex", "Work", "D:/profiles/codex", AuthStatus.Expired, identity, "0.50.0", "t2", "token expired", "t1");

    const renamed = provider.withProfile("Personal", provider.profileDir);
    const moved = provider.withProfile("Work", "D:/profiles/other");

    Assert.areEqual(JSON.stringify({ ...provider.toJson(), label: "Personal" }), JSON.stringify(renamed.toJson()));
    Assert.areEqual(JSON.stringify({ ...provider.toJson(), profileDir: "D:/profiles/other", authStatus: AuthStatus.Unknown, identity: null,
      harnessVersion: null, lastCheckedAt: null, lastError: null }), JSON.stringify(moved.toJson()));
  }
}

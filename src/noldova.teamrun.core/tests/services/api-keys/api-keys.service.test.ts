/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SqlQuery } from "@noldova/context.data.sql";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeyStore, ApiKeysService, Resources } from "@noldova/teamrun.core";
import { ApiKeyCreateParams, ApiKeyIdParams, ApiKeyRenameParams, ApiKeyVendor, ErrorCode, EventName, ProviderApiKeySetParams, ProviderCreateParams }
  from "@noldova/teamrun.protocol";
import { ServiceException } from "@noldova/teamrun.services";

import { CoreHost } from "../../fixtures/core-host.fixture.js";
import { FakeProviderAdapter } from "../../fixtures/fake-provider-adapter.fixture.js";
import { Listed } from "../../fixtures/listed.fixture.js";

@TestClass
export class ApiKeysServiceTests {
  private static readonly value: string = "placeholder-value-not-a-key";
  private static readonly work: string = "teamrun.apiKey0123456789abcdef0123456789abcdef";
  private static readonly home: string = "teamrun.apiKeyfedcba9876543210fedcba9876543210";
  private static readonly spare: string = "teamrun.apiKey00112233445566778899aabbccddeeff";

  private static keyed(host: CoreHost): ApiKeysService {
    host.registry.register(new FakeProviderAdapter("keyed", false, false, null, null, false, null, false, false, [ApiKeyVendor.Anthropic]));
    host.secrets.values.set(ApiKeysServiceTests.work, ApiKeysServiceTests.value);
    return new ApiKeysService(host.context, ApiKeysServiceTests.store(host), host.registry, host.providers, host.secrets, host.events, host.log);
  }

  private static store(host: CoreHost): ApiKeyStore {
    return new ApiKeyStore(host.context, host.secrets, host.log);
  }

  @TestMethod
  public async addsRenamesAndListsKeysByNameAndVendorAndPublishesEachChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);

    const work = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, " Work ", ApiKeysServiceTests.work));
    const home = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Home", ApiKeysServiceTests.home));
    const renamed = await keys.renameAsync(new ApiKeyRenameParams(work.id, "Office"));
    const again = new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Again", ApiKeysServiceTests.work);
    const taken = await Assert.throwsAsync(() => keys.createAsync(again), ServiceException);
    const missing = await Assert.throwsAsync(() => keys.renameAsync(new ApiKeyRenameParams("gone", "Office")), ServiceException);

    Assert.areEqual(JSON.stringify([["Home", ApiKeyVendor.OpenAI, home.id], ["Office", ApiKeyVendor.Anthropic, work.id]]),
      JSON.stringify((await keys.listAsync()).map(t => [t.label, t.vendor, t.id]).sort()));
    Assert.areEqual(work.createdAt, renamed.createdAt);
    Assert.areEqual(`${ErrorCode.Conflict} ${ErrorCode.NotFound}`, `${taken.info.name} ${missing.info.name}`);
    Assert.areEqual(3, host.listener.names().filter(t => t === EventName.ApiKeysChanged).length);
    Assert.isFalse(JSON.stringify(await keys.listAsync()).includes(ApiKeysServiceTests.work));
  }

  @TestMethod
  public async givesAProviderTheValueLabelAndVendorOfTheKeyItRunsOnAndNothingToAnother(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const key = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    const keyed = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));
    const other = await host.providers.createAsync(new ProviderCreateParams("keyed", "Home", null));

    const chosen = await keys.setProviderKeyAsync(new ProviderApiKeySetParams(keyed.id, key.id));

    Assert.areEqual(key.id, chosen.apiKeyId);
    Assert.areEqual(ApiKeysServiceTests.value, await ApiKeysServiceTests.store(host).readAsync(chosen));
    Assert.isNull(await ApiKeysServiceTests.store(host).readAsync(other));
    Assert.areEqual(JSON.stringify(["Work", null, null]), JSON.stringify(await Promise.all([chosen, other, chosen.withApiKey("gone")]
      .map(t => ApiKeysServiceTests.store(host).readLabelAsync(t)))));
    Assert.areEqual(JSON.stringify([ApiKeyVendor.Anthropic, null, null]), JSON.stringify(await Promise.all([chosen, other, chosen.withApiKey("gone")]
      .map(t => ApiKeysServiceTests.store(host).readVendorAsync(t)))));
    Assert.isNull((await keys.setProviderKeyAsync(new ProviderApiKeySetParams(keyed.id, null))).apiKeyId);
    Assert.isFalse(JSON.stringify((await host.providers.listAsync()).map(t => t.toJson())).includes(ApiKeysServiceTests.value));
    Assert.isFalse(host.log.lines.some(t => t.includes(ApiKeysServiceTests.value)));
  }

  @TestMethod
  public async takesAKeyOfEachVendorAKindListsAndRefusesAKeyOfAnotherVendorAKeyForAKindThatTakesNoneAndAProviderOrKeyThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const openAi = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Home", ApiKeysServiceTests.home));
    const keyed = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));
    const plain = await host.providers.createAsync(new ProviderCreateParams("fake", "Work", null));
    host.registry.register(new FakeProviderAdapter("many", false, false, null, null, false, null, false, false,
      [ApiKeyVendor.Anthropic, ApiKeyVendor.OpenAI]));
    const many = await host.providers.createAsync(new ProviderCreateParams("many", "Work", null));
    const office = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Office", ApiKeysServiceTests.spare));

    Assert.areEqual(JSON.stringify([office.id, openAi.id]), JSON.stringify([
      (await keys.setProviderKeyAsync(new ProviderApiKeySetParams(many.id, office.id))).apiKeyId,
      (await keys.setProviderKeyAsync(new ProviderApiKeySetParams(many.id, openAi.id))).apiKeyId]));
    const refusals = [
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(keyed.id, openAi.id)), ServiceException),
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(plain.id, openAi.id)), ServiceException),
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams("gone", null)), ServiceException),
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(keyed.id, "gone")), ServiceException)
    ];

    Assert.areEqual(JSON.stringify([
      [ErrorCode.InvalidParams, "Fake provider runs on Anthropic API keys, and Home isn't one."],
      [ErrorCode.InvalidParams, "Fake provider doesn't run on an API key TeamRun keeps."],
      [ErrorCode.NotFound, "The provider \"gone\" does not exist."],
      [ErrorCode.NotFound, "There's no API key gone."]
    ]), JSON.stringify(refusals.map(t => [t.info.name, t.info.message])));
  }

  @TestMethod
  public async givesAProviderWithAServerAddressOnlyAModelServersKeyAndOneWithoutAnyOtherListedVendorsKey(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    host.secrets.values.set(ApiKeysServiceTests.spare, "placeholder-server-value");
    host.registry.register(new FakeProviderAdapter("served", false, false, null, null, false, null, false, false,
      [ApiKeyVendor.Anthropic, ApiKeyVendor.ModelServer], true));
    host.registry.register(new FakeProviderAdapter("unserved", false, false, null, null, false, null, false, false, [ApiKeyVendor.OpenAI], true));
    const work = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    const server = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.ModelServer, "Server", ApiKeysServiceTests.spare));
    const home = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Home", ApiKeysServiceTests.home));
    const served = await host.providers.createAsync(new ProviderCreateParams("served", "Ollama", null, "http://127.0.0.1:11434"));
    const plain = await host.providers.createAsync(new ProviderCreateParams("served", "Work", null));
    const unserved = await host.providers.createAsync(new ProviderCreateParams("unserved", "Ollama", null, "http://127.0.0.1:11434"));

    const chosen = await keys.setProviderKeyAsync(new ProviderApiKeySetParams(served.id, server.id));
    const refusals = [
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(served.id, work.id)), ServiceException),
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(plain.id, server.id)), ServiceException),
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(unserved.id, home.id)), ServiceException)
    ];
    const store = ApiKeysServiceTests.store(host);
    const read = [chosen, served.withApiKey(work.id), plain.withApiKey(server.id), plain.withApiKey(work.id)];

    Assert.areEqual(server.id, chosen.apiKeyId);
    Assert.areEqual(JSON.stringify([
      [ErrorCode.InvalidParams, "Fake provider runs on Model server API keys, and Work isn't one."],
      [ErrorCode.InvalidParams, "Fake provider runs on Anthropic API keys, and Server isn't one."],
      [ErrorCode.InvalidParams, "Fake provider doesn't run on an API key TeamRun keeps."]
    ]), JSON.stringify(refusals.map(t => [t.info.name, t.info.message])));
    Assert.areEqual(JSON.stringify(["placeholder-server-value", null, null, ApiKeysServiceTests.value]),
      JSON.stringify(await Promise.all(read.map(t => store.readAsync(t)))));
    Assert.areEqual(JSON.stringify(["Server", null, null, "Work"]), JSON.stringify(await Promise.all(read.map(t => store.readLabelAsync(t)))));
  }

  @TestMethod
  public async removesAKeyItsValueAndItFromTheProvidersOnItAndLogsAValueItCantRemoveByTheKeysName(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const work = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    host.secrets.values.set(ApiKeysServiceTests.home, ApiKeysServiceTests.value);
    const home = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Home", ApiKeysServiceTests.home));
    host.secrets.values.set(ApiKeysServiceTests.spare, ApiKeysServiceTests.value);
    const spare = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Spare", ApiKeysServiceTests.spare));
    const created = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));
    const keyed = await keys.setProviderKeyAsync(new ProviderApiKeySetParams(created.id, work.id));

    await keys.removeAsync(new ApiKeyIdParams(work.id));
    host.secrets.refusal = "The keyring is locked.";
    await keys.removeAsync(new ApiKeyIdParams(home.id));
    host.secrets.refusesWithText = true;
    await keys.removeAsync(new ApiKeyIdParams(spare.id));
    await Promise.resolve();

    Assert.isNull(Listed.at((await host.providers.listAsync()).filter(t => t.id === keyed.id), 0).apiKeyId);
    Assert.areEqual(0, (await keys.listAsync()).length);
    Assert.areEqual(JSON.stringify([ApiKeysServiceTests.work]), JSON.stringify(host.secrets.removed));
    Assert.isTrue(host.log.lines.includes("The value of the API key Home couldn't be removed from the secret store: The keyring is locked."));
    Assert.isTrue(host.log.lines.includes("The value of the API key Spare couldn't be removed from the secret store: The keyring is locked."));
    Assert.areEqual(ErrorCode.NotFound, (await Assert.throwsAsync(() => keys.removeAsync(new ApiKeyIdParams(work.id)), ServiceException)).info.name);
  }

  @TestMethod
  public async keepsAKeyOfAVendorTeamRunNoLongerOffersUnusedLogsItByVendorAndIdOnceAndOnlyRemovesIt(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const work = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    host.secrets.values.set(ApiKeysServiceTests.home, ApiKeysServiceTests.value);
    const old = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Old", ApiKeysServiceTests.home));
    const json = JSON.stringify({ ...old.toJson(), vendor: "Google" });
    await host.context.database.connection.executeAsync(new SqlQuery(Resources.updateApiKey, [json, old.updatedAt, old.id]));
    const provider = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));

    const listed = await keys.listAsync();
    await keys.listAsync();
    const unlogged = await new ApiKeyStore(host.context, host.secrets).readAllAsync();
    const refusals = [
      await Assert.throwsAsync(() => keys.renameAsync(new ApiKeyRenameParams(old.id, "Older")), ServiceException),
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(provider.id, old.id)), ServiceException)
    ];
    await keys.removeAsync(new ApiKeyIdParams(old.id));
    await Promise.resolve();

    Assert.areEqual(JSON.stringify([["Old", null], ["Work", ApiKeyVendor.Anthropic]]), JSON.stringify(listed.map(t => [t.label, t.vendor]).sort()));
    Assert.areEqual(2, unlogged.length);
    Assert.areEqual(JSON.stringify([`The API key ${old.id} is kept but not used: TeamRun no longer offers its vendor Google.`]),
      JSON.stringify(host.log.lines));
    Assert.areEqual(JSON.stringify([
      [ErrorCode.InvalidParams, "TeamRun no longer offers the vendor of Old, so it can only be removed."],
      [ErrorCode.InvalidParams, "Fake provider runs on Anthropic API keys, and Old isn't one."]
    ]), JSON.stringify(refusals.map(t => [t.info.name, t.info.message])));
    Assert.areEqual(JSON.stringify([work.id]), JSON.stringify((await keys.listAsync()).map(t => t.id)));
    Assert.areEqual(JSON.stringify([ApiKeysServiceTests.home]), JSON.stringify(host.secrets.removed));
  }

  @TestMethod
  public async failsToReadAKeyThatIsGoneUnsavedOrUnreadableWithoutItsValue(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const work = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    const unsaved = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Home", ApiKeysServiceTests.home));
    const provider = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));

    const failures = [
      await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey("gone")), ServiceException),
      await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey(unsaved.id)), ServiceException)
    ];
    host.secrets.refusal = "The keyring is locked.";
    failures.push(await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey(work.id)), ServiceException));
    host.secrets.refusesWithText = true;
    failures.push(await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey(work.id)), ServiceException));

    Assert.areEqual(JSON.stringify([
      [ErrorCode.NotFound, "There's no API key gone."],
      [ErrorCode.Unavailable, "The API key Home has no saved value on this computer. Add it again in Settings."],
      [ErrorCode.Unavailable, "The API key Work couldn't be read from the secret store: The keyring is locked."],
      [ErrorCode.Unavailable, "The API key Work couldn't be read from the secret store: The keyring is locked."]
    ]), JSON.stringify(failures.map(t => [t.info.name, t.info.message])));
  }
}

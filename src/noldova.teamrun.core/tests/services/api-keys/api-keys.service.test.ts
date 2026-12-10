/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ApiKeyStore, ApiKeysService } from "@noldova/teamrun.core";
import { ApiKeyCreateParams, ApiKeyIdParams, ApiKeyRenameParams, ApiKeyVendor, ErrorCode, EventName, ProviderApiKeySetParams, ProviderCreateParams,
  ProviderUpdateParams } from "@noldova/teamrun.protocol";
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
    host.registry.register(new FakeProviderAdapter("keyed", false, false, null, null, false, null, false, false, ApiKeyVendor.Anthropic));
    host.secrets.values.set(ApiKeysServiceTests.work, ApiKeysServiceTests.value);
    return new ApiKeysService(host.context, ApiKeysServiceTests.store(host), host.registry, host.providers, host.secrets, host.events, host.log);
  }

  private static store(host: CoreHost): ApiKeyStore {
    return new ApiKeyStore(host.context, host.secrets);
  }

  @TestMethod
  public async addsRenamesAndListsKeysByNameAndVendorAndPublishesEachChange(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);

    const work = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, " Work ", ApiKeysServiceTests.work));
    const home = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Home", ApiKeysServiceTests.home));
    const renamed = await keys.renameAsync(new ApiKeyRenameParams(work.id, "Office"));
    const again = new ApiKeyCreateParams(ApiKeyVendor.Google, "Again", ApiKeysServiceTests.work);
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
  public async givesAProviderTheValueAndLabelOfTheKeyItRunsOnAndNothingToAnother(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const key = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    const keyed = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));
    const other = await host.providers.createAsync(new ProviderCreateParams("keyed", "Home", null));

    const chosen = await keys.setProviderKeyAsync(new ProviderApiKeySetParams(keyed.id, key.id));

    Assert.areEqual(key.id, chosen.apiKeyId);
    Assert.areEqual(ApiKeysServiceTests.value, await ApiKeysServiceTests.store(host).readAsync(chosen, ApiKeyVendor.Anthropic));
    Assert.isNull(await ApiKeysServiceTests.store(host).readAsync(other, ApiKeyVendor.Anthropic));
    Assert.areEqual(JSON.stringify(["Work", null, null]), JSON.stringify(await Promise.all([chosen, other, chosen.withApiKey("gone")]
      .map(t => ApiKeysServiceTests.store(host).readLabelAsync(t)))));
    Assert.isNull((await keys.setProviderKeyAsync(new ProviderApiKeySetParams(keyed.id, null))).apiKeyId);
    Assert.isFalse(JSON.stringify((await host.providers.listAsync()).map(t => t.toJson())).includes(ApiKeysServiceTests.value));
    Assert.isFalse(host.log.lines.some(t => t.includes(ApiKeysServiceTests.value)));
  }

  @TestMethod
  public async refusesAKeyOfAnotherVendorAKeyForAKindThatTakesNoneAndAProviderOrKeyThatIsGone(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const openAi = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.OpenAI, "Home", ApiKeysServiceTests.home));
    const keyed = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));
    const plain = await host.providers.createAsync(new ProviderCreateParams("fake", "Work", null));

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
  public async sendsAModelServerKeyOnlyToAnHttpsAddressOrOneOnThisComputer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    host.registry.register(new FakeProviderAdapter("served", false, false, null, null, false, null, false, false, ApiKeyVendor.Anthropic, true, true));
    host.secrets.values.set(ApiKeysServiceTests.home, ApiKeysServiceTests.value);
    const server = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.ModelServer, "Studio", ApiKeysServiceTests.home));
    const near = await host.providers.createAsync(new ProviderCreateParams("served", "Near", null, "http://localhost:1234"));
    const secure = await host.providers.createAsync(new ProviderCreateParams("served", "Secure", null, "https://models.example.com"));
    const remote = await host.providers.createAsync(new ProviderCreateParams("served", "Remote", null, "http://192.168.1.20:1234"));

    const chosen = [await keys.setProviderKeyAsync(new ProviderApiKeySetParams(near.id, server.id)),
      await keys.setProviderKeyAsync(new ProviderApiKeySetParams(secure.id, server.id))];
    const refused = await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(remote.id, server.id)), ServiceException);
    const moved = await Assert.throwsAsync(() => host.providers.updateAsync(new ProviderUpdateParams(near.id, "Near", near.profileDir, null, null,
      "http://192.168.1.20:1234")), ServiceException);
    const kept = await host.providers.updateAsync(new ProviderUpdateParams(secure.id, "Secure", secure.profileDir, null, null, "http://127.0.0.1:8080"));
    const keyless = await host.providers.updateAsync(new ProviderUpdateParams(remote.id, "Remote", remote.profileDir, null, null, "http://192.168.1.21:1234"));

    Assert.areEqual(JSON.stringify([server.id, server.id]), JSON.stringify(chosen.map(t => t.apiKeyId)));
    const message = "A model server key goes only to an https:// address or one on this computer, so it never crosses the network in the clear; "
      + "use https:// or no key.";
    Assert.areEqual(JSON.stringify([[ErrorCode.InvalidParams, message], [ErrorCode.InvalidParams, message]]),
      JSON.stringify([refused, moved].map(t => [t.info.name, t.info.message])));
    Assert.areEqual(JSON.stringify(["http://localhost:1234", server.id, "http://127.0.0.1:8080", "http://192.168.1.21:1234", null]),
      JSON.stringify([(await host.providers.findAsync(near.id))?.serverAddress, kept.apiKeyId, kept.serverAddress, keyless.serverAddress, keyless.apiKeyId]));
  }

  @TestMethod
  public async givesAProviderWithAServerAddressOnlyAModelServerKeyAndRefusesItForAKindThatSendsNoneToItsServer(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    host.registry.register(new FakeProviderAdapter("served", false, false, null, null, false, null, false, false, ApiKeyVendor.Anthropic, true, true));
    host.registry.register(new FakeProviderAdapter("keyless", false, false, null, null, false, null, false, false, ApiKeyVendor.OpenAI, true));
    host.secrets.values.set(ApiKeysServiceTests.home, ApiKeysServiceTests.value);
    const server = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.ModelServer, "Studio", ApiKeysServiceTests.home));
    const anthropic = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    const served = await host.providers.createAsync(new ProviderCreateParams("served", "Studio", null, "http://127.0.0.1:1234"));
    const keylessServed = await host.providers.createAsync(new ProviderCreateParams("keyless", "Local", null, "http://127.0.0.1:1234"));

    const chosen = await keys.setProviderKeyAsync(new ProviderApiKeySetParams(served.id, server.id));
    const refusals = [
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(served.id, anthropic.id)), ServiceException),
      await Assert.throwsAsync(() => keys.setProviderKeyAsync(new ProviderApiKeySetParams(keylessServed.id, server.id)), ServiceException),
      await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(chosen, ApiKeyVendor.Anthropic), ServiceException)
    ];

    Assert.areEqual(ApiKeysServiceTests.value, await ApiKeysServiceTests.store(host).readAsync(chosen, ApiKeyVendor.ModelServer));
    Assert.areEqual(JSON.stringify([
      [ErrorCode.InvalidParams, "Fake provider runs on model server API keys, and Work isn't one."],
      [ErrorCode.InvalidParams, "Fake provider sends no API key to a model server."],
      [ErrorCode.InvalidParams, "The API key Studio is a model server key, and this provider runs on an Anthropic key. Choose another key for it in Settings."]
    ]), JSON.stringify(refusals.map(t => [t.info.name, t.info.message])));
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
  public async failsToReadAKeyThatIsGoneUnsavedOrUnreadableWithoutItsValue(): Promise<void> {
    await using host = await CoreHost.createAsync();
    const keys = ApiKeysServiceTests.keyed(host);
    const work = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Work", ApiKeysServiceTests.work));
    const unsaved = await keys.createAsync(new ApiKeyCreateParams(ApiKeyVendor.Anthropic, "Home", ApiKeysServiceTests.home));
    const provider = await host.providers.createAsync(new ProviderCreateParams("keyed", "Work", null));

    const failures = [
      await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey("gone"), ApiKeyVendor.Anthropic), ServiceException),
      await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey(unsaved.id), ApiKeyVendor.Anthropic), ServiceException)
    ];
    host.secrets.refusal = "The keyring is locked.";
    failures.push(await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey(work.id), ApiKeyVendor.Anthropic),
      ServiceException));
    host.secrets.refusesWithText = true;
    failures.push(await Assert.throwsAsync(() => ApiKeysServiceTests.store(host).readAsync(provider.withApiKey(work.id), ApiKeyVendor.Anthropic),
      ServiceException));

    Assert.areEqual(JSON.stringify([
      [ErrorCode.NotFound, "There's no API key gone."],
      [ErrorCode.Unavailable, "The API key Home has no saved value on this computer. Add it again in Settings."],
      [ErrorCode.Unavailable, "The API key Work couldn't be read from the secret store: The keyring is locked."],
      [ErrorCode.Unavailable, "The API key Work couldn't be read from the secret store: The keyring is locked."]
    ]), JSON.stringify(failures.map(t => [t.info.name, t.info.message])));
  }
}

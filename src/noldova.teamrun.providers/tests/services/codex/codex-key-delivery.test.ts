/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { AuthStatus, Provider } from "@noldova/teamrun.protocol";
import { CodexKeyDelivery, ProviderStoppedException, Resources, SignInException } from "@noldova/teamrun.providers";

import { HeldSecretWait } from "../../fixtures/held-secret-wait.fixture.js";
import { NamedApiKeys } from "../../fixtures/named-api-keys.fixture.js";

@TestClass
export class CodexKeyDeliveryTests {
  @TestMethod
  public async readsTheKeyAgainFromTheLiveRowRightBeforeTheHandOverAsync(): Promise<void> {
    const keys = new NamedApiKeys();
    const delivery = new CodexKeyDelivery(keys);
    const keyed = CodexKeyDeliveryTests.createProvider().withApiKey("k1");
    const plain = CodexKeyDeliveryTests.createProvider("acc-3");
    const start = delivery.startOf(delivery.ticketOf(keyed), keyed);
    const switched = delivery.startOf(delivery.ticketOf(keyed), keyed);
    const sent: string[] = [];
    const send = (key: string): Promise<void> => {
      sent.push(key);
      return Promise.resolve();
    };

    await delivery.readAsync(start);
    const readsBefore = keys.currentReads;
    await delivery.handOverAsync(start, send);
    await delivery.readAsync(switched);
    keys.changed.add(keyed.id);
    const refused = await Assert.throwsAsync(() => delivery.handOverAsync(switched, send), ProviderStoppedException);
    const unkeyed = await Assert.throwsAsync(() => delivery.handOverAsync(delivery.startOf(delivery.ticketOf(plain), plain), send), SignInException);

    Assert.areEqual(JSON.stringify([1, 4]), JSON.stringify([readsBefore, keys.currentReads]));
    Assert.areEqual(NamedApiKeys.valueOf("k1"), sent.join("|"));
    Assert.areEqual(Resources.codexProviderReleased, refused.message);
    Assert.areEqual(Resources.codexKeyUnreadable, unkeyed.message);
  }

  @TestMethod
  public async readsNoKeyForAStartWithoutOneAsync(): Promise<void> {
    const keys = new NamedApiKeys();
    const delivery = new CodexKeyDelivery(keys);
    const plain = CodexKeyDeliveryTests.createProvider();

    await delivery.readAsync(delivery.startOf(delivery.ticketOf(plain), plain));
    await delivery.readAsync(delivery.startOf(delivery.ticketOf(null), null));

    Assert.areEqual(0, keys.currentReads + keys.plainReads);
    Assert.isFalse(CodexKeyDelivery.isKeyed(null));
    Assert.isFalse(CodexKeyDelivery.isKeyed(plain.withApiKey("k1").withServerAddress("http://127.0.0.1:4000")));
  }

  @TestMethod
  public async refusesAKeyThatCannotBeReadOrAProviderWhoseStoredRowChangedAsync(): Promise<void> {
    const keys = new NamedApiKeys();
    keys.unreadable.add("gone");
    keys.blank.add("blank");
    const changed = CodexKeyDeliveryTests.createProvider("acc-2").withApiKey("k1");
    keys.changed.add(changed.id);
    const delivery = new CodexKeyDelivery(keys);
    const storeless = new CodexKeyDelivery(null);
    const messages: string[] = [];
    const cases: [CodexKeyDelivery, Provider][] = [[delivery, CodexKeyDeliveryTests.createProvider().withApiKey("gone")],
      [delivery, CodexKeyDeliveryTests.createProvider().withApiKey("blank")], [storeless, CodexKeyDeliveryTests.createProvider().withApiKey("k1")],
      [delivery, changed]];
    for (const [owner, provider] of cases)
      messages.push((await Assert.throwsAsync(() => owner.readAsync(owner.startOf(owner.ticketOf(provider), provider)), Error)).message);

    Assert.areEqual([Resources.codexKeyUnreadable, Resources.codexKeyUnreadable, Resources.codexKeyUnreadable, Resources.codexProviderReleased].join("|"),
      messages.join("|"));
  }

  @TestMethod
  public async checksTheStartAgainAfterTheKeyReadAndRightBeforeTheHandOverAsync(): Promise<void> {
    const keys = new NamedApiKeys();
    const keyed = CodexKeyDeliveryTests.createProvider().withApiKey("k1");
    const delivery = new CodexKeyDelivery(keys);
    const held = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => held.promise;
    const releasedStart = delivery.startOf(delivery.ticketOf(keyed), keyed);
    const reading = delivery.readAsync(releasedStart);
    delivery.release(keyed);
    held.resolve();
    const released = await Assert.throwsAsync(() => reading, ProviderStoppedException);
    keys.beforeRead = (): Promise<void> => Promise.resolve();

    const cancelled = new AbortController();
    const withdrawnStart = delivery.startOf(delivery.ticketOf(keyed, cancelled.signal), keyed);
    await delivery.readAsync(withdrawnStart);
    cancelled.abort();
    const sent: string[] = [];
    const withdrawn = await Assert.throwsAsync(() => delivery.handOverAsync(withdrawnStart, t => {
      sent.push(t);
      return Promise.resolve();
    }), ProviderStoppedException);
    const joined = delivery.startOf(delivery.ticketOf(keyed, cancelled.signal), keyed);
    joined.join(delivery.ticketOf(keyed));
    const ended = delivery.startOf(delivery.ticketOf(null), null);
    delivery.checkStart(ended);
    ended.end();

    Assert.areEqual(Resources.codexProviderReleased, released.message);
    Assert.areEqual(Resources.codexStartWithdrawn, withdrawn.message);
    Assert.areEqual(Resources.codexStartWithdrawn, Assert.throws(() => delivery.checkStart(ended), ProviderStoppedException).message);
    Assert.areEqual(0, sent.length);
    Assert.isTrue(joined.isWanted);
  }

  @TestMethod
  public async refusesEveryCheckOnceStoppedAndWaitsForAReadUnderWayAsync(): Promise<void> {
    const keys = new NamedApiKeys();
    const keyed = CodexKeyDeliveryTests.createProvider().withApiKey("k1");
    const delivery = new CodexKeyDelivery(keys);
    const held = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => held.promise;
    const start = delivery.startOf(delivery.ticketOf(keyed), keyed);
    const reading = delivery.readAsync(start).then(() => "read", (error: unknown) => error instanceof Error ? error.message : "unknown");
    let stopped = false;
    const stopping = delivery.stopAsync().then(() => {
      stopped = true;
    });
    await Promise.resolve();
    const stoppedEarly = stopped;
    held.resolve();
    await stopping;

    Assert.isFalse(stoppedEarly);
    Assert.areEqual(Resources.codexShutDown, await reading);
    Assert.areEqual(Resources.codexShutDown, Assert.throws(() => delivery.check(delivery.ticketOf(keyed)), ProviderStoppedException).message);
    Assert.areEqual(Resources.codexProviderDisabled, Assert.throws(() => new CodexKeyDelivery(keys).check(delivery.ticketOf(keyed.withEnabled(false))),
      ProviderStoppedException).message);
  }

  @TestMethod
  public async readsOneProvidersKeyOneStartAtATimeAsync(): Promise<void> {
    const keys = new NamedApiKeys();
    const keyed = CodexKeyDeliveryTests.createProvider().withApiKey("k1");
    const delivery = new CodexKeyDelivery(keys);
    const held = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => held.promise;
    const first = delivery.startOf(delivery.ticketOf(keyed), keyed);
    const second = delivery.startOf(delivery.ticketOf(keyed), keyed);

    const reading = Promise.all([delivery.readAsync(first), delivery.readAsync(second)]);
    await new Promise<void>(resolve => setImmediate(resolve));
    const readsWhileHeld = keys.currentReads;
    keys.beforeRead = (): Promise<void> => Promise.resolve();
    held.resolve();
    await reading;

    Assert.areEqual(1, readsWhileHeld);
    Assert.areEqual(2, keys.currentReads);
  }

  @TestMethod
  public async watchesTheReadForEveryTicketOfAKeyedStartAndForOneThatJoinsWhileItLastsAsync(): Promise<void> {
    const keys = new NamedApiKeys();
    const keyed = CodexKeyDeliveryTests.createProvider().withApiKey("k1");
    const delivery = new CodexKeyDelivery(keys);
    const held = Promise.withResolvers<void>();
    keys.beforeRead = (): Promise<void> => held.promise;
    const first = new HeldSecretWait();
    const joining = new HeldSecretWait();
    const late = new HeldSecretWait();
    const start = delivery.startOf(delivery.ticketOf(keyed, null, first.wait), keyed);

    const reading = delivery.readAsync(start);
    start.join(delivery.ticketOf(keyed, null, joining.wait));
    start.join(delivery.ticketOf(keyed));
    await first.tellAsync();
    await joining.tellAsync();
    held.resolve();
    await reading;
    start.join(delivery.ticketOf(keyed, null, late.wait));

    Assert.areEqual("1 1 0", [first.told.length, joining.told.length, late.pending].join(" "));
    Assert.isNull(delivery.ticketOf(CodexKeyDeliveryTests.createProvider(), null, first.wait).wait);
  }

  private static createProvider(id: string = "acc-1"): Provider {
    return new Provider(id, "codex", "Work", `/profiles/${id}`, AuthStatus.Unknown, null, null, null, null, "2026-09-09T00:00:00.000Z");
  }
}

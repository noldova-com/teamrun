/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import "@noldova/context.core";
import { ChangeOperation } from "@noldova/context.data";
import { SqlQuery } from "@noldova/context.data.sql";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Assert, TestClass, TestData, TestMethod } from "@noldova/context.testing";
import { ChangeEntity, DiskRoom, DiskRoomException, MessagesService, Resources, StoredKeyCleanup, StoredValues } from "@noldova/teamrun.core";
import { ApprovalStatus, MessageContentReadParams, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { FakeKeyHider } from "../fixtures/fake-key-hider.fixture.js";
import { MessageChangeHost } from "../fixtures/message-change-host.fixture.js";
import { RecordingLog } from "../fixtures/recording-log.fixture.js";
import { ShrinkingDiskRoom } from "../fixtures/shrinking-disk-room.fixture.js";
import { StatementTrap } from "../fixtures/statement-trap.fixture.js";

@TestClass
export class StoredKeyCleanupTests {
  private static readonly TIME: string = "2026-12-21T00:00:00.000Z";
  private static readonly KEYS: string = FakeKeyHider.KEYS;
  private static readonly MASK: string = ProtocolResources.maskedText;
  private static readonly LONG: string = "a line of the build output\n".repeat(200);

  @TestMethod
  public async hidesTheKeysInEveryPlaceAndLeavesNoneInTheDatabaseFiles(): Promise<void> {
    const log = new RecordingLog();
    await using host = await MessageChangeHost.createAsync(log, undefined, new FakeKeyHider());
    const long = StoredKeyCleanupTests.messageOf("long", [StoredKeyCleanupTests.keyStepOf(`${StoredKeyCleanupTests.LONG}${StoredKeyCleanupTests.KEYS}`)]);
    const plain = StoredKeyCleanupTests.messageOf("plain", [StoredKeyCleanupTests.keyStepOf("ok")]);
    await StoredKeyCleanupTests.storeAsync(host, "long", 1, long);
    await host.saveAsync("plain", 2, plain);
    await host.saveAsync("open", 3, MessageChangeHost.jsonOf("open"));
    await host.connection.executeAsync(new SqlQuery("UPDATE messages SET status = ? WHERE id = 'open'", [MessageStatus.Running]));
    await host.waitAsync("open", 1, JSON.stringify(StoredKeyCleanupTests.keyStepOf("ok")));
    await StoredKeyCleanupTests.askAsync(host, "ended", ApprovalStatus.Approved);
    await host.copyAsync("plain", undefined, plain);
    await host.context.database.changeFeed.appendAsync(ChangeEntity.Approval, "ended", ChangeOperation.Insert, StoredKeyCleanupTests.requestOf("ended"));
    await StoredKeyCleanupTests.oweAsync(host);
    Assert.isTrue(host.holdsText(StoredKeyCleanupTests.KEYS));

    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();

    const whole = await StoredKeyCleanupTests.readWholeAsync(host);
    Assert.areEqual([long, plain].map(t => StoredKeyCleanupTests.hidden(t)).join("\n"), whole.slice(0, 2).join("\n"));
    Assert.isTrue(StoredValues.isStored((await host.readMessagesAsync())[0] ?? String.empty));
    Assert.areEqual([JSON.stringify(StoredKeyCleanupTests.keyStepOf("ok")), StoredKeyCleanupTests.requestOf("ended")].map(t => StoredKeyCleanupTests.hidden(t)).join("\n"),
      (await StoredKeyCleanupTests.readAsync(host, "SELECT json FROM openReplySteps UNION ALL SELECT json FROM approvals")).join("\n"));
    Assert.areEqual([plain, StoredKeyCleanupTests.requestOf("ended")].map(t => StoredKeyCleanupTests.hidden(t)).join("\n"),
      (await StoredKeyCleanupTests.readAsync(host, "SELECT payload AS json FROM __changes ORDER BY sequence")).join("\n"));
    Assert.areEqual(String.empty, await host.readOwedAsync());
    Assert.isTrue(log.lines.includes(Resources.formatStoredKeysHidden(6)), log.lines.join("|"));
    Assert.isFalse(host.holdsText(StoredKeyCleanupTests.KEYS));
  }

  @TestMethod
  public async keepsAMessagesTimeOfChangeAndItsWholeLengthRight(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const json = StoredKeyCleanupTests.messageOf("m1", [StoredKeyCleanupTests.keyStepOf(StoredKeyCleanupTests.LONG)]);
    await StoredKeyCleanupTests.storeAsync(host, "m1", 1, json);
    const times = await StoredKeyCleanupTests.readAsync(host, "SELECT updatedAt AS json FROM messages");
    await StoredKeyCleanupTests.oweAsync(host);

    await StoredKeyCleanupTests.cleanupOf(host).runAsync(new AbortController().signal);

    Assert.areEqual(times.join("\n"), (await StoredKeyCleanupTests.readAsync(host, "SELECT updatedAt AS json FROM messages")).join("\n"));
    Assert.areEqual(String(Buffer.byteLength(StoredKeyCleanupTests.hidden(json))),
      (await StoredKeyCleanupTests.readAsync(host, "SELECT CAST(storedLength AS TEXT) AS json FROM messages")).join("\n"));
  }

  @TestMethod
  public async keepsAValueForTheMessageThatSharesItWithoutTypedKeys(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const output = `${StoredKeyCleanupTests.LONG}${StoredKeyCleanupTests.KEYS}`;
    const typed = StoredKeyCleanupTests.messageOf("typed", [StoredKeyCleanupTests.keyStepOf(output)]);
    const other = StoredKeyCleanupTests.messageOf("other", [StoredKeyCleanupTests.stepOf({ output })]);
    await StoredKeyCleanupTests.storeAsync(host, "typed", 1, typed);
    await StoredKeyCleanupTests.storeAsync(host, "other", 2, other);
    const before = (await host.readMessagesAsync())[1];
    await StoredKeyCleanupTests.oweAsync(host);

    await StoredKeyCleanupTests.cleanupOf(host).runAsync(new AbortController().signal);

    Assert.areEqual([StoredKeyCleanupTests.hidden(typed), other].join("\n"), (await StoredKeyCleanupTests.readWholeAsync(host)).join("\n"));
    Assert.areEqual(before, (await host.readMessagesAsync())[1]);
    Assert.areEqual(2, (await StoredKeyCleanupTests.readAsync(host, "SELECT hash AS json FROM messageContents")).length);
    Assert.areEqual(2, (await StoredKeyCleanupTests.readAsync(host, "SELECT messageId AS json FROM messageContentUses")).length);
  }

  @TestMethod
  public async hidesTheKeysBesideAStepWhoseValueIsLostAndKeepsThatStepAsItIsStored(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const json = StoredKeyCleanupTests.messageOf("m1", [StoredKeyCleanupTests.keyStepOf("ok"),
      StoredKeyCleanupTests.keyStepOf(`lost ${StoredKeyCleanupTests.LONG}`), StoredKeyCleanupTests.keyStepOf(`kept ${StoredKeyCleanupTests.LONG}`)]);
    await StoredKeyCleanupTests.storeAsync(host, "m1", 1, json);
    await host.connection.executeAsync(new SqlQuery("DELETE FROM messageContents WHERE id = (SELECT min(id) FROM messageContents)"));
    const before = await StoredKeyCleanupTests.readStepsAsync(host);
    await StoredKeyCleanupTests.oweAsync(host);
    const cleanup = StoredKeyCleanupTests.cleanupOf(host);

    await cleanup.runAsync(new AbortController().signal);

    const after = await StoredKeyCleanupTests.readStepsAsync(host);
    const lost = before.findIndex(t => t.includes("lost "));
    Assert.areEqual(before[lost], after[lost]);
    Assert.areEqual(String([0, 1, 2].filter(t => t !== lost)), String([0, 1, 2].filter(t => !(after[t] ?? String.empty).includes(StoredKeyCleanupTests.KEYS))));
    const [whole] = await StoredKeyCleanupTests.readWholeAsync(host);
    Assert.isTrue(whole?.includes(`kept ${StoredKeyCleanupTests.LONG}`.slice(0, 20)) === true);
    Assert.areEqual(1, cleanup.changedCount);
    Assert.areEqual(0, cleanup.keptCount);
  }

  @TestMethod
  @TestData("lost one of its values")
  @TestData("lost its list of values")
  @TestData("was changed")
  public async keepsADamagedStepsJsonUsesAndValues(damage: string): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const lists = { output: `first ${StoredKeyCleanupTests.LONG}`, second: `second ${StoredKeyCleanupTests.LONG}`, keys: StoredKeyCleanupTests.KEYS };
    await StoredKeyCleanupTests.storeAsync(host, "m1", 1, StoredKeyCleanupTests.messageOf("m1",
      [StoredKeyCleanupTests.keyStepOf(`typed ${StoredKeyCleanupTests.KEYS} ${StoredKeyCleanupTests.LONG}`), StoredKeyCleanupTests.stepOf(lists)]));
    const stored = (await host.readMessagesAsync())[0] ?? String.empty;
    if (damage === "lost one of its values")
      await host.connection.executeAsync(new SqlQuery("DELETE FROM messageContents WHERE hash = json_extract(?, '$.details[1].storedValues[0].content')", [stored]));
    else
      await host.connection.executeAsync(new SqlQuery(damage === "was changed" ? "UPDATE messages SET json = json_set(json, '$.details[1].text', 'Changed')"
        : "UPDATE messages SET json = json_remove(json, '$.details[1].storedValues')"));
    const steps = await StoredKeyCleanupTests.readStepsAsync(host);
    const [typed] = await StoredKeyCleanupTests.readAsync(host, "SELECT json_extract(json, '$.details[0].storedValues[0].content') AS json FROM messages");
    const uses = "SELECT contentId || ' ' || coalesce(hash, 'gone') || ' ' || coalesce(hex(data), '') AS json "
      + "FROM messageContentUses LEFT JOIN messageContents ON id = contentId ORDER BY contentId";
    const before = (await StoredKeyCleanupTests.readAsync(host, uses))
      .filter(t => !t.includes(typed ?? "none"));
    await StoredKeyCleanupTests.oweAsync(host);

    await StoredKeyCleanupTests.cleanupOf(host).runAsync(new AbortController().signal);

    const after = await StoredKeyCleanupTests.readStepsAsync(host);
    const now = await StoredKeyCleanupTests.readAsync(host, uses);
    Assert.areEqual(steps[1], after[1]);
    Assert.areEqual(2, before.length);
    Assert.areEqual(before.join("\n"), now.filter(t => before.includes(t)).join("\n"));
    Assert.areEqual(3, now.length);
    Assert.isFalse((after[0] ?? StoredKeyCleanupTests.KEYS).includes(StoredKeyCleanupTests.KEYS));
    Assert.isFalse(now.some(t => t.includes(typed ?? String.empty)));
  }

  @TestMethod
  @TestData(true)
  @TestData(false)
  public async hidesTheKeysBesideAStepThatHasNoKind(isStored: boolean): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const broken = { sequence: 1, text: "Sent keys", payload: { keys: StoredKeyCleanupTests.KEYS } };
    const json = StoredKeyCleanupTests.messageOf("m1", [StoredKeyCleanupTests.keyStepOf(isStored ? StoredKeyCleanupTests.LONG : "ok"), broken]);
    await (isStored ? StoredKeyCleanupTests.storeAsync(host, "m1", 1, json) : host.saveAsync("m1", 1, json));
    await StoredKeyCleanupTests.oweAsync(host);

    await StoredKeyCleanupTests.cleanupOf(host).runAsync(new AbortController().signal);

    const steps = await StoredKeyCleanupTests.readStepsAsync(host);
    Assert.areEqual(JSON.stringify(broken), steps[1]);
    Assert.isFalse((steps[0] ?? StoredKeyCleanupTests.KEYS).includes(StoredKeyCleanupTests.KEYS));
  }

  @TestMethod
  @TestData("that isn't JSON", `{"id":"m1","details":[{"keys":"terminal ${FakeKeyHider.KEYS}`, false)
  @TestData("that JavaScript would write another way", null, false)
  @TestData("whose other text would change", null, true)
  public async leavesAndCountsAMessage(_: string, text: string | null, spoils: boolean): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const json = StoredKeyCleanupTests.messageOf("m1", [StoredKeyCleanupTests.keyStepOf("ok")]);
    const stored = text ?? (spoils ? json : json.replace("\"sequence\":0", "\"sequence\":0.0"));
    await host.saveAsync("m1", 1, stored);
    await StoredKeyCleanupTests.oweAsync(host);
    const cleanup = StoredKeyCleanupTests.cleanupOf(host, new FakeKeyHider(spoils));

    Assert.isTrue(await cleanup.runAsync(new AbortController().signal));

    Assert.areEqual(stored, (await host.readMessagesAsync()).join("\n"));
    Assert.areEqual(1, cleanup.keptCount);
    Assert.areEqual(0, cleanup.changedCount);
    Assert.areEqual(String.empty, await host.readOwedAsync());
  }

  @TestMethod
  public async leavesARequestThatStillWaitsAndItsCopies(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    await host.saveAsync("m1", 1);
    await StoredKeyCleanupTests.askAsync(host, "waiting", ApprovalStatus.Pending);
    await host.context.database.changeFeed.appendAsync(ChangeEntity.Approval, "waiting", ChangeOperation.Insert, StoredKeyCleanupTests.requestOf("waiting"));
    await StoredKeyCleanupTests.oweAsync(host);

    await StoredKeyCleanupTests.cleanupOf(host).runAsync(new AbortController().signal);

    Assert.areEqual([0, 0].map(() => StoredKeyCleanupTests.requestOf("waiting")).join("\n"),
      (await StoredKeyCleanupTests.readAsync(host, "SELECT json FROM approvals UNION ALL SELECT payload AS json FROM __changes")).join("\n"));
  }

  @TestMethod
  public async givesAReaderThatHoldsALongTextTheHiddenOne(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const output = `${StoredKeyCleanupTests.KEYS} ${"x".repeat(ProtocolResources.contentRangeLength * 2)}`;
    await StoredKeyCleanupTests.storeAsync(host, "m1", 1, StoredKeyCleanupTests.messageOf("m1", [StoredKeyCleanupTests.keyStepOf(output)]));
    await StoredKeyCleanupTests.oweAsync(host);
    const messages = new MessagesService(host.context);
    const params = new MessageContentReadParams("m1", 0, "$.\"payload\".\"output\"", 0);
    const before = await messages.readContentAsync(params);

    await StoredKeyCleanupTests.cleanupOf(host).runAsync(new AbortController().signal);

    Assert.isTrue(before.text.startsWith(StoredKeyCleanupTests.KEYS));
    Assert.isTrue((await messages.readContentAsync(params)).text.startsWith(StoredKeyCleanupTests.MASK));
  }

  @TestMethod
  public async carriesOnAtTheNextStartFromWhereItStopped(): Promise<void> {
    await using host = await MessageChangeHost.createAsync(null, undefined, new FakeKeyHider());
    const count = Resources.indexStepRows + 2;
    const all = Array.from({ length: count }, (_, i) => StoredKeyCleanupTests.messageOf(`m${i}`, [StoredKeyCleanupTests.keyStepOf(`${i}`)]));
    for (const [i, json] of all.entries())
      await host.saveAsync(`m${i}`, i, json);
    await StoredKeyCleanupTests.oweAsync(host);
    const stop = new AbortController();
    let isDone = true;
    {
      using _ = new StatementTrap(host.connection, t => {
        if (t.text === Resources.compactMessage)
          stop.abort();
        return t;
      });
      isDone = await StoredKeyCleanupTests.cleanupOf(host).runAsync(stop.signal);
    }

    await using next = await host.openCopyAsync();
    const between = (await next.readMessagesAsync()).filter(t => t.includes(StoredKeyCleanupTests.KEYS)).length;
    next.context.reclaimOwedSpace();
    await next.context.whenReclaimedAsync();

    Assert.isFalse(isDone);
    Assert.isTrue(between > 0 && between < count, String(between));
    Assert.areEqual(all.map(t => StoredKeyCleanupTests.hidden(t)).join("\n"), (await next.readMessagesAsync()).join("\n"));
    Assert.areEqual(String.empty, await next.readOwedAsync());
    Assert.isFalse(next.holdsText(StoredKeyCleanupTests.KEYS));
  }

  @TestMethod
  public async staysOwedWhileTheDiskIsNearlyFull(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const json = StoredKeyCleanupTests.messageOf("m1", [StoredKeyCleanupTests.keyStepOf("ok")]);
    await host.saveAsync("m1", 1, json);
    await StoredKeyCleanupTests.oweAsync(host);
    const cleanup = new StoredKeyCleanup(host.connection, host.context.messageTable, new FakeKeyHider(), new ShrinkingDiskRoom(host.context.dataDirectory, 0));

    await Assert.throwsAsync(() => cleanup.runAsync(new AbortController().signal), DiskRoomException);

    Assert.areEqual(json, (await host.readMessagesAsync()).join("\n"));
    Assert.areEqual(Resources.storedKeyPlaces.map(t => t.work).toSorted().join(), await host.readOwedAsync());
  }

  @TestMethod
  public async staysOwedWithoutAHider(): Promise<void> {
    await using host = await MessageChangeHost.createAsync();
    const json = StoredKeyCleanupTests.messageOf("m1", [StoredKeyCleanupTests.keyStepOf("ok")]);
    await host.saveAsync("m1", 1, json);
    await StoredKeyCleanupTests.oweAsync(host);

    host.context.reclaimOwedSpace();
    await host.context.whenReclaimedAsync();

    Assert.areEqual(json, (await host.readMessagesAsync()).join("\n"));
    Assert.areEqual(Resources.storedKeyPlaces.map(t => t.work).toSorted().join(), await host.readOwedAsync());
  }

  private static cleanupOf(host: MessageChangeHost, hider: FakeKeyHider = new FakeKeyHider()): StoredKeyCleanup {
    return new StoredKeyCleanup(host.connection, host.context.messageTable, hider, new DiskRoom(host.context.dataDirectory));
  }

  private static hidden(json: string): string {
    return json.replaceAll(StoredKeyCleanupTests.KEYS, StoredKeyCleanupTests.MASK);
  }

  private static stepOf(payload: JsonObject): JsonObject {
    return { sequence: 0, kind: "Command", text: "Sent keys to a terminal", payload, createdAt: StoredKeyCleanupTests.TIME };
  }

  private static keyStepOf(output: string): JsonObject {
    return StoredKeyCleanupTests.stepOf({ keys: StoredKeyCleanupTests.KEYS, output });
  }

  private static messageOf(id: string, steps: readonly JsonObject[]): string {
    const message: JsonObject = JSON.parse(MessageChangeHost.jsonOf(id));
    return JSON.stringify({ ...message, [ProtocolResources.detailsField]: steps.map((t, sequence) => ({ ...t, sequence })) });
  }

  private static requestOf(id: string): string {
    return JSON.stringify({ id, summary: `terminal ${StoredKeyCleanupTests.KEYS}`, payload: { keys: StoredKeyCleanupTests.KEYS } });
  }

  private static async askAsync(host: MessageChangeHost, id: string, status: ApprovalStatus): Promise<void> {
    await host.connection.executeAsync(new SqlQuery(
      "INSERT INTO approvals (id, messageId, chatId, status, json, createdAt, updatedAt) SELECT ?, id, 'c1', ?, ?, ?, ? FROM messages ORDER BY sequence LIMIT 1",
      [id, status, StoredKeyCleanupTests.requestOf(id), StoredKeyCleanupTests.TIME, StoredKeyCleanupTests.TIME]));
  }

  private static async storeAsync(host: MessageChangeHost, id: string, sequence: number, json: string): Promise<void> {
    await host.saveAsync(id, sequence, json);
    await host.connection.runInTransactionAsync(async t => {
      const compact = await new StoredValues().compactAsync(id, json, t);
      await t.executeAsync(new SqlQuery(Resources.compactMessage, [compact.json, compact.storedLength, id]));
    });
  }

  private static async oweAsync(host: MessageChangeHost): Promise<void> {
    await host.connection.executeAsync(new SqlQuery(Resources.oweStoredKeys));
  }

  private static async readAsync(host: MessageChangeHost, statement: string): Promise<readonly string[]> {
    return (await host.connection.queryAsync(new SqlQuery(statement))).map(t => t.readString(Resources.jsonColumn));
  }

  private static async readStepsAsync(host: MessageChangeHost): Promise<readonly string[]> {
    const [json] = await host.readMessagesAsync();
    const message: JsonObject = JSON.parse(json ?? "{}");
    const steps: JsonValue = message[ProtocolResources.detailsField] ?? null;
    return Array.isArray(steps) ? steps.map(t => JSON.stringify(t)) : [];
  }

  private static async readWholeAsync(host: MessageChangeHost): Promise<readonly string[]> {
    const records = await host.connection.queryAsync(new SqlQuery("SELECT json FROM messages ORDER BY sequence"));
    const whole = await host.connection.runInTransactionAsync(t => new StoredValues().expandAsync(records, t));
    return whole.map(t => t.readString(Resources.jsonColumn));
  }
}

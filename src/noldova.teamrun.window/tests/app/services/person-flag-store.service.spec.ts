/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { ChatIdParams, ChatRewoundPayload, EventName, MethodName, type PersonFlag, PersonFlagIdParams, PersonFlagList } from "@noldova/teamrun.protocol";

import { PersonFlagStoreService } from "../../../src/app/services/person-flag-store.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { NotedTab } from "../../fixtures/noted-tab.fixture";
import { Required } from "../../fixtures/required.fixture";
import { ResyncCase } from "../../fixtures/resync-case.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SampleFlags } from "../../fixtures/sample-flags.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("PersonFlagStoreService", () => {
  const branch = SampleFlags.of("f1", "Which branch should I release from?");
  const price = SampleFlags.of("f2", "The price page needs your words.", "bob");
  const other = SampleFlags.of("f3", "Two tests are slow.", "alice", "c2");
  let context: FakeWindowPartContext;

  const ids = (flags: readonly PersonFlag[]): readonly string[] => flags.map(t => t.id);
  const edit = (store: PersonFlagStoreService, chatId: string, text: string): void => {
    const texts: unknown = Reflect.get(store, "texts");
    const before: unknown = texts instanceof Map ? texts.get(chatId) : undefined;
    store.dropRemoved(chatId, typeof before === "string" ? before : text, text);
  };
  const listen = async (...flags: readonly PersonFlag[]): Promise<PersonFlagStoreService> => {
    SampleFlags.listIn(context, ...flags);
    const store = PersonFlagStoreService.of(context);
    await Wait.until(() => expect(ids(store.flags())).toEqual(ids(flags)));
    return store;
  };

  beforeEach(() => {
    context = SampleData.createContext();
  });

  afterEach(() => PersonFlagStoreService.release(context));

  it("is one store per window part, which stops listening once released", async () => {
    const store = await listen(branch);

    expect(PersonFlagStoreService.of(context)).toBe(store);
    PersonFlagStoreService.release(context);
    PersonFlagStoreService.release(context);
    SampleFlags.emitIn(context, "c1");

    expect([ids(store.flags()), context.events]).toEqual([["f1"], []]);
    expect(PersonFlagStoreService.of(context)).not.toBe(store);
  });

  it("takes as answered the flags whose quotes are still in the text, telling equal lines apart, until a message takes them", async () => {
    const same = SampleFlags.of("f4", branch.line, "bob");
    const quote = `> ${branch.line}`;
    const store = await listen(branch, same, other);
    const first = [store.answer(branch, ""), store.answer(branch, quote), ids(store.answeredIn("c1", quote)), ids(store.answeredIn("c1", quote))];
    const taken = ids(store.takeAnswered("c1", quote));
    const forgotten = ids(store.answeredIn("c1", quote));
    const both = [store.answer(branch, ""), store.answer(same, quote), store.answer(other, ""), ids(store.answeredIn("c1", `${quote}\n${quote}`)),
      ids(store.answeredIn("c1", quote))];
    const pair = ids(store.takeAnswered("c1", `${quote}\n${quote}`));
    const again = [store.answer(branch, ""), store.answer(branch, "My own words"), ids(store.answeredIn("c1", quote))];

    expect([first, taken, forgotten, both, pair, again, ids(store.answeredIn("c2", `> ${other.line}`))])
      .toEqual([[true, false, ["f1"], ["f1"]], ["f1"], [], [true, true, true, ["f1", "f4"], []], ["f1", "f4"], [true, true, ["f1"]], ["f3"]]);
  });

  it("takes up again the chat's flags a waiting message answers, beside those of the draft, each once, and leaves out an ended one", async () => {
    const price = SampleFlags.of("f5", "Which price?");
    const store = await listen(branch, price, other);
    store.answer(branch, "");

    store.answerAgain("c1", ["f5", "f3", "gone"]);
    store.answerAgain("c1", ["f5"]);

    expect(ids(store.answeredIn("c1", `> ${branch.line}\n> ${price.line}\n> ${other.line}`))).toEqual(["f1", "f5"]);
  });

  it("restores for a saved draft, once the flags are read, only its open ones whose quotes the text holds, as often as their lines come", async () => {
    const same = SampleFlags.of("f4", branch.line, "bob");
    const quote = `> ${branch.line}`;
    SampleFlags.listIn(context, branch, same, other);
    const store = PersonFlagStoreService.of(context);
    await store.firstRead;
    const read = ids(store.flags());

    store.restoreAnswered("c1", ["f1", "f4", "f3", "gone"], quote);
    const one = ids(store.answeredIn("c1", quote));
    store.restoreAnswered("c1", ["f1"], "no quote");
    store.restoreAnswered("c1", ["f1", "f4"], `${quote}\n${quote}`);
    const both = ids(store.answeredIn("c1", `${quote}\n${quote}`));
    store.restoreAnswered("c2", ["f3"], "no quote");

    expect([read, one, both, ids(store.answeredIn("c2", `> ${other.line}`))]).toEqual([["f1", "f4", "f3"], ["f1"], ["f1", "f4"], []]);
  });

  it("ends its first read also when the flags can't be read", async () => {
    context.fail(MethodName.PersonFlagList, "Busy.");
    const store = PersonFlagStoreService.of(context);

    await store.firstRead;

    expect(store.flags()).toEqual([]);
  });

  it("answers with a shown draft only the flags that draft names, not those it answered here before, though the quote is the same", async () => {
    const same = SampleFlags.of("f4", branch.line, "bob");
    const quote = `> ${branch.line}`;
    const store = await listen(branch, same);
    const shown = (ids: readonly string[]): readonly string[] => {
      store.restoreAnswered("c1", ids, quote);
      return store.answeredIdsIn("c1", quote);
    };

    expect([shown(["f1"]), shown([]), shown(["f4"]), shown(["f1"])]).toEqual([["f1"], [], ["f4"], ["f1"]]);
  });

  it("keeps the flags a draft names while none could be read, and once a read succeeds takes up those whose quotes the text still holds", async () => {
    const [quote, kept] = [`> ${branch.line}`, `> ${price.line}`];
    const both = `${quote}\n${kept}`;
    const after = async (recover: (store: PersonFlagStoreService) => Promise<void>, ...texts: readonly string[]): Promise<readonly unknown[]> => {
      PersonFlagStoreService.release(context);
      context.fail(MethodName.PersonFlagList, "Busy.");
      const store = PersonFlagStoreService.of(context);
      await store.firstRead;
      store.restoreAnswered("c1", ["f1", "f2"], both);
      for (const [index, text] of texts.entries())
        store.dropRemoved("c1", texts[index - 1] ?? both, text);
      const before = [store.isUnverified("c1"), store.answeredIdsIn("c1", texts.at(-1) ?? both)];
      SampleFlags.listIn(context, branch, price, other);
      await recover(store);
      return [...before, store.isUnverified("c1"), store.answeredIdsIn("c1", both)];
    };
    const read = (store: PersonFlagStoreService): Promise<void> => store.verify();
    const tell = async (): Promise<void> => SampleFlags.emitIn(context, "c1", branch, price);

    expect(await after(read)).toEqual([true, ["f1", "f2"], false, ["f1", "f2"]]);
    expect(await after(tell)).toEqual([true, ["f1", "f2"], false, ["f1", "f2"]]);
    expect(await after(read, kept)).toEqual([true, ["f1", "f2"], false, ["f2"]]);
    expect(await after(read, "", both)).toEqual([false, [], false, []]);
    expect(await after(async () => SampleFlags.emitIn(context, "c2", other))).toEqual([true, ["f1", "f2"], true, ["f1", "f2"]]);
  });

  it("takes up a draft's flag it was told of while the list can't be read, and keeps its other one until it is known", async () => {
    const both = `> ${branch.line}\n> ${price.line}`;
    context.fail(MethodName.PersonFlagList, "Busy.");
    const store = PersonFlagStoreService.of(context);
    await store.firstRead;
    SampleFlags.emitIn(context, "c1", branch);

    store.restoreAnswered("c1", ["f1", "f2"], both);
    const told = [ids(store.answeredIn("c1", both)), store.answeredIdsIn("c1", both), store.isUnverified("c1")];
    SampleFlags.emitIn(context, "c1", branch, price);

    expect([told, ids(store.answeredIn("c1", both)), store.isUnverified("c1")]).toEqual([[["f1"], ["f1", "f2"], true], ["f1", "f2"], false]);
  });

  it("drops only the answered flags whose quotes an edit took out of its own text", async () => {
    const second = SampleFlags.of("f5", "Which price?");
    const [quote, kept] = [`> ${branch.line}`, `> ${second.line}`];
    const store = await listen(branch, second);
    store.answer(branch, "");
    store.answer(second, "");

    store.dropRemoved("c1", "", "typed");
    store.dropRemoved("c1", quote, `${quote}\nmore`);
    const whole = ids(store.answeredIn("c1", `${quote}\n${kept}`));
    store.dropRemoved("c1", quote, "");

    expect([whole, ids(store.answeredIn("c1", `${quote}\n${kept}`))]).toEqual([["f1", "f5"], ["f5"]]);
  });

  it("drops an answered flag once its quote leaves the chat's text, though the same quote comes back, and leaves other chats alone", async () => {
    const second = SampleFlags.of("f5", "Which price?");
    const [quote, kept] = [`> ${branch.line}`, `> ${second.line}`];
    const store = await listen(branch, second, other);
    store.answer(branch, "");
    store.answer(second, quote);
    store.answer(other, "");

    edit(store, "c1", `${quote}\n${kept}`);
    const whole = ids(store.answeredIn("c1", `${quote}\n${kept}`));
    edit(store, "c1", kept);

    expect([whole, ids(store.answeredIn("c1", `${quote}\n${kept}`)), ids(store.answeredIn("c2", `> ${other.line}`))])
      .toEqual([["f1", "f5"], ["f5"], ["f3"]]);
  });

  it("takes up again the open flags whose quotes an undo or redo brings back, telling equal lines apart, and none after a send", async () => {
    const same = SampleFlags.of("f4", branch.line, "bob");
    const [quote, kept] = [`> ${branch.line}`, `> ${price.line}`];
    const store = await listen(branch, same, price);
    const idsIn = (text: string): readonly string[] => {
      store.takeUp("c1", text);
      return ids(store.answeredIn("c1", text));
    };
    const untouched = idsIn(quote);
    store.answer(branch, "");
    const [gone, back] = [idsIn(""), idsIn(quote)];
    store.answer(same, quote);
    store.answer(price, `${quote}\n${quote}`);
    const all = `${quote}\n${quote}\n${kept}`;
    const several = [idsIn(all), idsIn(kept), idsIn(`${quote}\n${kept}`), idsIn(all)];
    edit(store, "c1", "");
    SampleFlags.emitIn(context, "c1", price);
    const ended = idsIn(all);
    edit(store, "c1", "");
    store.forgetAnswered("c1");

    expect([untouched, gone, back, several, ended, idsIn(all)])
      .toEqual([[], [], ["f1"], [["f1", "f4", "f2"], ["f2"], ["f2", "f1"], ["f2", "f1", "f4"]], ["f2"], []]);
  });

  it("takes up again no flag whose quote was pasted by hand when another edit is undone, whether the edit is told before or with the undo", async () => {
    const quote = `> ${branch.line}`;
    const store = await listen(branch);
    const after = (...texts: readonly string[]): readonly string[] => {
      store.forgetAnswered("c1");
      store.answer(branch, "");
      for (const text of texts)
        edit(store, "c1", text);
      store.takeUp("c1", quote);
      return ids(store.answeredIn("c1", quote));
    };

    store.takeUp("c9", "");
    expect([after(quote, "", quote, `More\n${quote}`), after(quote, "", quote, `More\n${quote}`, quote), after(quote, ""), after(quote, "", quote)])
      .toEqual([[], [], ["f1"], ["f1"]]);
    expect(store.answeredIn("c9", quote)).toEqual([]);
  });

  it("keeps no draft of a chat where no flag is answered, and lets go of one once it's sent or the chat's flags have ended", async () => {
    const quote = `> ${branch.line}`;
    const store = await listen(branch, price, other);
    const kept = (): unknown => {
      const texts: unknown = Reflect.get(store, "texts");
      return texts instanceof Map ? [...texts.keys()] : texts;
    };
    edit(store, "c1", "A long draft");
    store.takeUp("c2", "Another long draft");
    const untracked = kept();
    store.answer(branch, "");
    edit(store, "c1", quote);
    store.answer(other, "");
    const tracked = kept();
    store.forgetAnswered("c1");
    const sent = kept();
    store.answer(branch, "");
    edit(store, "c1", quote);
    SampleFlags.emitIn(context, "c1", price);
    const open = [kept(), ids(store.answeredIn("c1", quote))];
    SampleFlags.emitIn(context, "c1");
    await store.endAsync(other);

    expect([untracked, tracked, sent, open, kept(), ids(store.answeredIn("c1", quote))])
      .toEqual([[], ["c1", "c2"], ["c2"], [["c2", "c1"], ["f1"]], [], []]);
  });

  it("gives a teammate's flags over all chats and a chat's flags of all teammates, and none without a chat", async () => {
    const store = await listen(branch, price, other);

    expect([store.ofTeammate("alice"), store.ofTeammate("bob"), store.ofTeammate("carol"), store.ofChat("c1"), store.ofChat("c2"), store.ofChat(null)].map(ids))
      .toEqual([["f1", "f3"], ["f2"], [], ["f1", "f2"], ["f3"], []]);
  });

  it("gives the flags a chat's teammates have in other chats, not those of teammates outside it, of the default teammate or without a chat", async () => {
    const nobodys = SampleFlags.of("f5", "The default teammate asks.", null, "c2");
    const store = await listen(branch, price, other, nobodys, SampleFlags.of("f6", "Bob asks.", "bob", "c3"));

    expect([store.elsewhereOf("c1", ["alice", "bob"]), store.elsewhereOf("c1", ["alice"]), store.elsewhereOf("c2", ["alice"]),
      store.elsewhereOf("c1", []), store.elsewhereOf(null, ["alice", "bob"])].map(ids)).toEqual([["f3", "f6"], ["f3"], ["f1"], [], []]);
  });

  it("drops a flag from the other chats' as soon as it ends there", async () => {
    const store = await listen(branch, other);
    const open = ids(store.elsewhereOf("c1", ["alice"]));

    SampleFlags.emitIn(context, "c2");

    expect([open, ids(store.elsewhereOf("c1", ["alice"]))]).toEqual([["f3"], []]);
  });

  it("keeps the newest flag last over all chats, whichever chat changed last", async () => {
    const first = SampleFlags.at("2026-09-10T08:00:00.000Z", "f7");
    const store = await listen(first, SampleFlags.at("2026-09-10T09:00:00.000Z", "f8"), SampleFlags.at("2026-09-10T10:00:00.000Z", "f9", "alice", "c2"));

    SampleFlags.emitIn(context, "c1", first);

    expect([ids(store.flags()), ids(store.ofTeammate("alice"))]).toEqual([["f7", "f9"], ["f7", "f9"]]);
  });

  it("takes a chat's flags as each event lists them, and leaves the other chats' alone", async () => {
    const store = await listen(branch, other);

    SampleFlags.emitIn(context, "c1", branch, price);
    const added = ids(store.flags());
    SampleFlags.emitIn(context, "c1");

    expect([added, ids(store.flags())]).toEqual([["f1", "f3", "f2"], ["f3"]]);
  });

  it("keeps flags raised at the same moment in the order they came when one of them ends, whichever chat it was in", async () => {
    const [first, second, ended] = [SampleFlags.of("f7", "First"), SampleFlags.of("f8", "Second", "alice", "c2"), SampleFlags.of("f9", "Third")];
    const store = await listen(first, second, ended);

    SampleFlags.emitIn(context, "c1", first);
    const left = ids(store.flags());
    SampleFlags.emitIn(context, "c1", first, SampleFlags.of("f10", "Fourth"));

    expect([left, ids(store.elsewhereOf("c3", ["alice"])), ids(store.ofTeammate("alice"))])
      .toEqual([["f7", "f8"], ["f7", "f8", "f10"], ["f7", "f8", "f10"]]);
  });

  it("notes the tab of each chat with an open flag once, from the first read until its last flag goes or the store is released", async () => {
    const noted = (): readonly (string | undefined)[] => context.notedTabs.map(t => t.instance);
    const store = await listen(branch, price, other);
    const read = [...context.notedTabs];

    await store.endAsync(branch);
    const oneLeft = [...context.notedTabs];
    await store.endAsync(price);
    const settled = noted();
    SampleFlags.emitIn(context, "c1", branch);
    const again = noted();
    SampleFlags.emitIn(context, "c2");
    const removed = noted();
    PersonFlagStoreService.release(context);

    expect(read).toEqual(["c1", "c2"].map(t => new NotedTab(Resources.conversationDocumentName, "For you, no rush", t)));
    expect([oneLeft.length, oneLeft[0] === read[0], settled, again, removed, noted()]).toEqual([2, true, ["c2"], ["c2", "c1"], ["c1"], []]);
  });

  it("notes no tab once released, also when the person's done with a flag only answers afterwards", async () => {
    const answer = new DeferredResponse();
    const store = await listen(branch, other);
    context.answer(MethodName.PersonFlagDone, () => answer.promise);

    const ended = store.endAsync(other);
    PersonFlagStoreService.release(context);
    answer.resolve(null);
    await ended;

    expect([ids(store.flags()), context.notedTabs]).toEqual([["f1", "f3"], []]);
  });

  it("ends a flag at once when the person is done with it, and keeps it when that fails", async () => {
    const store = await listen(branch, price);

    await store.endAsync(branch);
    const left = ids(store.flags());
    context.fail(MethodName.PersonFlagDone, "Busy.");

    await expect(store.endAsync(price)).rejects.toThrow("Busy.");
    expect([left, ids(store.flags()), PersonFlagIdParams.fromJson(Required.of(context.parametersOf(MethodName.PersonFlagDone))).flagId]).toEqual([["f2"], ["f2"], "f1"]);
  });

  it.each([
    new ResyncCase("a chat is rewound", () => context.emit(EventName.ChatRewound, new ChatRewoundPayload("c1", 1).toJson())),
    new ResyncCase("a chat is deleted", () => context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson())),
    new ResyncCase("the state is invalidated", () => context.emit(EventName.StateInvalidated, null)),
    new ResyncCase("the engine asks for a resync", () => context.emit(EventName.StateResyncRequested, null))
  ])("reads the flags again when $cause", async ({ resync }) => {
    const store = await listen(branch);
    SampleFlags.listIn(context, other);

    resync();

    await Wait.until(() => expect(ids(store.flags())).toEqual(["f3"]));
  });

  it("reads again when a flag changes while it reads, and drops the older answer", async () => {
    const [first, second] = [new DeferredResponse(), new DeferredResponse()];
    const answers: Promise<JsonValue>[] = [first.promise, second.promise];
    context.answer(MethodName.PersonFlagList, () => Required.of(answers.shift()));
    const store = PersonFlagStoreService.of(context);

    SampleFlags.emitIn(context, "c1", price);
    first.resolve(new PersonFlagList([branch]).toJson());
    await Wait.until(() => expect(context.count(MethodName.PersonFlagList)).toBe(2));
    const between = ids(store.flags());
    context.emit(EventName.StateInvalidated, null);
    answers.push(Promise.resolve(new PersonFlagList([price, other]).toJson()));
    second.resolve(new PersonFlagList([branch]).toJson());

    await Wait.until(() => expect([between, ids(store.flags())]).toEqual([["f2"], ["f2", "f3"]]));
    expect(context.count(MethodName.PersonFlagList)).toBe(3);
  });

  it("lets a fault that isn't a failed request or a bad reply through a read, and keeps what it shows", async () => {
    const store = await listen(branch);
    const failures = UnhandledRejections.catch();
    try {
      context.answer(MethodName.PersonFlagList, () => {
        throw new TypeError("A fault in the list.");
      });
      context.emit(EventName.StateInvalidated, null);

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
      expect(ids(store.flags())).toEqual(["f1"]);
    }
    finally {
      failures.stop();
    }
  });

  it("keeps what it shows when a read fails or answers something else, and reads again on the next change of the state", async () => {
    const store = await listen(branch);

    context.fail(MethodName.PersonFlagList, "Not now.");
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(context.count(MethodName.PersonFlagList)).toBe(2));
    context.answer(MethodName.PersonFlagList, () => "nothing");
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(context.count(MethodName.PersonFlagList)).toBe(3));
    const kept = ids(store.flags());
    SampleFlags.listIn(context, price);
    context.emit(EventName.StateInvalidated, null);

    await Wait.until(() => expect([kept, ids(store.flags())]).toEqual([["f1"], ["f2"]]));
  });
});

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, type Provider } from "@noldova/teamrun.protocol";

import { PlanReads } from "../../../src/app/services/plan-reads";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { RowProvider } from "../../fixtures/row-provider.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("PlanReads", () => {
  const providerOf = (id: string): Provider => RowProvider.of(id, "claude", id, AuthStatus.LoggedIn);
  const work = providerOf("work");
  const home = providerOf("home");
  let asked: string[];
  let reads: PlanReads;

  beforeEach(() => {
    asked = [];
    reads = new PlanReads((t, u) => {
      asked.push(`${t.id} ${u}`);
      return Promise.resolve();
    });
  });

  it("reads a plan again only once its last read is old enough, each provider's by its own time", async () => {
    expect(reads.readIfOlder(work, 0, 10)).toBe(true);
    await Wait.until(() => expect(asked).toEqual(["work true"]));
    expect(reads.readIfOlder(work, 9, 10)).toBe(false);
    expect(reads.readIfOlder(home, 9, 10)).toBe(true);
    await Wait.until(() => expect(asked).toEqual(["work true", "home true"]));
    expect(reads.readIfOlder(work, 10, 10)).toBe(true);
    await Wait.until(() => expect(asked).toEqual(["work true", "home true", "work true"]));
  });

  it("counts a plan's first read, one asked for at once and one made elsewhere, but not a later try at the first", () => {
    reads.readOnce(work, 0);
    reads.readOnce(work, 5);
    expect(asked).toEqual(["work false", "work false"]);
    expect(reads.readIfOlder(work, 9, 10)).toBe(false);
    expect(reads.readIfOlder(work, 10, 10)).toBe(true);

    void reads.readAgain(home, 20);
    expect(reads.readIfOlder(home, 29, 10)).toBe(false);
    reads.note(home.id, 30);
    expect(reads.readIfOlder(home, 39, 10)).toBe(false);
  });

  it("reads plans again one at a time, and one that waits only once", async () => {
    const answers: DeferredResponse[] = [];
    reads = new PlanReads(async (t, u) => {
      asked.push(`${t.id} ${u}`);
      const answer = new DeferredResponse();
      answers.push(answer);
      await answer.promise;
    });
    void reads.readAgain(work, 0);
    void reads.readAgain(home, 0);
    void reads.readAgain(home, 0);
    reads.readOnce(home, 0);
    expect(asked).toEqual(["work true"]);

    answers[0]?.resolve(null);
    await Wait.until(() => expect(asked).toEqual(["work true", "home true"]));
    void reads.readAgain(work, 0);
    expect(asked).toEqual(["work true", "home true"]);
    answers[1]?.resolve(null);
    await Wait.until(() => expect(asked).toEqual(["work true", "home true", "work true"]));
  });

  describe("whose answers come later", () => {
    const refused = new Error("The read failed.");
    let answers: DeferredResponse[];
    let ended: string[];
    const note = (name: string, read: Promise<void>): Promise<unknown> => read.then(() => ended.push(name), () => ended.push(`${name} failed`));

    beforeEach(() => {
      answers = [];
      ended = [];
      reads = new PlanReads(async t => {
        asked.push(t.id);
        const answer = new DeferredResponse();
        answers.push(answer);
        await answer.promise;
      });
    });

    it("waits for every read of one provider that runs or waits, failed ones too, and for none without one", async () => {
      await reads.whenRead(home.id);
      const first = note("first", reads.readAgain(work, 0));
      const second = note("second", reads.readAgain(home, 0));
      const queued = note("home", reads.whenRead(home.id));
      reads.readOnce(work, 0);
      const both = note("work", reads.whenRead(work.id));

      answers[1]?.reject(refused);
      await answers[1]?.promise.catch(() => undefined);
      expect([ended, asked]).toEqual([[], ["work", "work"]]);
      answers[0]?.resolve(null);
      await Promise.all([first, both]);
      expect(ended).toEqual(["first", "work"]);
      await Wait.until(() => expect(asked).toEqual(["work", "work", "home"]));
      answers[2]?.resolve(null);
      await Promise.all([second, queued]);

      expect(ended).toEqual(["first", "work", "second", "home"]);
    });

    it("reads the providers that wait also after a read before them failed, and ends each wait with its own read", async () => {
      const first = note("work", reads.readAgain(work, 0));
      const second = note("home", reads.readAgain(home, 0));
      const waited = note("home read", reads.whenRead(home.id));

      answers[0]?.reject(refused);
      await first;
      await Wait.until(() => expect(asked).toEqual(["work", "home"]));
      expect(ended).toEqual(["work failed"]);
      answers[1]?.resolve(null);
      await Promise.all([second, waited]);
      expect(ended).toEqual(["work failed", "home", "home read"]);
      const again = note("work again", reads.readAgain(work, 0));
      expect(asked).toEqual(["work", "home", "work"]);
      answers[2]?.resolve(null);
      await again;

      expect(ended.at(-1)).toBe("work again");
    });

    it("goes on to the next provider after a read that nobody waits for failed", async () => {
      expect(reads.readIfOlder(work, 0, 10)).toBe(true);
      const second = note("home", reads.readAgain(home, 0));

      answers[0]?.reject(refused);
      await Wait.until(() => expect(asked).toEqual(["work", "home"]));
      answers[1]?.resolve(null);
      await second;

      expect(ended).toEqual(["home"]);
    });

    it("lets who asks for a read again hear that it failed", async () => {
      const first = reads.readAgain(work, 0);
      const second = reads.readAgain(home, 0);
      const heard = Promise.allSettled([first, second]);

      answers[0]?.reject(refused);
      await Wait.until(() => expect(asked).toEqual(["work", "home"]));
      answers[1]?.reject(refused);

      expect((await heard).map(t => t.status)).toEqual(["rejected", "rejected"]);
    });

    it.each([["ended", false], ["failed", true]] as const)("forgets a provider once its last read %s, and not before", async (_name, isFailing) => {
      const first = note("first", reads.readAgain(work, 0));
      reads.readOnce(work, 0);
      const both = reads.whenRead(work.id);
      answers[0]?.resolve(null);
      await first;
      expect([...reads["runs"].keys()]).toEqual([work.id]);

      if (isFailing)
        answers[1]?.reject(refused);
      else
        answers[1]?.resolve(null);
      await both;

      expect(reads["runs"].size).toBe(0);
    });
  });

  it("ends a read asked for again only once it ran, with the ones before it, and starts anew after that", async () => {
    const answers = new Map([work, home].map((t): [string, DeferredResponse] => [t.id, new DeferredResponse()]));
    const ended: string[] = [];
    reads = new PlanReads(async t => {
      await answers.get(t.id)?.promise;
      ended.push(t.id);
    });
    const both = Promise.all([reads.readAgain(work, 0), reads.readAgain(home, 0)]).then(() => ended.push("both"));

    answers.get("work")?.resolve(null);
    await Wait.until(() => expect(ended).toEqual(["work"]));
    answers.get("home")?.resolve(null);
    await both;
    await reads.readAgain(work, 0);

    expect(ended).toEqual(["work", "home", "both", "work"]);
  });
});

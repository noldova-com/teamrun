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

  it("waits for every read of one provider that runs or waits, failed ones too, and for none without one", async () => {
    const answers: DeferredResponse[] = [];
    const ended: string[] = [];
    const failures: unknown[] = [];
    const record = (event: PromiseRejectionEvent): void => {
      failures.push(event.reason);
      event.preventDefault();
    };
    window.addEventListener("unhandledrejection", record);
    onTestFinished(() => window.removeEventListener("unhandledrejection", record));
    reads = new PlanReads(async () => {
      const answer = new DeferredResponse();
      answers.push(answer);
      await answer.promise;
    });
    await reads.whenRead(home.id);
    void reads.readAgain(work, 0);
    void reads.readAgain(home, 0);
    const queued = reads.whenRead(home.id).then(() => ended.push("home"));
    reads.readOnce(work, 0);
    const both = reads.whenRead(work.id).then(() => ended.push("work"));

    const refused = new Error("The read failed.");
    answers[1]?.reject(refused);
    await Wait.until(() => expect(failures).toEqual([refused]));
    expect([ended, answers.length]).toEqual([[], 2]);
    answers[0]?.resolve(null);
    await both;
    expect(ended).toEqual(["work"]);
    await Wait.until(() => expect(answers).toHaveLength(3));
    answers[2]?.resolve(null);
    await queued;

    expect(ended).toEqual(["work", "home"]);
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

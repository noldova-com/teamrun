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

    reads.readAgain(home, 20);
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
    reads.readAgain(work, 0);
    reads.readAgain(home, 0);
    reads.readAgain(home, 0);
    reads.readOnce(home, 0);
    expect(asked).toEqual(["work true"]);

    answers[0]?.resolve(null);
    await Wait.until(() => expect(asked).toEqual(["work true", "home true"]));
    reads.readAgain(work, 0);
    expect(asked).toEqual(["work true", "home true"]);
    answers[1]?.resolve(null);
    await Wait.until(() => expect(asked).toEqual(["work true", "home true", "work true"]));
  });
});

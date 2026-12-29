/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import { AuthStatus, Provider } from "@noldova/teamrun.protocol";

import { ClockService } from "../../../src/app/services/clock.service";
import { SignInChecksService } from "../../../src/app/services/sign-in-checks.service";
import { Resources } from "../../../src/resources";
import { FakeClock } from "../../fixtures/fake-clock.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("SignInChecksService", () => {
  const start = Date.parse("2999-12-01T12:00:00.000Z");
  const provider = (id: string, age: number | null): Provider => new Provider(id, "codex", id, `/profiles/${id}`, AuthStatus.LoggedIn, null, "1.0",
    Object.isNull(age) ? null : new Date(start - age).toISOString(), null, SampleData.timestamp);
  let clock: FakeClock;
  let checks: SignInChecksService;

  beforeEach(() => {
    clock = new FakeClock(start);
    TestBed.configureTestingModule({ providers: [{ provide: ClockService, useValue: clock }] });
    checks = TestBed.inject(SignInChecksService);
  });

  it("calls a sign-in due that was never checked, or last checked five minutes ago or more", () => {
    expect([null, Resources.signInCheckMilliseconds, Resources.signInCheckMilliseconds - 1, 0].map(t => checks.isDue(provider("a1", t), 0)))
      .toEqual([true, true, false, false]);
  });

  it("calls none due for five minutes after its check started, whether it ended or not, and others as before", () => {
    checks.start("a1");

    expect([checks.isDue(provider("a1", null), 0), checks.isDue(provider("a2", null), 0)]).toEqual([false, true]);
    clock.advance(Resources.signInCheckMilliseconds - 1);
    expect(checks.isDue(provider("a1", null), 0)).toBe(false);
    clock.advance(1);
    expect(checks.isDue(provider("a1", null), 0)).toBe(true);
  });

  it("calls none due for five minutes after one was asked for, whatever came of it", () => {
    expect([start, start - Resources.signInCheckMilliseconds + 1, start - Resources.signInCheckMilliseconds].map(t => checks.isDue(provider("a1", null), t)))
      .toEqual([false, false, true]);
  });
});

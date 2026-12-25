/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { HostRepositoryOrigin } from "@noldova/git.hosting.protocol";

import { PullRequestBranch } from "../../../src/app/models/pull-request-branch";
import { RepositoryOrigins } from "../../../src/app/services/repository-origins";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";

describe("RepositoryOrigins", () => {
  const method = "git-github.readRepositoryOrigin";
  const branch = new PullRequestBranch("github.com", "old/app", "one");
  let context: FakeWindowPartContext;
  let origins: RepositoryOrigins;
  let now: number;

  beforeEach(() => {
    now = 1_000;
    context = new FakeWindowPartContext();
    origins = new RepositoryOrigins(context, () => now);
  });

  it("names a fork's branch in the original by the fork's name today, and keeps that answer until it's cleared", async () => {
    context.answerModule(method, () => new HostRepositoryOrigin("dev/app", "noldova-com/app").toJson());

    const original = await origins.originalOfAsync(branch, false);
    now += 86_400_000;
    await origins.originalOfAsync(branch, false);
    expect([original?.key, context.requestCount(method)]).toEqual(["github.com/noldova-com/app:dev/app:one", 1]);
    origins.clear();
    await origins.originalOfAsync(branch, false);
    expect(context.requestCount(method)).toBe(2);
  });

  it("knows no original for a repository that isn't a fork", async () => {
    context.answerModule(method, PullRequestSamples.noFork);

    expect(await new RepositoryOrigins(context).originalOfAsync(branch, false)).toBeNull();
  });

  it("asks again after five minutes when GitHub didn't tell or failed, and at once when someone tries again", async () => {
    context.answerModule(method, () => HostRepositoryOrigin.unknown().toJson());
    expect([await origins.originalOfAsync(branch, false), await origins.originalOfAsync(branch, false), context.requestCount(method)]).toEqual([null, null, 1]);

    context.answerModule(method, () => {
      throw PullRequestSamples.failure("offline");
    });
    now += 300_000;
    await expect(origins.originalOfAsync(branch, false)).rejects.toThrow("offline");
    await expect(origins.originalOfAsync(branch, false)).rejects.toThrow("offline");
    expect(context.requestCount(method)).toBe(2);
    await expect(origins.originalOfAsync(branch, true)).rejects.toThrow("offline");
    expect(context.requestCount(method)).toBe(3);
  });
});

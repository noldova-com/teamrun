/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DiffTotals, GitChanged, GitDiffParams } from "@noldova/git.protocol";

import { UncommittedLines } from "../../../src/app/services/uncommitted-lines";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("UncommittedLines", () => {
  const method = "git.diffTotals";
  let context: FakeWindowPartContext;
  let uncommitted: UncommittedLines;
  let asked: string[];
  let answers: Map<string, DeferredResponse>;

  const shown = (): string[] => uncommitted.lines().map(t => `${t.folder}: ${t.totals?.files ?? "unread"}`);
  const changed = (folder: string): void => context.emitModule("git.changed", new GitChanged(folder).toJson());
  const answerAsync = async (folder: string, files: number): Promise<void> => {
    const answer = answers.get(folder);
    answer?.resolve(new DiffTotals(files, 0, 0).toJson());
    await answer?.promise;
  };

  beforeEach(() => {
    asked = [];
    answers = new Map();
    context = new FakeWindowPartContext().answerModule(method, t => {
      const { folder } = GitDiffParams.fromJson(t);
      const answer = new DeferredResponse();
      asked.push(folder);
      answers.set(folder, answer);
      return answer.promise;
    });
    uncommitted = new UncommittedLines(context);
  });

  afterEach(() => {
    uncommitted.follow([]);
  });

  it("shows each repository once it is read, in the chat's order, drops a removed one at once and reads only an added one", async () => {
    uncommitted.follow(["/a", "/b"]);
    await answerAsync("/b", 2);
    await Wait.until(() => expect(shown()).toEqual(["/b: 2"]));
    await answerAsync("/a", 1);
    await Wait.until(() => expect(shown()).toEqual(["/a: 1", "/b: 2"]));

    uncommitted.follow(["/b", "/c"]);
    expect([shown(), asked]).toEqual([["/b: 2"], ["/a", "/b", "/c"]]);
    await answerAsync("/c", 3);
    await Wait.until(() => expect(shown()).toEqual(["/b: 2", "/c: 3"]));
  });

  it("reads only the changed repository again, keeps its newest answer and another's own, and drops the answer of a removed one", async () => {
    uncommitted.follow(["/a", "/b"]);
    const older = answers.get("/a");
    changed("/a");
    changed("/elsewhere");
    uncommitted.readAgain("/elsewhere");
    expect(asked).toEqual(["/a", "/b", "/a"]);
    await answerAsync("/a", 5);
    await answerAsync("/b", 2);
    older?.resolve(new DiffTotals(1, 0, 0).toJson());
    await older?.promise;
    await Wait.until(() => expect(shown()).toEqual(["/a: 5", "/b: 2"]));

    changed("/b");
    uncommitted.follow([]);
    uncommitted.follow([]);
    await answerAsync("/b", 9);
    changed("/a");
    expect([shown(), asked]).toEqual([[], ["/a", "/b", "/a", "/b"]]);
  });

  it("says a repository couldn't be read and reads it alone again", async () => {
    uncommitted.follow(["/a", "/b"]);
    await answerAsync("/b", 2);
    answers.get("/a")?.reject(PullRequestSamples.failure("Git failed."));
    await Wait.until(() => expect(shown()).toEqual(["/a: unread", "/b: 2"]));
    expect(context.lines).toEqual(["Couldn't read the uncommitted changes in /a: Git failed."]);

    uncommitted.readAgain("/a");
    await answerAsync("/a", 4);
    await Wait.until(() => expect(shown()).toEqual(["/a: 4", "/b: 2"]));
    expect(asked).toEqual(["/a", "/b", "/a"]);
  });
});

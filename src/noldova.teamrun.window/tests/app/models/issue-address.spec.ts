/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ReferenceState } from "@noldova/git.hosting.protocol";

import { IssueAddress } from "../../../src/app/models/issue-address";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";

describe("IssueAddress", () => {
  it("reads an issue's address on any host and its name on GitHub, with spaces around it", () => {
    const read = ["https://github.com/noldova-com/app/issues/12", " noldova-com/app#12 ", "https://git.example.com/team/app/issues/7/?tab=1#note"]
      .map(t => IssueAddress.parse(t));

    expect(read.map(t => [t?.host, t?.path, t?.number])).toEqual([["github.com", "noldova-com/app", 12], ["github.com", "noldova-com/app", 12],
      ["git.example.com", "team/app", 7]]);
    expect(read.map(t => [t?.url, t?.name])).toEqual([["https://github.com/noldova-com/app/issues/12", "noldova-com/app#12"],
      ["https://github.com/noldova-com/app/issues/12", "noldova-com/app#12"], ["https://git.example.com/team/app/issues/7", "team/app#7"]]);
    expect(read.map(t => [t?.toReference().place, t?.toReference().number])).toEqual([[null, 12], [null, 12], ["git.example.com", 7]]);
  });

  it("reads no address in a number, a pull request's address, the number 0 and other text", () => {
    expect(["12", "#12", "https://github.com/noldova-com/app/pull/12", "noldova-com/app#0", "app#12", "the issue"].map(t => IssueAddress.parse(t)))
      .toEqual([null, null, null, null, null, null]);
  });

  it("reads a number with or without its sign, and none in 0 and other text", () => {
    expect(["12", " #12 ", "0", "noldova-com/app#12", "twelve"].map(t => IssueAddress.numberOf(t))).toEqual([12, 12, null, null, null]);
  });

  it("names the issue of a read item", () => {
    expect(IssueAddress.ofItem(PullRequestSamples.issue("app", 7, ReferenceState.Open)).url).toBe("https://github.com/noldova-com/app/issues/7");
  });
});

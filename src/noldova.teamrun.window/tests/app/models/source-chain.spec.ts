/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { LineClaim } from "../../../src/app/models/line-claim";
import { SourceBlock } from "../../../src/app/models/source-block";
import { SourceChain } from "../../../src/app/models/source-chain";
import { ChainRows } from "../../fixtures/chain-rows.fixture";

describe("SourceChain", () => {
  it("holds a reply to its messages or to its own replies, and no other reply", () => {
    const chain = new SourceChain(false);
    chain.add(new SourceBlock(null, ChainRows.from("m0", 0)));
    chain.add(new SourceBlock(null, ChainRows.reply("m1", 1, "m0")));

    const claims = [new LineClaim("m0", true), new LineClaim("m1", true), new LineClaim("m9", true), null];
    expect(claims.map(t => chain.holds(t))).toEqual([true, true, false, false]);
    expect([chain.blocks.length, chain.workers.map(t => t.id)]).toEqual([2, ["m1"]]);
  });

  it.each([[true, "at"], [false, "after"]])("holds a reply whose start isn't loaded: %s, when it begins %s the page's start", startsPage => {
    expect(new SourceChain(startsPage).holds(new LineClaim("m0", false))).toBe(startsPage);
  });

  it("works on the replies drawn in its messages' rows whose start it holds, and on no other", () => {
    const chain = new SourceChain(false);
    const first = ChainRows.from("m2", 2);
    const block = new SourceBlock(null, first);
    block.passed.push(ChainRows.reply("m3", 3, "m2", true, first.message), ChainRows.reply("m4", 4, "m0", true, first.message),
      ChainRows.reply("m5", 5, "m3", true, first.message));
    chain.add(block);

    expect(chain.workers.map(t => t.id)).toEqual(["m3", "m5"]);
  });
});

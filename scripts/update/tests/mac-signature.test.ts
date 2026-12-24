/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MacSignature } from "../mac-signature.ts";

describe("MacSignature", () => {
  it("reads the name and the team an app is signed with", () => {
    const text = "Executable=/work/App.app/Contents/MacOS/App\nIdentifier=com.example.app\nSignature size=9053\nTeamIdentifier=ABCDE12345\n";

    assert.deepEqual(MacSignature.parse(text), new MacSignature("com.example.app", "ABCDE12345"));
  });

  it("finds no team in a signature without one", () => {
    assert.equal(MacSignature.parse("Identifier=com.example.app\nSignature=adhoc\nTeamIdentifier=not set\n"), null);
  });

  it("is the same only with the same name and the same team", () => {
    const signature = new MacSignature("com.example.app", "ABCDE12345");
    const others = [new MacSignature("com.example.app", "ABCDE12345"), new MacSignature("com.example.other", "ABCDE12345"), new MacSignature("com.example.app", "FGHIJ67890")];

    assert.deepEqual(others.map(t => signature.equals(t)), [true, false, false]);
  });
});

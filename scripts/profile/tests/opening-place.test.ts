/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { describe, it } from "node:test";

import { OpeningPlace } from "../opening-place.ts";
import { ProfileException } from "../profile.exception.ts";
import { OpeningPlaceFixture } from "./fixtures/opening-place.fixture.ts";

describe("OpeningPlace", () => {
  it("offers a second folder with a short path on Linux only", () => {
    assert.deepEqual(OpeningPlace.locateRoots("linux"), ["/tmp", "/var/tmp"]);
    assert.deepEqual(OpeningPlace.locateRoots("darwin"), ["/tmp"]);
    assert.deepEqual(OpeningPlace.locateRoots("win32"), [tmpdir()]);
  });

  it("takes the first folder with enough room", async () => {
    assert.equal(await OpeningPlaceFixture.chooseAsync(new Map([["/tmp", 16_000_000_000], ["/var/tmp", 90_000_000_000]])), "/tmp");
    assert.equal(await OpeningPlaceFixture.chooseAsync(new Map([["/tmp", 15_999_999_999], ["/var/tmp", 16_000_000_000]])), "/var/tmp");
  });

  it("names the room it needs and what each folder has when none has enough", async () => {
    await assert.rejects(OpeningPlaceFixture.chooseAsync(new Map([["/tmp", 4_600_000_000], ["/var/tmp", 9_000_000_000]])),
      new ProfileException("The made-up databases need 16 GB of free space, but /tmp has 4.6 GB and /var/tmp has 9.0 GB."));
    await assert.rejects(OpeningPlaceFixture.chooseAsync(new Map([["/tmp", 0]])),
      new ProfileException("The made-up databases need 16 GB of free space, but /tmp has 0.0 GB."));
  });

  it("reads the free room of a folder's disk", async () => {
    assert.ok(await OpeningPlace.readFreeAsync(tmpdir()) > 0);
  });
});

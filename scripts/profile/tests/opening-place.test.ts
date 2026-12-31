/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { describe, it } from "node:test";

import { OpeningDisk } from "../opening-disk.ts";
import { OpeningPlace } from "../opening-place.ts";
import { ProfileException } from "../profile.exception.ts";
import { OpeningPlaceFixture } from "./fixtures/opening-place.fixture.ts";

describe("OpeningPlace", () => {
  it("offers a second folder with a short path on Linux only", () => {
    assert.deepEqual(OpeningPlace.locateRoots("linux"), ["/tmp", "/var/tmp"]);
    assert.deepEqual(OpeningPlace.locateRoots("darwin"), ["/tmp"]);
    assert.deepEqual(OpeningPlace.locateRoots("win32"), [tmpdir()]);
  });

  it("takes the first folder with room for the databases", async () => {
    const checkout = OpeningPlaceFixture.disk(2, 12);
    assert.equal(await OpeningPlaceFixture.chooseAsync(new Map([["/checkout", checkout], ["/tmp", OpeningPlaceFixture.disk(1, 18)],
      ["/var/tmp", OpeningPlaceFixture.disk(3, 90)]])), "/tmp");
    assert.equal(await OpeningPlaceFixture.chooseAsync(new Map([["/checkout", checkout], ["/tmp", OpeningPlaceFixture.disk(1, 17.9)],
      ["/var/tmp", OpeningPlaceFixture.disk(3, 18)]])), "/var/tmp");
  });

  it("counts the four builds too in a folder on the checkout's disk", async () => {
    const small = OpeningPlaceFixture.disk(1, 4.6);
    const enough = OpeningPlaceFixture.disk(2, 30);
    assert.equal(await OpeningPlaceFixture.chooseAsync(new Map([["/checkout", enough], ["/tmp", small], ["/var/tmp", enough]])), "/var/tmp");
    const short = OpeningPlaceFixture.disk(2, 29.96);
    await assert.rejects(OpeningPlaceFixture.chooseAsync(new Map([["/checkout", short], ["/tmp", small], ["/var/tmp", short]])),
      new ProfileException("There isn't enough free space: /tmp has 4.6 GB of the 18 GB the made-up databases need, " +
        "and /var/tmp has 29.9 GB of the 30 GB the made-up databases and the four builds on the same disk need."));
  });

  it("refuses a checkout without room for the four builds", async () => {
    await assert.rejects(OpeningPlaceFixture.chooseAsync(new Map([["/checkout", OpeningPlaceFixture.disk(2, 11)], ["/tmp", OpeningPlaceFixture.disk(1, 90)]])),
      new ProfileException("There isn't enough free space: /checkout has 11.0 GB of the 12 GB the four builds need."));
  });

  it("reads a folder's disk and its free room", async () => {
    const disk = await OpeningDisk.readAsync(tmpdir());
    assert.equal(disk.device, (await stat(tmpdir())).dev);
    assert.ok(disk.free > 0);
  });
});

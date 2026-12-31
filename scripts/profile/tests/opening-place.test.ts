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
    const builds = OpeningPlaceFixture.disk(2, 14);
    assert.equal(await OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, builds], ["/tmp", OpeningPlaceFixture.disk(1, 22)],
      ["/var/tmp", OpeningPlaceFixture.disk(3, 90)]])), "/tmp");
    assert.equal(await OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, builds], ["/tmp", OpeningPlaceFixture.disk(1, 21.9)],
      ["/var/tmp", OpeningPlaceFixture.disk(3, 22)]])), "/var/tmp");
  });

  it("counts the four builds too in a folder on the builds' disk", async () => {
    const small = OpeningPlaceFixture.disk(1, 4.6);
    const enough = OpeningPlaceFixture.disk(2, 36);
    assert.equal(await OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, enough], ["/tmp", small], ["/var/tmp", enough]])), "/var/tmp");
    const short = OpeningPlaceFixture.disk(2, 35.96);
    await assert.rejects(OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, short], ["/tmp", small], ["/var/tmp", short]])),
      new ProfileException("There isn't enough room to compare the versions: /tmp has 4.6 GB of the 22 GB the made-up databases need, " +
        "and /var/tmp has 35.9 GB of the 36 GB the made-up databases and the four builds on the same disk need."));
  });

  it("says all the room it needs when the builds have too little, on one disk and on two", async () => {
    const shared = OpeningPlaceFixture.disk(2, 13);
    await assert.rejects(OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, shared], ["/tmp", shared]])),
      new ProfileException("There isn't enough room to compare the versions: "
        + "/tmp has 13.0 GB of the 36 GB the made-up databases and the four builds on the same disk need."));
    await assert.rejects(OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, shared], ["/tmp", OpeningPlaceFixture.disk(1, 4.6)]])),
      new ProfileException(`There isn't enough room to compare the versions: ${OpeningPlaceFixture.BUILDS} has 13.0 GB of the 14 GB the four builds need, `
        + "and /tmp has 4.6 GB of the 22 GB the made-up databases need."));
    await assert.rejects(OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, shared], ["/tmp", OpeningPlaceFixture.disk(1, 90)]])),
      new ProfileException(`There isn't enough room to compare the versions: ${OpeningPlaceFixture.BUILDS} has 13.0 GB of the 14 GB the four builds need.`));
  });

  it("measures the disk of the folder the builds go to, not the checkout's", async () => {
    const small = OpeningPlaceFixture.disk(2, 25);
    await assert.rejects(OpeningPlaceFixture.openAsync(new Map([[OpeningPlaceFixture.BUILDS, small], ["/var/tmp", small]])),
      new ProfileException("There isn't enough room to compare the versions: "
        + "/var/tmp has 25.0 GB of the 36 GB the made-up databases and the four builds on the same disk need."));
  });

  for (const step of ["clean", "disk", "create"])
    it(`takes the other folder when one can't be used, and says why when none can: ${step}`, async () => {
      const enough = OpeningPlaceFixture.disk(1, 90);
      const small = OpeningPlaceFixture.disk(1, 4.6);
      const all = new Map([[OpeningPlaceFixture.BUILDS, OpeningPlaceFixture.disk(2, 14)], ["/tmp", enough], ["/var/tmp", enough]]);
      assert.equal(await OpeningPlaceFixture.openAsync(all, new Map([["/tmp", step]])), "/var/tmp");
      assert.equal(await OpeningPlaceFixture.openAsync(all, new Map([["/var/tmp", step]])), "/tmp");
      const refused = `can't take the 22 GB of the made-up databases: no ${step}`;
      await assert.rejects(OpeningPlaceFixture.openAsync(all, new Map([["/tmp", step], ["/var/tmp", step]])),
        new ProfileException(`There isn't enough room to compare the versions: /tmp ${refused}, and /var/tmp ${refused}.`));
      await assert.rejects(OpeningPlaceFixture.openAsync(new Map([...all, ["/tmp", small]]), new Map([["/var/tmp", step]])),
        new ProfileException(`There isn't enough room to compare the versions: /tmp has 4.6 GB of the 22 GB the made-up databases need, and /var/tmp ${refused}.`));
    });

  it("reads a folder's disk and its free room", async () => {
    const disk = await OpeningDisk.readAsync(tmpdir());
    assert.equal(disk.device, (await stat(tmpdir())).dev);
    assert.ok(disk.free > 0);
  });
});

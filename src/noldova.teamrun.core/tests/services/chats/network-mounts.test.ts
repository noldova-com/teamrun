/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { NetworkMounts } from "@noldova/teamrun.core";

@TestClass
export class NetworkMountsTests {
  @TestMethod
  public async readsTheNetworkDrivesOfLinuxFromItsTable(): Promise<void> {
    const mounts = new NetworkMounts("linux", () => Promise.resolve([
      "22 1 8:2 / / rw,relatime shared:1 - ext4 /dev/sda2 rw",
      "31 22 0:28 / /mnt/team\\040plans rw,relatime shared:9 - nfs4 files:/plans rw,vers=4.2",
      "32 22 0:29 / /mnt/usb rw - fuseblk /dev/sdb1 rw",
      "33 22 0:30 / /run/user/1000/gvfs rw shared:2 master:3 - fuse.gvfsd-fuse gvfsd-fuse rw",
      "34 22 0:31 / /mnt/files rw - cifs //files/team rw",
      ""
    ].join("\n")));

    Assert.areEqual("/mnt/team plans|/run/user/1000/gvfs|/mnt/files", (await mounts.readAsync())?.join("|"));
  }

  @TestMethod
  public async readsTheNetworkDrivesOfMacOsFromWhatMountPrints(): Promise<void> {
    const mounts = new NetworkMounts("darwin", () => Promise.resolve([
      "/dev/disk3s1s1 on / (apfs, sealed, local, read-only, journaled)",
      "map auto_home on /System/Volumes/Data/home (autofs, automounted, nobrowse)",
      "//ada@files/team on /Volumes/team on tour (smbfs, nodev, nosuid, mounted by ada)",
      "/dev/disk5s1 on /Volumes/Backup (hfs, local, nodev, nosuid)",
      ""
    ].join("\n")));

    Assert.areEqual("/System/Volumes/Data/home|/Volumes/team on tour", (await mounts.readAsync())?.join("|"));
  }

  @TestMethod
  public async readsTheTableOnceAndKnowsNothingWhenItCantBeRead(): Promise<void> {
    let reads = 0;
    const mounts = new NetworkMounts("linux", () => {
      reads++;
      return Promise.reject(new Error("closed"));
    });

    Assert.isNull(await mounts.readAsync());
    Assert.isNull(await mounts.readAsync());
    Assert.areEqual(1, reads);
  }

  @TestMethod
  public async readsTheSystemsOwnTable(): Promise<void> {
    for (const platform of ["linux", "darwin"]) {
      const folders = await new NetworkMounts(platform).readAsync();

      Assert.areEqual(process.platform === platform, !Object.isNull(folders));
      Assert.isFalse(folders?.includes("/") ?? false);
    }
  }
}

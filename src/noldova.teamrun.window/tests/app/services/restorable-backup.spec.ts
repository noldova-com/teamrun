/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MethodName } from "@noldova/teamrun.protocol";

import { RestorableBackup } from "../../../src/app/services/restorable-backup";
import { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";

describe("RestorableBackup", () => {
  const madeAt = "2026-12-23T08:00:00.000Z";

  it("asks Desktop to restore the backup that is there at that moment", async () => {
    const context = new FakeWindowPartContext().answer(MethodName.RestorableBackupRead, () => madeAt);
    const run = vi.spyOn(context, "runCommandAsync").mockResolvedValue(null);
    const backup = new RestorableBackup(context);

    expect(await backup.existsAsync()).toBe(true);
    expect(run).not.toHaveBeenCalled();
    expect(await backup.askAsync()).toBe(true);
    expect(run.mock.calls).toEqual([["desktop.restoreDatabase", { module: "teamrun", backupMadeAt: madeAt }]]);
  });

  it("asks nothing when there is no backup", async () => {
    const context = new FakeWindowPartContext().answer(MethodName.RestorableBackupRead, () => null);
    const run = vi.spyOn(context, "runCommandAsync").mockResolvedValue(null);
    const backup = new RestorableBackup(context);

    expect([await backup.existsAsync(), await backup.askAsync()]).toEqual([false, false]);
    expect(run).not.toHaveBeenCalled();
  });
});

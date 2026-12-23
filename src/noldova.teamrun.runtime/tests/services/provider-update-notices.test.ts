/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NotificationSeverity } from "@noldova/desktop.protocol";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { ProviderUpdateNotices } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";

@TestClass
export class ProviderUpdateNoticesTests {
  @TestMethod
  public saysAProviderWasUpdatedAndWhyOneCouldntBeAndOpensTheProvidersPage(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const notices = new ProviderUpdateNotices(context);

    notices.updated("claude", "Claude Code", "2.1.342");
    notices.failed("codex", "Codex", "0.180.0", "npm ended with exit code 1.");

    Assert.areEqual(JSON.stringify([
      ["teamrun.providerUpdateInstalled", "claude", "Claude Code updated to 2.1.342", null, NotificationSeverity.Success, 0, "teamrun.showProviders"],
      ["teamrun.providerUpdateFailed", "codex", "Codex couldn't be updated to 0.180.0",
        "The version you had stays in use, and TeamRun tries again later.\nnpm ended with exit code 1.", NotificationSeverity.Error, 0, "teamrun.showProviders"]
    ]), JSON.stringify(context.shownNotices().map(t => [t.kind.text, t.key, t.title, t.text, t.severity, t.actions.length, t.open?.name.text])));
  }

  @TestMethod
  public offersAVersionWithUpdateAndTakesTheOfferBack(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const notices = new ProviderUpdateNotices(context);

    notices.offer("claude", "Claude Code", "2.1.342");
    const [offer] = context.shownNotices();
    notices.withdraw("claude");
    notices.withdraw("codex");

    Assert.areEqual(JSON.stringify(["teamrun.providerUpdateAvailable", "Claude Code 2.1.342 is available",
      [{ title: "Update", command: { name: "teamrun.updateProvider", arguments: { kind: "claude", version: "2.1.342" } } }]]),
      JSON.stringify([offer?.kind.text, offer?.title, offer?.actions.map(t => t.toJson())]));
    Assert.areEqual(0, context.shownNotices().length);
  }

  @TestMethod
  public writesANoticeDesktopRefuses(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    context.postNotification = () => {
      throw new RangeError("Too many notices.");
    };
    const notices = new ProviderUpdateNotices(context);

    notices.offer("claude", "Claude Code", "2.1.342");
    notices.withdraw("claude");

    Assert.areEqual("TeamRun could not post a teamrun.providerUpdateAvailable notification: RangeError.", context.lines.at(-1));
  }
}

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { expect } from "playwright/test";

import { ChatDocks } from "../fixtures/chat-docks.ts";
import { CodexDouble } from "../fixtures/codex-double.ts";
import { DocsScene } from "../fixtures/docs-scene.ts";
import { DocsShot } from "../fixtures/docs-shot.ts";
import { HeldAnswer } from "../fixtures/held-answer.ts";
import { TeamRunApp, test } from "../fixtures/teamrun-app.fixture.ts";

class GettingStarted {
  public static readonly QUESTION: string = "Explain this project's structure and its main entry points. Don't change any files.";
  public static readonly ANSWER: string = [
    "**trail-notes** is a small TypeScript web app for keeping hiking notes.",
    "",
    "- `src/server/`: the HTTP server. `main.ts` starts it on port 3000.",
    "- `src/client/`: the browser app. `index.ts` mounts it and loads the trails.",
    "- `src/shared/`: types both sides use, such as `Trail`.",
    "- `tests/`: unit tests, run with `npm test`.",
    "",
    "I didn't change any files."
  ].join("\n");
  public static readonly TESTS: string = "Run the tests and tell me what fails.";
  public static readonly STEPS: readonly object[] = [
    { id: "list", type: "commandExecution", command: "ls -R src tests", cwd: "/home/you/trail-notes", status: "completed", exitCode: 0,
      aggregatedOutput: "src:\nclient  server  shared\n\ntests:\ntrails.test.ts", commandActions: [{ type: "listFiles", path: "src" }] },
    { id: "read", type: "commandExecution", command: "cat src/server/main.ts", cwd: "/home/you/trail-notes", status: "completed", exitCode: 0,
      aggregatedOutput: "import { createServer } from \"node:http\";", commandActions: [{ type: "read", path: "src/server/main.ts" }] }
  ];
}

test("the getting started and providers pages' shots: a provider found before its sign-in is checked, the welcome, Add provider, a signed-in Codex, the first teammate, the first chat and its first approval",
  async ({ app }) => {
    const scene = new DocsScene().reply(GettingStarted.QUESTION, GettingStarted.ANSWER, GettingStarted.STEPS)
      .command(GettingStarted.TESTS, "npm test", "Two tests fail.");
    const page = await HeldAnswer.duringAsync(async search => {
      const page = await app.startAsync({ ...scene.variablesIn(app.work), [CodexDouble.STATUS_HOLD_VARIABLE]: search.address }, [], DocsScene.SCALE_SWITCHES);
      const providers = page.locator("nol-teamrun-providers-view");
      await expect(providers.getByRole("note", { name: "Welcome to TeamRun" })).toBeVisible({ timeout: 60_000 });
      await expect(providers.getByRole("button", { name: /^Add (?![Pp]rovider$)/ })).toBeVisible({ timeout: 60_000 });
      await DocsShot.takeAsync(page, "providers-found", providers.locator(".nol-teamrun-found-providers"));
      search.release();
      await TeamRunApp.untilSearchedAsync(providers);
      return page;
    });
    const providers = page.locator("nol-teamrun-providers-view");
    const found = providers.getByRole("button", { name: /^Add (?![Pp]rovider$)/ });
    await expect(providers.locator(".nol-teamrun-found-item .nol-teamrun-found-state").first()).toContainText("Connected", { timeout: 60_000 });
    await DocsShot.takeAsync(page, "getting-started-welcome");

    await providers.getByRole("button", { name: "Add provider", exact: true }).click();
    const panel = providers.locator("nol-teamrun-provider-add");
    await panel.locator(".nol-teamrun-kind-card[data-kind='codex']").click();
    const name = panel.getByRole("textbox", { name: "Name" });
    await expect(name).not.toHaveValue("");
    await expect(name).toBeFocused();
    await expect(name).toBeInViewport({ ratio: 1 });
    await expect(panel.locator(".nol-teamrun-add-save")).toBeInViewport({ ratio: 1 });
    await ChatDocks.collapseDockAsync(page, "Left");
    await ChatDocks.collapseDockAsync(page, "Right");
    await DocsShot.takeAsync(page, "getting-started-add-provider", panel.locator(".nol-teamrun-add-panel"));
    await DocsShot.takeAsync(page, "providers-add", panel.locator(".nol-teamrun-add-panel"));
    await panel.locator(".nol-teamrun-add-cancel").click();
    await expect(panel).toBeHidden();
    await ChatDocks.expandDockAsync(page, "Left");
    await ChatDocks.expandDockAsync(page, "Right");

    await found.click({ timeout: 60_000 });
    await expect(found).toBeHidden({ timeout: 60_000 });
    await TeamRunApp.untilSignedInAsync(providers);
    const yours = providers.locator(".nol-teamrun-your-providers");
    await expect(yours.getByText(DocsScene.ACCOUNT)).toBeVisible({ timeout: 60_000 });
    await DocsShot.takeAsync(page, "getting-started-signed-in", yours);
    await DocsShot.takeAsync(page, "providers-rows", yours);

    await TeamRunApp.continueAsync(providers);
    const teammate = providers.getByRole("form", { name: "Your first teammate" });
    await expect(teammate).toBeVisible();
    await DocsShot.takeAsync(page, "getting-started-first-teammate", teammate);

    await teammate.getByRole("button", { name: "Start chatting", exact: true }).click();
    await expect(teammate).toBeHidden();
    await app.sendAsync(GettingStarted.QUESTION);
    const conversation = page.locator("nol-teamrun-conversation");
    await expect(conversation.getByText("I didn't change any files.")).toBeVisible({ timeout: 60_000 });
    await page.mouse.move(0, 0);
    await expect(page.locator(".cdk-overlay-container nol-tooltip")).toHaveCount(0);
    await DocsShot.takeAsync(page, "getting-started-first-chat", conversation);

    await app.sendAsync(GettingStarted.TESTS);
    const card = page.locator("nol-permission-card");
    await expect(card).toBeVisible({ timeout: 60_000 });
    await DocsShot.takeAsync(page, "getting-started-approval", card);
    await card.getByRole("button", { name: "Deny" }).click();
    await expect(card).toBeHidden({ timeout: 60_000 });
    expect(app.unexpectedFailures).toEqual([]);
  });

/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, it } from "node:test";

import { JsonFields } from "../../totals/json-fields.ts";
import { AppIcons } from "../app-icons.ts";
import { PackageException } from "../package.exception.ts";
import { IconAppFolders } from "./fixtures/icon-app-folders.fixture.ts";

const folders = new IconAppFolders();
const REPOSITORY = path.resolve(import.meta.dirname, "..", "..", "..");
const BRAND = IconAppFolders.BRAND;
const SAMPLE: Readonly<Record<string, string>> = {
  [`${BRAND}/teamrun.ico`]: "ico",
  [`${BRAND}/teamrun-512.png`]: "png 512",
  [`${BRAND}/teamrun-dock-512.png`]: "dock 512",
  [`${BRAND}/commitline.ico`]: "another app",
  [`${BRAND}/tray/teamrun/tray-idle.png`]: "idle",
  [`${BRAND}/tray/teamrun/tray-idleTemplate@2x.png`]: "idle template",
  [`${BRAND}/tray/commitline/tray-idle.png`]: "another app's tray"
};

describe("AppIcons", () => {
  afterEach(() => {
    folders.removeAll();
  });

  it("writes TeamRun's brand icon and tray icons under Noldova Desktop's names into the icons folder", async () => {
    const app = folders.create(SAMPLE);

    await AppIcons.writeAsync(app);

    assert.deepEqual([IconAppFolders.read(app, "icon-dark.ico"), IconAppFolders.read(app, "icon-dark-512.png"), IconAppFolders.read(app, "icon-dock-512.png")], ["ico", "png 512", "dock 512"]);
    assert.deepEqual(readdirSync(path.join(app, ...AppIcons.FOLDER.split("/"), "tray")).sort(), ["tray-idle.png", "tray-idleTemplate@2x.png"]);
    assert.deepEqual([IconAppFolders.read(app, "tray", "tray-idle.png"), IconAppFolders.read(app, "tray", "tray-idleTemplate@2x.png")], ["idle", "idle template"]);
    assert.deepEqual(readdirSync(path.join(app, ...AppIcons.FOLDER.split("/"))).sort(), ["icon-dark-512.png", "icon-dark.ico", "icon-dock-512.png", "tray"]);
  });

  it("replaces what an earlier write left, so a file the brand no longer has doesn't stay", async () => {
    const app = folders.create({ ...SAMPLE, [`${AppIcons.FOLDER}/icon-dark-128.png`]: "old", [`${AppIcons.FOLDER}/tray/tray-old.png`]: "old" });

    await AppIcons.writeAsync(app);

    assert.deepEqual([existsSync(path.join(app, AppIcons.FOLDER, "icon-dark-128.png")), existsSync(path.join(app, AppIcons.FOLDER, "tray", "tray-old.png"))], [false, false]);
  });

  it("refuses, naming the file, when the installed brand package lacks one of TeamRun's icons, and writes nothing", async () => {
    const app = folders.create(IconAppFolders.without(SAMPLE, t => t.endsWith("/teamrun-dock-512.png")));

    await assert.rejects(AppIcons.writeAsync(app), (error: unknown) => error instanceof PackageException && error.message.includes("icons/teamrun-dock-512.png"));
    assert.equal(existsSync(path.join(app, AppIcons.FOLDER)), false);
  });

  it("refuses, naming the folder, when the installed brand package has no tray icons for TeamRun, and writes nothing", async () => {
    const app = folders.create(IconAppFolders.without(SAMPLE, t => t.includes("/tray/teamrun/")));

    await assert.rejects(AppIcons.writeAsync(app), (error: unknown) => error instanceof PackageException && error.message === "app/node_modules/@noldova/brand has no icons/tray/teamrun, so the app has no tray icons; pin a version of @noldova/brand that ships them and run npm run lock:app, then npm run install:app.");
    assert.equal(existsSync(path.join(app, AppIcons.FOLDER)), false);
  });

  it("writes the folder that the app's desktop.product.icons names, which Git ignores", () => {
    const manifest: unknown = JSON.parse(readFileSync(path.join(REPOSITORY, "app", "package.json"), "utf8"));
    const ignored = readFileSync(path.join(REPOSITORY, ".gitignore"), "utf8").split(/\r?\n/u);

    assert.equal(JsonFields.read(JsonFields.read(JsonFields.read(manifest, "desktop"), "product"), "icons"), AppIcons.FOLDER);
    assert.ok(ignored.includes(`/app/${AppIcons.FOLDER.split("/")[0]}/`));
  });
});

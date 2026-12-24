/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readlink, stat } from "node:fs/promises";
import { dirname, join, parse, resolve, sep } from "node:path";

import "@noldova/context.core";
import { LinkTarget, LinkTargetKind } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { FileSystemErrors } from "../engine/file-system-errors.js";
import { DriveTargets } from "../projects/drive-targets.js";
import { ShareWalk } from "../projects/share-walk.js";
import { NetworkMounts } from "./network-mounts.js";

export class LinkTargets {
  private readonly platform: string;
  private readonly mounts: NetworkMounts;
  private readonly walk: ShareWalk;

  public constructor(platform: string = process.platform, mounts: NetworkMounts = new NetworkMounts(platform),
    walk: ShareWalk = new ShareWalk(undefined, LinkTargets.askingOnce())) {
    this.platform = platform;
    this.mounts = mounts;
    this.walk = walk;
  }

  public static askingOnce(askAsync: (letter: string) => Promise<string | null> = t => new DriveTargets().findAsync(t)):
    (letter: string) => Promise<string | null> {
    const asked = new Map<string, Promise<string | null>>();
    return letter => {
      const answer = asked.get(letter) ?? askAsync(letter);
      asked.set(letter, answer);
      return answer;
    };
  }

  public async findAsync(folder: string, name: string): Promise<LinkTarget | null> {
    try {
      const path = resolve(folder, await readlink(join(folder, name)));
      return new LinkTarget(path, await this.kindOfAsync(path, folder));
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return null;
    }
  }

  private async kindOfAsync(path: string, folder: string): Promise<LinkTargetKind> {
    try {
      const end = await this.endOfAsync(path, folder);
      if (Object.isNull(end))
        return LinkTargetKind.Unknown;
      return (await stat(end)).isDirectory() ? LinkTargetKind.Folder : LinkTargetKind.File;
    }
    catch (error) {
      if (!FileSystemErrors.isFileSystemError(error))
        throw error;
      return FileSystemErrors.isMissing(error) ? LinkTargetKind.Gone : LinkTargetKind.Unknown;
    }
  }

  private async endOfAsync(path: string, folder: string): Promise<string | null> {
    if (this.platform === Resources.windowsPlatform) {
      const reached = await this.walk.followAsync(path, [folder]);
      return reached.isNear ? reached.path : null;
    }
    const mounts = await this.mounts.readAsync();
    if (Object.isNull(mounts))
      return null;
    const away = new Set(mounts.map(t => LinkTargets.keyOf(t)).filter(t => !`${LinkTargets.keyOf(folder)}${sep}`.startsWith(`${t}${sep}`)));
    let target = path;
    for (let hops = 0; hops <= Resources.maximumLinkHops; hops++) {
      const next = await LinkTargets.pastFirstLinkAsync(target, away);
      if (Object.isNull(next) || next === target)
        return next;
      target = next;
    }
    return null;
  }

  private static async pastFirstLinkAsync(path: string, away: ReadonlySet<string>): Promise<string | null> {
    let current = parse(path).root;
    const parts = path.slice(current.length).split(sep).filter(t => t.length > 0);
    for (const [index, part] of parts.entries()) {
      current = join(current, part);
      if (away.has(LinkTargets.keyOf(current)))
        return null;
      const link = await ShareWalk.readLinkAsync(current);
      if (!Object.isNull(link))
        return resolve(dirname(current), link, ...parts.slice(index + 1));
    }
    return path;
  }

  private static keyOf(path: string): string {
    return path.normalize().toLowerCase();
  }
}

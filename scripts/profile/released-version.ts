/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { JsonFields } from "../totals/json-fields.ts";
import { ProfileException } from "./profile.exception.ts";

export class ReleasedVersion {
  private static readonly RELEASES: string = "https://api.github.com/repos/noldova-com/downloads/releases?per_page=100";
  private static readonly TAG: RegExp = /^teamrun-(\d+)\.(\d+)\.(\d+)$/;
  private static readonly TAG_PREFIX: string = "teamrun-";
  private static readonly COMMIT: RegExp = /Built from noldova-com\/teamrun at ([0-9a-f]{40})\b/;
  private static readonly TIMEOUT: number = 60_000;

  public readonly version: string;
  public readonly commit: string;

  public constructor(version: string, commit: string) {
    this.version = version;
    this.commit = commit;
  }

  public static async readAsync(version: string | null): Promise<ReleasedVersion> {
    const response = await fetch(ReleasedVersion.RELEASES, { signal: AbortSignal.timeout(ReleasedVersion.TIMEOUT) });
    if (!response.ok)
      throw new ProfileException(`GitHub answered ${response.status} for the list of releases.`);
    return ReleasedVersion.find(await response.json(), version);
  }

  public static find(releases: unknown, version: string | null): ReleasedVersion {
    const found = (Array.isArray(releases) ? releases : [])
      .filter(t => ReleasedVersion.TAG.test(String(JsonFields.read(t, "tag_name"))))
      .toSorted((a, b) => ReleasedVersion.compare(String(JsonFields.read(b, "tag_name")), String(JsonFields.read(a, "tag_name"))))
      .find(t => Object.isNull(version) || JsonFields.read(t, "tag_name") === `${ReleasedVersion.TAG_PREFIX}${version}`);
    const tag = JsonFields.read(found, "tag_name");
    if (!Object.isString(tag))
      throw new ProfileException(Object.isNull(version) ? "There is no TeamRun release to compare with." : `There is no release of TeamRun ${version}.`);
    const commit = ReleasedVersion.COMMIT.exec(String(JsonFields.read(found, "body")))?.[1];
    if (Object.isUndefined(commit))
      throw new ProfileException(`The text of the release ${tag} doesn't name the commit it was built from.`);
    return new ReleasedVersion(tag.slice(ReleasedVersion.TAG_PREFIX.length), commit);
  }

  private static compare(first: string, second: string): number {
    return ReleasedVersion.rankOf(first) - ReleasedVersion.rankOf(second);
  }

  private static rankOf(tag: string): number {
    return tag.slice(ReleasedVersion.TAG_PREFIX.length).split(".").reduce((rank, t) => rank * 100_000 + Number(t), 0);
  }
}

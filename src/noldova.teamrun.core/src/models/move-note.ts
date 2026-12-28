/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import type { HandoverNote } from "../services/sustain/handover-note.js";

export class MoveNote {
  public readonly text: string;
  public readonly session: string;
  public readonly full: string | null;
  public readonly resetsAt: string | null;

  public constructor(text: string, session: string, full: string | null, resetsAt: string | null) {
    this.text = text;
    this.session = session;
    this.full = full;
    this.resetsAt = resetsAt;
  }

  public startedJson(isResumed: boolean, handover: HandoverNote | null): JsonObject {
    const isLost = !isResumed && [Resources.sustainSessionKept, Resources.sustainSessionResumed].includes(this.session);
    const session = isLost ? Resources.sustainSessionLost : this.session;
    const isAlone = !isResumed && Object.isNull(handover);
    return { ...this.toJson(), [Resources.sustainSessionField]: isAlone ? Resources.formatSustainWithoutHandover(session) : session,
      ...isResumed || Object.isNull(handover) ? {}
        : { [Resources.sustainHandoverField]: handover.prompt, [Resources.sustainCarriedField]: [...handover.carried],
          ...Object.isNull(handover.reads) ? {} : { [Resources.sustainReadsField]: handover.reads } } };
  }

  public toJson(): JsonObject {
    return { source: Resources.sustainSource, [Resources.sustainSessionField]: null,
      ...Object.isNull(this.full) || Object.isNull(this.resetsAt) ? {}
        : { [Resources.sustainFullField]: this.full, [Resources.sustainResetsAtField]: this.resetsAt } };
  }
}

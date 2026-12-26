/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlTransaction } from "@noldova/context.data.sql";
import type {
  ProviderModelList, Teammate, TeammateCreateParams, TeammateUpdateParams, TeammateIdParams
} from "@noldova/teamrun.protocol";

import type { MovedTeammate } from "../models/moved-teammate.js";

export interface ITeammatesService {
  listAsync(transaction?: SqlTransaction): Promise<readonly Teammate[]>;
  findAsync(teammateId: string | null, transaction?: SqlTransaction): Promise<Teammate | null>;
  createAsync(params: TeammateCreateParams): Promise<Teammate>;
  updateAsync(params: TeammateUpdateParams, checked?: Teammate | null,
    movingAsync?: (current: Teammate, next: Teammate, transaction: SqlTransaction) => Promise<MovedTeammate>): Promise<Teammate>;
  keepExactModelsAsync(providerId: string, list: ProviderModelList): Promise<boolean>;
  clearUnlistedAsync(providerId: string, list: ProviderModelList): Promise<readonly Teammate[]>;
  deleteAsync(params: TeammateIdParams): Promise<readonly string[]>;
}

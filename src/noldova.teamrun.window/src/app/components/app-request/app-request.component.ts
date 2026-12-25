/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type InputSignal, input } from "@angular/core";

import { Resources } from "../../../resources";
import type { AppRequest } from "../../models/app-request";

@Component({
  selector: "nol-teamrun-app-request",
  templateUrl: "./app-request.component.html",
  styleUrl: "./app-request.component.css"
})
export class AppRequestComponent {
  public readonly request: InputSignal<AppRequest> = input.required<AppRequest>();

  protected readonly resources: typeof Resources = Resources;
}

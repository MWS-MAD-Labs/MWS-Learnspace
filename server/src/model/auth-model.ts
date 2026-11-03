import type { HubSessionClaims } from "mws-central-auth/server";
import type { AccessDecision, AccessDenialReason } from "../constants/auth";
import type { UserResponse } from "./user-model";

export type AccessResult =
  | {
      decision: AccessDecision.ALLOWED;
      role: string;
      permissions: string[];
      version: number;
    }
  | { decision: AccessDecision.DENIED; reason: AccessDenialReason }
  | { decision: AccessDecision.UNAVAILABLE };

export type CachedPrincipal =
  | { decision: AccessDecision.ALLOWED; user: UserResponse }
  | { decision: AccessDecision.DENIED };

export type AuthPrincipal = {
  user: UserResponse;
  claims: HubSessionClaims;
};

export type MeResponse = Omit<UserResponse, "unit_central_id"> & {
  hub: { home_url: string; refresh_url: string };
  expires_in: number;
};

import { UserStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { toUserResponse, type UserResponse } from "../model/user-model";

type HubUserInput = {
  personId: string;
  fullName?: string | null;
  email: string;
  role: string;
  permissions: string[];
  entitlementVersion: number;
  // undefined: not known right now, so the stored unit stays. null: the person has no unit.
  unitCentralId?: string | null;
};

export class UserService {
  static async upsertFromHub(input: HubUserInput): Promise<UserResponse> {
    const data = {
      email: input.email,
      ...(input.fullName !== undefined ? { full_name: input.fullName } : {}),
      role: input.role,
      permissions: input.permissions,
      status: UserStatus.ACTIVE,
      entitlement_version: input.entitlementVersion,
      last_login_at: new Date(),
      ...(input.unitCentralId !== undefined ? { unit_central_id: input.unitCentralId } : {}),
    };

    const user = await prismaClient.user.upsert({
      where: { central_person_id: input.personId },
      create: { central_person_id: input.personId, ...data },
      update: data,
    });
    return toUserResponse(user);
  }

  static async disable(personId: string) {
    await prismaClient.user.updateMany({
      where: { central_person_id: personId, status: UserStatus.ACTIVE },
      data: { status: UserStatus.DISABLED },
    });
  }
}

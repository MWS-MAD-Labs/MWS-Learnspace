import { UserStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { toUserResponse, type UserResponse } from "../model/user-model";

type HubUserInput = {
  personId: string;
  email: string;
  role: string;
  permissions: string[];
  entitlementVersion: number;
};

export class UserService {
  static async upsertFromHub(input: HubUserInput): Promise<UserResponse> {
    const data = {
      email: input.email,
      role: input.role,
      permissions: input.permissions,
      status: UserStatus.ACTIVE,
      entitlement_version: input.entitlementVersion,
      last_login_at: new Date(),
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

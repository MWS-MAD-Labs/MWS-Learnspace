import type { User, UserStatus } from "../generated/prisma/client";

export type UserResponse = {
  id: string;
  full_name: string | null;
  email: string;
  role: string;
  permissions: string[];
  status: UserStatus;
  unit_central_id: string | null;
};

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    permissions: user.permissions,
    status: user.status,
    unit_central_id: user.unit_central_id,
  };
}

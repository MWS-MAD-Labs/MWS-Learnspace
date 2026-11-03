import type { User, UserStatus } from "../generated/prisma/client";

export type UserResponse = {
  id: string;
  email: string;
  role: string;
  permissions: string[];
  status: UserStatus;
};

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    permissions: user.permissions,
    status: user.status,
  };
}

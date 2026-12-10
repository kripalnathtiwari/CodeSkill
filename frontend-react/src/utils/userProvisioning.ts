import axios from "axios";
import { getApiUrl } from "./apiConfig";

export interface ProvisionUserInput {
  name?: string;
  email: string;
  phoneNumber?: string;
  role: "STUDENT" | "INSTRUCTOR" | "COLLEGE_ADMIN" | "ADMIN";
}

/**
 * Provisions user accounts in PostgreSQL with the default "Welcome" password
 * when admin or college admin adds students, trainers, or school admins.
 */
export async function provisionUsersWithDefaultPassword(users: ProvisionUserInput[]) {
  const validUsers = users
    .filter((u) => u.email && u.email.includes("@"))
    .map((u) => ({
      name: u.name?.trim() || "User",
      email: u.email.trim(),
      phoneNumber: u.phoneNumber?.trim() || undefined,
      role: u.role,
      password: "Welcome",
    }));

  if (validUsers.length === 0) return;

  const token = localStorage.getItem("accessToken");
  if (!token) return;

  await axios.post(
    getApiUrl("/api/v1/auth/users/bulk"),
    { users: validUsers },
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

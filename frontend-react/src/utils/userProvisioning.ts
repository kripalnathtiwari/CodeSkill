import axios from "axios";
import { getApiUrl } from "./apiConfig";

export interface ProvisionUserInput {
  name?: string;
  email: string;
  phoneNumber?: string;
  role: "STUDENT" | "INSTRUCTOR" | "COLLEGE_ADMIN" | "ADMIN";
}

export interface ProvisionResult {
  ok: boolean;
  error?: string;
}

/**
 * Provisions user accounts in PostgreSQL with the default "Welcome" password
 * when admin or college admin adds students, trainers, or school admins.
 */
export async function provisionUsersWithDefaultPassword(
  users: ProvisionUserInput[]
): Promise<ProvisionResult> {
  const validUsers = users
    .filter((u) => u.email && u.email.includes("@"))
    .map((u) => ({
      name: u.name?.trim() || "User",
      email: u.email.trim(),
      phoneNumber: u.phoneNumber?.trim() || undefined,
      role: u.role,
      password: "Welcome",
    }));

  if (validUsers.length === 0) return { ok: true };

  const token = localStorage.getItem("accessToken");
  if (!token) {
    return {
      ok: false,
      error: "Missing admin login token. Please log in again before adding users.",
    };
  }

  try {
    await axios.post(
      getApiUrl("/api/v1/auth/users/bulk"),
      { users: validUsers },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return { ok: true };
  } catch (err: any) {
    const message =
      err?.response?.data?.error ||
      err?.message ||
      "Backend server could not be reached to save user login credentials.";
    console.warn("User provisioning failed:", message);
    return { ok: false, error: message };
  }
}

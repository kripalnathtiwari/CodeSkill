import { Request, Response } from "express";
import { AuthenticatedRequest, invalidateLocalSession } from "../middlewares/authMiddleware";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import prisma from "../config/db";
import logger from "../config/logger";
import axios from "axios";
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";
import redis from "../config/redis";
import { getOrSetCache, invalidateCacheKey, respondWithCachedJson } from "../middlewares/cacheMiddleware";
import { CorrelatedRequest } from "../middlewares/requestIdMiddleware";
import { enqueueOtpEmail, enqueueTransactionalEmail } from "../queues/emailQueue";
import { emitForceLogout } from "../sockets/socketServer";

const JWT_SECRET = process.env.JWT_SECRET || "supersecretkey";
const REFRESH_SECRET = process.env.REFRESH_SECRET || "superrefreshkey";
const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET || "1x0000000000000000000000000000000AA";
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "864589755138-jvprisoib74mp9ee9pt7kaqinmtjvm9m.apps.googleusercontent.com";
const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

async function verifyTurnstile(token: string) {
  if (!token) return false;
  
  // Bypass captcha strictly in local development or if using dummy testing keys
  if (process.env.NODE_ENV === "development" || TURNSTILE_SECRET === "1x0000000000000000000000000000000AA") {
    return true;
  }

  try {
    const params = new URLSearchParams();
    params.append('secret', TURNSTILE_SECRET);
    params.append('response', token);
    const response = await axios.post("https://challenges.cloudflare.com/turnstile/v0/siteverify", params.toString(), {
      headers: { "Content-Type": "application/x-www-form-urlencoded" }
    });
    return response.data.success;
  } catch (err) {
    return false;
  }
}

export class AuthController {
  private static readonly DEFAULT_ADMIN_CREATED_PASSWORD = "Welcome";
  private static readonly ALLOWED_ROLES = new Set(["STUDENT", "INSTRUCTOR", "COLLEGE_ADMIN", "ADMIN"]);
  private static readonly ROLE_ALIASES: Record<string, string> = {
    TRAINER: "INSTRUCTOR",
    TUTOR: "INSTRUCTOR",
    SCHOOL: "COLLEGE_ADMIN",
    COLLEGE: "COLLEGE_ADMIN",
  };

  private static resolveRole(role: unknown, requesterRole?: string): string {
    if (requesterRole === "COLLEGE_ADMIN") {
      return "STUDENT";
    }
    const raw = typeof role === "string" ? role.toUpperCase().trim() : "STUDENT";
    const mapped = AuthController.ROLE_ALIASES[raw] || raw;
    return AuthController.ALLOWED_ROLES.has(mapped) ? mapped : "STUDENT";
  }

  private static resolveNameParts(name?: string, firstName?: string, lastName?: string) {
    const trimmedName = typeof name === "string" ? name.trim() : "";
    const parts = trimmedName ? trimmedName.split(/\s+/) : [];
    const resolvedFirstName = (typeof firstName === "string" && firstName.trim()) || parts[0] || "";
    const resolvedLastName =
      typeof lastName === "string" ? lastName.trim() : parts.slice(1).join(" ").trim();
    return { firstName: resolvedFirstName, lastName: resolvedLastName };
  }

  private static formatAdminUser(user: {
    id: string;
    email: string;
    role: string;
    status: string;
    phoneNumber: string | null;
    createdAt: Date;
    lastLoginAt: Date | null;
    profile: { firstName: string; lastName: string } | null;
  }) {
    const fullName = user.profile
      ? `${user.profile.firstName} ${user.profile.lastName}`.trim()
      : "Unknown User";
    return {
      id: user.id,
      name: fullName || "Unknown User",
      email: user.email,
      role: user.role,
      status: user.status === "BANNED" ? "banned" : "active",
      phoneNumber: user.phoneNumber || "—",
      joined: user.createdAt.toISOString().split("T")[0],
      section: "New User",
      lastLoginAt: user.lastLoginAt,
    };
  }

  /**
   * Revoke all existing active sessions for a user, emit force-logout via Socket.IO,
   * and invalidate Redis session keys.
   */
  private static async revokeExistingSessions(userId: string, email?: string): Promise<void> {
    // Find all active sessions for the user
    const activeSessions = await prisma.deviceSession.findMany({
      where: { userId, isActive: true },
      select: { id: true, sessionId: true },
    });

    if (activeSessions.length > 0) {
      // Deactivate all existing sessions atomically
      await prisma.deviceSession.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });

      // Invalidate Redis session keys
      if (redis) {
        const pipeline = redis.pipeline();
        for (const session of activeSessions) {
          pipeline.set(`session:${session.sessionId}`, "revoked", "EX", 86400); // Keep revoked state for 24h
          invalidateLocalSession(session.sessionId);
        }
        try {
          await pipeline.exec();
        } catch (redisErr: any) {
          logger.warn(`Redis session revocation failed: ${redisErr.message}`);
        }
      }

      // Emit force-logout via Socket.IO to both user ID and email channels
      emitForceLogout(userId, "Your account has been logged in on another device.", email);
    }
  }

  /**
   * Create a new session, generate tokens with sessionId, and cache in Redis.
   */
  private static async createSessionAndTokens(
    user: { id: string; email: string; role: string },
    req: Request
  ): Promise<{ accessToken: string; refreshToken: string; sessionId: string }> {
    const sessionId = crypto.randomUUID();

    // Generate Access Token with sessionId (Valid for 7d)
    const accessToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role, sessionId },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    // Generate Refresh Token with sessionId (Valid for 7 days)
    const refreshToken = jwt.sign(
      { id: user.id, sessionId },
      REFRESH_SECRET,
      { expiresIn: "7d" }
    );

    // Create session record and update lastLoginAt atomically
    await prisma.$transaction([
      prisma.deviceSession.create({
        data: {
          userId: user.id,
          sessionId,
          refreshToken,
          isActive: true,
          userAgent: req.headers["user-agent"],
          ipAddress: req.ip,
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      }),
    ]);

    // Cache active session and user metadata in Redis (7 days TTL) for sub-2ms authentication
    if (redis) {
      try {
        await redis.set(
          `session:${sessionId}`,
          JSON.stringify({
            status: "active",
            user: { id: user.id, email: user.email, role: user.role }
          }),
          "EX",
          604800
        );
      } catch (redisErr: any) {
        logger.warn(`Redis session cache failed: ${redisErr.message}`);
      }
    }

    return { accessToken, refreshToken, sessionId };
  }

  public static async register(req: Request, res: Response) {
    const { password, firstName, lastName, role, cfToken, phoneNumber } = req.body;
    const email = req.body.email?.toLowerCase();

    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({ error: "Missing required profile fields" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    const isHuman = await verifyTurnstile(cfToken);
    if (!isHuman) {
      return res.status(400).json({ error: "Captcha verification failed" });
    }

    try {
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        return res.status(409).json({ error: "User with this email already registered" });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          phoneNumber,
          role: role === "ADMIN" || role === "INSTRUCTOR" ? role : "STUDENT",
          profile: {
            create: {
              firstName,
              lastName,
            },
          },
        },
        include: {
          profile: true,
        },
      });

      // Dispatch welcome email asynchronously via BullMQ without blocking registration response
      enqueueTransactionalEmail({
        kind: "welcome",
        to: user.email,
        userId: user.id,
        userName: firstName,
        idempotencyKey: `welcome-${user.id}`,
        requestId: (req as CorrelatedRequest).requestId,
      }).catch((qErr) => logger.warn(`Welcome email enqueue failed: ${qErr.message}`));

      invalidateCacheKey("cache:/api/v1/admin/dashboard-stats").catch(() => {});

      logger.info(`User registered successfully: ${user.id}`);
      return res.status(201).json({
        message: "User account created successfully",
        userId: user.id,
      });
    } catch (err: any) {
      logger.error(`Register logic failed: ${err.message}`);
      return res.status(500).json({ error: "Register internal database issue" });
    }
  }

  public static async login(req: Request, res: Response) {
    const { password, cfToken } = req.body;
    const email = req.body.email?.toLowerCase().trim();

    if (!email || !password) {
      return res.status(400).json({ error: "Missing email or password" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    // Note: Mock admin and instructor logins bypass this in frontend, but for real logins we check captcha
    const isHuman = await verifyTurnstile(cfToken);
    if (!isHuman) {
      return res.status(400).json({ error: "Captcha verification failed" });
    }

    try {
      const user = await prisma.user.findUnique({
        where: { email },
        include: { profile: true },
      });

      if (!user || !user.passwordHash) {
        return res.status(401).json({ error: "Invalid email credentials or password" });
      }

      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
      if (!isPasswordValid) {
        return res.status(401).json({ error: "Invalid email credentials or password" });
      }

      // Single Active Device: Revoke all existing sessions before creating new one
      await AuthController.revokeExistingSessions(user.id, user.email);

      // Create new session with tokens
      const { accessToken, refreshToken } = await AuthController.createSessionAndTokens(
        { id: user.id, email: user.email, role: user.role },
        req
      );

      logger.info(`User authenticated: ${user.id}`);
      return res.status(200).json({
        message: "Login successful",
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          profile: user.profile,
        },
      });
    } catch (err: any) {
      logger.error(`Login logic failed: ${err.message}`);
      return res.status(500).json({ error: "Login internal database issue", details: err.message || String(err) });
    }
  }

  public static async googleAuth(req: Request, res: Response) {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ error: "No Google token provided" });
    }

    try {
      let email: string;
      let firstName: string;
      let lastName: string;

      try {
        const ticket = await googleClient.verifyIdToken({
          idToken: token,
          audience: GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        if (!payload || !payload.email) {
          return res.status(400).json({ error: "Invalid Google token payload" });
        }
        email = payload.email.toLowerCase();
        firstName = payload.given_name || "Google";
        lastName = payload.family_name || "User";
      } catch (idTokenErr) {
        // Fallback: If token is an OAuth access_token from useGoogleLogin custom button
        const userInfoRes = await axios.get("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!userInfoRes.data || !userInfoRes.data.email) {
          throw new Error("Invalid Google access token or ID token");
        }
        email = userInfoRes.data.email.toLowerCase();
        firstName = userInfoRes.data.given_name || "Google";
        lastName = userInfoRes.data.family_name || "User";
      }

      let user = await prisma.user.findUnique({
        where: { email },
        include: { profile: true },
      });

      if (!user) {
        // Create user if they don't exist
        user = await prisma.user.create({
          data: {
            email,
            passwordHash: "", // No password for Google auth
            role: "STUDENT",
            profile: {
              create: {
                firstName,
                lastName,
              },
            },
          },
          include: {
            profile: true,
          },
        });
      }

      // Single Active Device: Revoke all existing sessions before creating new one
      await AuthController.revokeExistingSessions(user.id, user.email);

      // Create new session with tokens
      const { accessToken, refreshToken } = await AuthController.createSessionAndTokens(
        { id: user.id, email: user.email, role: user.role },
        req
      );

      logger.info(`User authenticated via Google: ${user.id}`);
      return res.status(200).json({
        message: "Google Login successful",
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          profile: user.profile,
        },
      });
    } catch (err: any) {
      logger.error(`Google auth failed: ${err.message}`);
      return res.status(500).json({ error: "Google Authentication failed", details: err.message || String(err) });
    }
  }

  public static async refresh(req: Request, res: Response) {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: "Refresh token is missing" });
    }

    try {
      // Find refresh token session in Database
      const session = await prisma.deviceSession.findUnique({
        where: { refreshToken },
        include: { user: { include: { profile: true } } },
      });

      if (!session) {
        return res.status(403).json({ error: "Session expired or invalid token" });
      }

      // Check if session is still active (single-device enforcement)
      if (!session.isActive) {
        return res.status(401).json({
          error: "Your account has been logged in on another device.",
          code: "SESSION_REVOKED",
        });
      }

      // Verify JWT signature
      const decoded = jwt.verify(refreshToken, REFRESH_SECRET) as { id: string; sessionId?: string };

      if (decoded.id !== session.userId) {
        return res.status(403).json({ error: "Token tampering detected" });
      }

      // Refresh Access Token with sessionId
      const accessToken = jwt.sign(
        {
          id: session.user.id,
          email: session.user.email,
          role: session.user.role,
          sessionId: session.sessionId,
        },
        JWT_SECRET,
        { expiresIn: "7d" }
      );

      // Update lastActive
      await prisma.deviceSession.update({
        where: { id: session.id },
        data: { lastActive: new Date() },
      });

      return res.status(200).json({
        accessToken,
        user: {
          id: session.user.id,
          email: session.user.email,
          role: session.user.role,
          profile: session.user.profile,
        },
      });
    } catch (err: any) {
      logger.error(`Token refresh failed: ${err.message}`);
      return res.status(403).json({ error: "Refresh token has expired" });
    }
  }

  public static async logout(req: Request, res: Response) {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: "Refresh token is missing" });
    }

    try {
      // Find the session to get sessionId before deleting
      const session = await prisma.deviceSession.findUnique({
        where: { refreshToken },
        select: { id: true, sessionId: true },
      });

      if (session) {
        invalidateLocalSession(session.sessionId);
        // Invalidate Redis cache
        if (redis) {
          try {
            await redis.del(`session:${session.sessionId}`);
          } catch (redisErr: any) {
            logger.warn(`Redis session cleanup on logout failed: ${redisErr.message}`);
          }
        }

        // Delete session from DB
        await prisma.deviceSession.delete({
          where: { id: session.id },
        });
      }

      return res.status(200).json({ message: "Logout successful" });
    } catch (err: any) {
      logger.error(`Logout failed: ${err.message}`);
      // Return 200 anyway for client state cleanup
      return res.status(200).json({ message: "Logout processed" });
    }
  }

  public static async getAllUsers(req: Request, res: Response) {
    try {
      const users = await prisma.user.findMany({
        include: { profile: true },
        orderBy: { createdAt: "desc" },
      });

      const [collegeStudents, collegeCourseStudents] = await Promise.all([
        prisma.collegeStudent.findMany({ select: { email: true } }),
        prisma.collegeCourseStudent.findMany({ select: { email: true } })
      ]);
      const collegeStudentEmails = new Set([
        ...collegeStudents.map(cs => cs.email.toLowerCase().trim()),
        ...collegeCourseStudents.map(ccs => ccs.email.toLowerCase().trim())
      ]);

      const formattedUsers = users
        .filter(user => !collegeStudentEmails.has(user.email.toLowerCase().trim()))
        .map(user => AuthController.formatAdminUser(user));

      return res.status(200).json(formattedUsers);
    } catch (err: any) {
      logger.error(`Get all users failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to fetch users" });
    }
  }

  public static async createUser(req: AuthenticatedRequest, res: Response) {
    const { name, firstName, lastName, phoneNumber, role, password } = req.body;
    const email = typeof req.body.email === "string" ? req.body.email.toLowerCase().trim() : "";
    const resolvedName = AuthController.resolveNameParts(name, firstName, lastName);

    if (!email || !resolvedName.firstName) {
      return res.status(400).json({ error: "Name and email are required" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    try {
      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        return res.status(409).json({ error: "A user with this email already exists" });
      }

      const rawPassword =
        typeof password === "string" && password.trim().length > 0
          ? password
          : AuthController.DEFAULT_ADMIN_CREATED_PASSWORD;
      const passwordHash = await bcrypt.hash(rawPassword, 12);

      const resolvedRole = AuthController.resolveRole(role, req.user?.role);

      const user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          phoneNumber: typeof phoneNumber === "string" && phoneNumber.trim() ? phoneNumber.trim() : null,
          role: resolvedRole,
          profile: {
            create: {
              firstName: resolvedName.firstName,
              lastName: resolvedName.lastName,
            },
          },
        },
        include: {
          profile: true,
        },
      });

      invalidateCacheKey("cache:/api/v1/admin/dashboard-stats").catch(() => {});
      logger.info(`Admin created user: ${user.id} (${user.role})`);

      return res.status(201).json({
        message: "User created successfully",
        user: AuthController.formatAdminUser(user),
      });
    } catch (err: any) {
      logger.error(`Admin create user failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to create user" });
    }
  }

  public static async bulkCreateUsers(req: AuthenticatedRequest, res: Response) {
    const incomingUsers = Array.isArray(req.body?.users) ? req.body.users : null;
    if (!incomingUsers || incomingUsers.length === 0) {
      return res.status(400).json({ error: "Users array is required" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const candidateEmails = incomingUsers
      .map((u: any) => (typeof u?.email === "string" ? u.email.toLowerCase().trim() : ""))
      .filter((e: string) => emailRegex.test(e));

    try {
      const existingUsers = await prisma.user.findMany({
        where: { email: { in: candidateEmails } },
        select: { id: true, email: true, passwordHash: true },
      });
      const existingByEmail = new Map(
        existingUsers.map((u) => [u.email.toLowerCase().trim(), u])
      );
      const defaultPasswordHash = await bcrypt.hash(
        AuthController.DEFAULT_ADMIN_CREATED_PASSWORD,
        12
      );

      const createdUsers: ReturnType<typeof AuthController.formatAdminUser>[] = [];
      let skippedCount = 0;

      for (const entry of incomingUsers) {
        const email = typeof entry?.email === "string" ? entry.email.toLowerCase().trim() : "";
        if (!email || !emailRegex.test(email)) {
          skippedCount++;
          continue;
        }

        const existing = existingByEmail.get(email);
        if (existing) {
          if (!existing.passwordHash) {
            await prisma.user.update({
              where: { id: existing.id },
              data: { passwordHash: defaultPasswordHash },
            });
          }
          skippedCount++;
          continue;
        }

        const resolvedName = AuthController.resolveNameParts(
          entry?.name,
          entry?.firstName,
          entry?.lastName
        );
        if (!resolvedName.firstName) {
          resolvedName.firstName = "User";
        }

        const rawPassword =
          typeof entry?.password === "string" && entry.password.trim().length > 0
            ? entry.password
            : null;
        const passwordHash = rawPassword
          ? await bcrypt.hash(rawPassword, 12)
          : defaultPasswordHash;

        const resolvedRole = AuthController.resolveRole(entry?.role, req.user?.role);

        existingByEmail.set(email, { id: "", email, passwordHash });
        const created = await prisma.user.create({
          data: {
            email,
            passwordHash,
            phoneNumber:
              typeof entry?.phoneNumber === "string" && entry.phoneNumber.trim()
                ? entry.phoneNumber.trim()
                : null,
            role: resolvedRole,
            profile: {
              create: {
                firstName: resolvedName.firstName,
                lastName: resolvedName.lastName,
              },
            },
          },
          include: {
            profile: true,
          },
        });

        createdUsers.push(AuthController.formatAdminUser(created));
      }

      if (createdUsers.length > 0) {
        invalidateCacheKey("cache:/api/v1/admin/dashboard-stats").catch(() => {});
      }

      return res.status(201).json({
        createdUsers,
        skippedCount,
      });
    } catch (err: any) {
      logger.error(`Admin bulk create users failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to import users" });
    }
  }

  public static async updateProfile(req: AuthenticatedRequest, res: Response) {
    const { firstName, lastName, phoneNumber } = req.body;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      // Update phone number on User model if provided
      if (phoneNumber !== undefined) {
        await prisma.user.update({
          where: { id: userId },
          data: { phoneNumber },
        });
      }

      // Update name on Profile model if provided
      if (firstName !== undefined || lastName !== undefined) {
        const updateData: any = {};
        if (firstName !== undefined) updateData.firstName = firstName;
        if (lastName !== undefined) updateData.lastName = lastName;

        await prisma.profile.update({
          where: { userId },
          data: updateData,
        });
      }

      return res.status(200).json({ message: "Profile updated successfully" });
    } catch (err: any) {
      logger.error(`Failed to update profile: ${err.message}`);
      return res.status(500).json({ error: "Failed to update profile" });
    }
  }

  public static async updateUserRole(req: Request, res: Response) {
    const { userId } = req.params;
    const { role } = req.body;

    if (!role) {
      return res.status(400).json({ error: "Role is required" });
    }

    try {
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: { role },
        select: { id: true },
      });
      // Invalidate any active cached sessions so updated role takes effect immediately
      const sessions = await prisma.deviceSession.findMany({
        where: { userId: updatedUser.id, isActive: true },
        select: { sessionId: true },
      });
      sessions.forEach((s) => invalidateLocalSession(s.sessionId || undefined));
      if (redis && sessions.length > 0) {
        const keys = sessions.map((s) => `session:${s.sessionId}`).filter(Boolean);
        if (keys.length > 0) redis.del(...keys).catch(() => {});
      }
      return res.status(200).json({ message: "Role updated successfully" });
    } catch (err: any) {
      logger.error(`Failed to update role: ${err.message}`);
      return res.status(500).json({ error: "Failed to update role" });
    }
  }

  public static async deleteUser(req: Request, res: Response) {
    const { userId } = req.params;
    const adminId = (req as any).user?.id;

    try {
      const userToArchive = await prisma.user.findUnique({
        where: { id: userId },
        include: { profile: true }
      });

      if (!userToArchive) {
        return res.status(404).json({ error: "User not found" });
      }

      await prisma.archiveRecord.create({
        data: {
          entityType: 'USER',
          originalId: userToArchive.id,
          data: JSON.stringify(userToArchive),
          deletedBy: adminId
        }
      });

      await prisma.user.delete({
        where: { id: userId }
      });

      return res.status(204).send();
    } catch (err: any) {
      logger.error(`Failed to delete user: ${err.message}`);
      return res.status(500).json({ error: "Failed to delete user", details: err.message || String(err) });
    }
  }

  public static async requestOtp(req: Request, res: Response) {
    const email = req.body.email?.toLowerCase();
    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        // Return 200 to prevent email enumeration, but don't actually send
        return res.status(200).json({ message: "If that email exists, an OTP has been sent." });
      }

      // Generate 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();

      // Store in Redis (5 mins expiration) or Fallback to Database
      let redisSuccess = false;
      if (redis) {
        try {
          await redis.setex(`otp:${email}`, 300, otp);
          redisSuccess = true;
        } catch (redisErr: any) {
          logger.warn(`Redis setex failed (${redisErr.message}), falling back to database for OTP`);
        }
      }

      if (!redisSuccess) {
        await prisma.user.update({
          where: { email },
          data: { forgotPasswordToken: `OTP:${otp}:${Date.now() + 300000}` } // store OTP with 5m expiry
        });
      }

      // Enqueue high-priority OTP email job (worker enforces OTP TTL + Brevo rate limit)
      await enqueueOtpEmail({
        to: email,
        otp,
        requestId: (req as CorrelatedRequest).requestId,
      });

      return res.status(200).json({ message: "OTP sent successfully" });
    } catch (err: any) {
      logger.error(`Request OTP failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to request OTP" });
    }
  }

  public static async verifyOtp(req: Request, res: Response) {
    const { otp } = req.body;
    const email = req.body.email?.toLowerCase();
    if (!email || !otp) {
      return res.status(400).json({ error: "Email and OTP are required" });
    }

    try {
      let isValidOtp = false;

      if (redis) {
        try {
          const storedOtp = await redis.get(`otp:${email}`);
          if (storedOtp && storedOtp === otp) {
            isValidOtp = true;
            await redis.del(`otp:${email}`);
          }
        } catch (redisErr: any) {
          logger.warn(`Redis get failed (${redisErr.message}), falling back to database for OTP check`);
        }
      }
      
      // If not valid yet (either Redis failed, or not found in Redis, or Redis is null), check DB
      if (!isValidOtp) {
        const user = await prisma.user.findUnique({ where: { email } });
        if (user && user.forgotPasswordToken && user.forgotPasswordToken.startsWith("OTP:")) {
          const parts = user.forgotPasswordToken.split(":");
          if (parts.length === 3 && parts[1] === otp && parseInt(parts[2], 10) > Date.now()) {
            isValidOtp = true;
          }
        }
      }

      if (!isValidOtp) {
        return res.status(400).json({ error: "Invalid or expired OTP" });
      }

      // Generate a short-lived reset token
      const resetToken = crypto.randomBytes(32).toString("hex");

      await prisma.user.update({
        where: { email },
        data: { forgotPasswordToken: resetToken },
      });

      return res.status(200).json({
        message: "OTP verified successfully",
        resetToken
      });
    } catch (err: any) {
      logger.error(`Verify OTP failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to verify OTP" });
    }
  }

  public static async resetPassword(req: Request, res: Response) {
    const { resetToken, newPassword } = req.body;
    const email = req.body.email?.toLowerCase();
    if (!email || !resetToken || !newPassword) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    try {
      const user = await prisma.user.findUnique({ where: { email } });

      if (!user || user.forgotPasswordToken !== resetToken) {
        return res.status(400).json({ error: "Invalid or expired reset token" });
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);

      await prisma.user.update({
        where: { email },
        data: {
          passwordHash,
          forgotPasswordToken: null // Clear token after use
        },
      });

      logger.info(`Password reset for user: ${user.id}`);
      return res.status(200).json({ message: "Password has been successfully reset" });
    } catch (err: any) {
      logger.error(`Reset Password failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to reset password" });
    }
  }

  public static async logActivity(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    const { action } = req.body;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    if (!action) {
      return res.status(400).json({ error: "Action is required" });
    }

    try {
      await prisma.userActivityLog.create({
        data: {
          userId,
          action,
          ipAddress: req.ip,
        }
      });
      return res.status(200).json({ success: true });
    } catch (err: any) {
      logger.error(`Log activity failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to log activity" });
    }
  }

  public static async getDashboardStats(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    try {
      // 1. Coding Stats
      const codingTotal = await prisma.question.count({ where: { type: { not: "MCQ" } } });
      const codingEasyTotal = await prisma.question.count({ where: { type: { not: "MCQ" }, difficulty: "EASY" } });
      const codingMediumTotal = await prisma.question.count({ where: { type: { not: "MCQ" }, difficulty: "MEDIUM" } });
      const codingHardTotal = await prisma.question.count({ where: { type: { not: "MCQ" }, difficulty: "HARD" } });

      // Get solved by current user
      const solvedSubmissions = await prisma.submission.findMany({
        where: {
          userId,
          status: "ACCEPTED",
          question: { type: { not: "MCQ" } }
        },
        include: { question: true },
        distinct: ['questionId']
      });

      const codingSolved = solvedSubmissions.length;
      let easySolved = 0, mediumSolved = 0, hardSolved = 0;
      solvedSubmissions.forEach(sub => {
        const diff = sub.question.difficulty?.toUpperCase();
        if (diff === "EASY") easySolved++;
        else if (diff === "MEDIUM") mediumSolved++;
        else if (diff === "HARD") hardSolved++;
      });

      // 2. MCQ Stats
      const mcqQuestionTotal = await prisma.question.count({ where: { type: "MCQ" } });
      const aptitudeTotal = await prisma.aptitudeProblem.count();
      const mcqTotal = mcqQuestionTotal + aptitudeTotal;
      
      const mcqSubmissions = await prisma.submission.findMany({
        where: {
          userId,
          question: { type: "MCQ" }
        },
        distinct: ['questionId']
      });
      
      const mcqSolved = mcqSubmissions.length;
      const mcqCorrect = mcqSubmissions.filter(s => s.status === "ACCEPTED").length;

      return res.status(200).json({
        coding: {
          total: codingTotal,
          solved: codingSolved,
          easy: { total: codingEasyTotal, solved: easySolved },
          medium: { total: codingMediumTotal, solved: mediumSolved },
          hard: { total: codingHardTotal, solved: hardSolved }
        },
        mcq: {
          total: mcqTotal,
          solved: mcqSolved,
          correct: mcqCorrect
        }
      });

    } catch (err: any) {
      logger.error(`Get dashboard stats failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to fetch dashboard stats" });
    }
  }

  public static async getUserProgress(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const cacheKey = `cache:user-progress:${userId}`;

    try {
      return await respondWithCachedJson(req, res, {
        key: cacheKey,
        ttlSeconds: 60,
        cacheControl: "private, no-cache",
        loader: async () => {
          // Run all independent DB reads concurrently
          const [existingSyncRecord, dbEnrollments, dbSubmissions, dbTestAttempts] = await Promise.all([
            prisma.userProgressSync.findUnique({
              where: { userId },
            }),
            prisma.enrollment.findMany({
              where: { studentId: userId },
              select: {
                courseId: true,
                createdAt: true,
                course: { select: { title: true } },
              },
            }),
            prisma.submission.findMany({
              where: { userId },
              orderBy: { createdAt: "desc" },
              select: {
                questionId: true,
                status: true,
                createdAt: true,
                question: {
                  select: { difficulty: true, type: true, tags: true },
                },
              },
            }),
            prisma.testAttempt.findMany({
              where: {
                userId,
                status: { in: ["SUBMITTED", "GRADED", "PUBLISHED", "COMPLETED"] },
              },
              orderBy: { createdAt: "desc" },
              select: {
                id: true,
                testId: true,
                score: true,
                maxScore: true,
                endTime: true,
                createdAt: true,
                test: {
                  select: {
                    title: true,
                    _count: { select: { questions: true } },
                  },
                },
              },
            }),
          ]);

          let syncRecord = existingSyncRecord;
          if (!syncRecord) {
            syncRecord = await prisma.userProgressSync.upsert({
              where: { userId },
              create: {
                userId,
                dsaSolved: [],
                aptitudeAnalytics: [],
                otherAnalytics: [],
                testScores: [],
                enrolledCourses: [],
                dailyProgress: {},
              },
              update: {},
            });
          }

          // Deduplicate latest/best submission status per questionId
          const codingByQuestion = new Map<
            string,
            {
              id: string;
              topic: string;
              difficulty: string;
              correct: boolean;
              attemptedAt: string;
              type: string;
            }
          >();
          const acceptedCodingIds: string[] = [];

          for (const sub of dbSubmissions) {
            const isAccepted = sub.status === "ACCEPTED";
            if (isAccepted && !acceptedCodingIds.includes(sub.questionId)) {
              acceptedCodingIds.push(sub.questionId);
            }
            const existing = codingByQuestion.get(sub.questionId);
            if (!existing || (isAccepted && !existing.correct)) {
              let primaryTag = sub.question?.type === "MCQ" ? "MCQ" : "Coding";
              if (sub.question?.tags) {
                try {
                  const parsedTags = JSON.parse(sub.question.tags);
                  if (Array.isArray(parsedTags) && parsedTags[0]) {
                    primaryTag = String(parsedTags[0]);
                  }
                } catch {
                  // Fallback to default topic label
                }
              }
              codingByQuestion.set(sub.questionId, {
                id: sub.questionId,
                topic: primaryTag,
                difficulty: sub.question?.difficulty || "Medium",
                correct: existing ? existing.correct || isAccepted : isAccepted,
                attemptedAt: sub.createdAt.toISOString(),
                type: sub.question?.type || "CODING",
              });
            }
          }

          const dsaSolvedSet = new Set<string>([
            ...(Array.isArray(syncRecord.dsaSolved) ? (syncRecord.dsaSolved as string[]) : []),
            ...acceptedCodingIds,
          ]);

          const formattedDbEnrollments = dbEnrollments.map((e) => ({
            courseId: e.courseId,
            courseTitle: e.course?.title || "Enrolled Course",
            email: req.user?.email,
            dateRegistered: e.createdAt.toISOString(),
          }));

          const existingCourses = Array.isArray(syncRecord.enrolledCourses)
            ? (syncRecord.enrolledCourses as any[])
            : [];

          const enrolledCoursesMap = new Map<string, any>();
          existingCourses.forEach((c) => {
            const id = c.courseId || c.id || c.title || c.courseTitle;
            if (id) enrolledCoursesMap.set(String(id), c);
          });
          formattedDbEnrollments.forEach((c) => {
            if (!enrolledCoursesMap.has(String(c.courseId))) {
              enrolledCoursesMap.set(String(c.courseId), c);
            }
          });

          const aptitudeAnalytics = Array.isArray(syncRecord.aptitudeAnalytics)
            ? (syncRecord.aptitudeAnalytics as any[])
            : [];
          const otherAnalytics = Array.isArray(syncRecord.otherAnalytics)
            ? (syncRecord.otherAnalytics as any[])
            : [];

          // Merge synced testScores with native DB TestAttempt rows
          const scoreMap = new Map<string, any>();
          if (Array.isArray(syncRecord.testScores)) {
            (syncRecord.testScores as any[]).forEach((s) => {
              const key = String(s.id || `${s.testId}_${s.timestamp || s.date || ""}`);
              scoreMap.set(key, s);
            });
          }
          dbTestAttempts.forEach((attempt) => {
            const key = String(attempt.id);
            if (!scoreMap.has(key)) {
              scoreMap.set(key, {
                id: attempt.id,
                testId: attempt.testId,
                testTitle: attempt.test?.title || "Assessment Test",
                studentEmail: req.user?.email,
                score: attempt.score,
                maxScore: attempt.maxScore,
                totalQuestions: attempt.test?._count?.questions || 0,
                timestamp: (attempt.endTime || attempt.createdAt).toISOString(),
              });
            }
          });
          const mergedTestScores = Array.from(scoreMap.values());

          // Merge stored dailyProgress with derived activity counts so weekly charts never read empty
          const storedDaily =
            syncRecord.dailyProgress && typeof syncRecord.dailyProgress === "object"
              ? ({ ...(syncRecord.dailyProgress as Record<string, any>) })
              : {};
          const derivedDaily: Record<string, { questionsSolved: number; pointsEarned: number }> = {};

          const bumpDay = (isoOrDate: unknown, solvedDelta: number, pointsDelta: number) => {
            if (!isoOrDate) return;
            const d = new Date(String(isoOrDate));
            if (Number.isNaN(d.getTime())) return;
            const dayKey = d.toISOString().split("T")[0];
            if (!derivedDaily[dayKey]) {
              derivedDaily[dayKey] = { questionsSolved: 0, pointsEarned: 0 };
            }
            derivedDaily[dayKey].questionsSolved += solvedDelta;
            derivedDaily[dayKey].pointsEarned += pointsDelta;
          };

          codingByQuestion.forEach((entry) => {
            bumpDay(entry.attemptedAt, 1, entry.correct ? 10 : 2);
          });
          aptitudeAnalytics.forEach((item) => {
            bumpDay(item?.attemptedAt, 1, item?.correct ? 5 : 1);
          });
          otherAnalytics.forEach((item) => {
            bumpDay(item?.attemptedAt, 1, item?.correct ? 5 : 1);
          });
          mergedTestScores.forEach((s) => {
            const totalQ = Number(s?.totalQuestions) || 0;
            const rightQ = Math.min(Number(s?.score) || 0, totalQ || Number(s?.score) || 0);
            bumpDay(s?.timestamp || s?.date, totalQ || 1, rightQ * 5);
          });

          const mergedDaily: Record<string, any> = { ...storedDaily };
          Object.entries(derivedDaily).forEach(([dayKey, derived]) => {
            const existing = mergedDaily[dayKey] || { questionsSolved: 0, pointsEarned: 0, loggedIn: true };
            mergedDaily[dayKey] = {
              ...existing,
              questionsSolved: Math.max(Number(existing.questionsSolved) || 0, derived.questionsSolved),
              pointsEarned: Math.max(Number(existing.pointsEarned) || 0, derived.pointsEarned),
            };
          });

          return {
            dsaSolved: Array.from(dsaSolvedSet),
            codingAnalytics: Array.from(codingByQuestion.values()),
            aptitudeAnalytics,
            otherAnalytics,
            testScores: mergedTestScores,
            enrolledCourses: Array.from(enrolledCoursesMap.values()),
            dailyProgress: mergedDaily,
          };
        },
      });
    } catch (err: any) {
      logger.error(`Get user progress failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to fetch user progress" });
    }
  }

  public static async syncUserProgress(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const {
      dsaSolved,
      aptitudeAnalytics,
      otherAnalytics,
      testScores,
      enrolledCourses,
      dailyProgress,
    } = req.body;

    try {
      const existing = await prisma.userProgressSync.findUnique({
        where: { userId },
      });

      // Merge dsaSolved (unique string IDs)
      const mergedDsa = new Set<string>();
      if (existing && Array.isArray(existing.dsaSolved)) {
        (existing.dsaSolved as string[]).forEach((id) => mergedDsa.add(String(id)));
      }
      if (Array.isArray(dsaSolved)) {
        dsaSolved.forEach((id: string) => mergedDsa.add(String(id)));
      }

      // Merge aptitudeAnalytics (deduplicate by id)
      const aptMap = new Map<string, any>();
      if (existing && Array.isArray(existing.aptitudeAnalytics)) {
        (existing.aptitudeAnalytics as any[]).forEach((item) => {
          const key = String(item.id || item._id);
          if (key) aptMap.set(key, item);
        });
      }
      if (Array.isArray(aptitudeAnalytics)) {
        aptitudeAnalytics.forEach((item: any) => {
          const key = String(item.id || item._id);
          if (key) aptMap.set(key, item);
        });
      }

      // Merge otherAnalytics (deduplicate by id)
      const otherMap = new Map<string, any>();
      if (existing && Array.isArray(existing.otherAnalytics)) {
        (existing.otherAnalytics as any[]).forEach((item) => {
          const key = String(item.id || item._id);
          if (key) otherMap.set(key, item);
        });
      }
      if (Array.isArray(otherAnalytics)) {
        otherAnalytics.forEach((item: any) => {
          const key = String(item.id || item._id);
          if (key) otherMap.set(key, item);
        });
      }

      // Merge testScores (deduplicate by testId + timestamp or id)
      const scoreMap = new Map<string, any>();
      if (existing && Array.isArray(existing.testScores)) {
        (existing.testScores as any[]).forEach((s) => {
          const key = String(s.id || `${s.testId}_${s.timestamp || s.date || ""}`);
          scoreMap.set(key, s);
        });
      }
      if (Array.isArray(testScores)) {
        testScores.forEach((s: any) => {
          const key = String(s.id || `${s.testId}_${s.timestamp || s.date || ""}`);
          scoreMap.set(key, s);
        });
      }

      // Merge enrolledCourses (deduplicate by courseId / slug / title)
      const coursesMap = new Map<string, any>();
      if (existing && Array.isArray(existing.enrolledCourses)) {
        (existing.enrolledCourses as any[]).forEach((c) => {
          const key = String(c.courseId || c.id || c.title || c.courseTitle);
          if (key) coursesMap.set(key, c);
        });
      }
      if (Array.isArray(enrolledCourses)) {
        enrolledCourses.forEach((c: any) => {
          const key = String(c.courseId || c.id || c.title || c.courseTitle);
          if (key) coursesMap.set(key, c);
        });
      }

      // Merge dailyProgress per date keeping max activity so partial device syncs never regress counts
      const existingDaily =
        existing && typeof existing.dailyProgress === "object" && existing.dailyProgress !== null
          ? (existing.dailyProgress as Record<string, any>)
          : {};
      const incomingDaily =
        dailyProgress && typeof dailyProgress === "object"
          ? (dailyProgress as Record<string, any>)
          : {};
      const mergedDaily: Record<string, any> = { ...existingDaily };

      Object.entries(incomingDaily).forEach(([dayKey, val]) => {
        if (!val || typeof val !== "object") return;
        const prev = mergedDaily[dayKey] || { questionsSolved: 0, pointsEarned: 0, loggedIn: false };
        mergedDaily[dayKey] = {
          loggedIn: Boolean(prev.loggedIn || val.loggedIn),
          questionsSolved: Math.max(Number(prev.questionsSolved) || 0, Number(val.questionsSolved) || 0),
          pointsEarned: Math.max(Number(prev.pointsEarned) || 0, Number(val.pointsEarned) || 0),
        };
      });

      const updatedRecord = await prisma.userProgressSync.upsert({
        where: { userId },
        create: {
          userId,
          dsaSolved: Array.from(mergedDsa),
          aptitudeAnalytics: Array.from(aptMap.values()),
          otherAnalytics: Array.from(otherMap.values()),
          testScores: Array.from(scoreMap.values()),
          enrolledCourses: Array.from(coursesMap.values()),
          dailyProgress: mergedDaily,
        },
        update: {
          dsaSolved: Array.from(mergedDsa),
          aptitudeAnalytics: Array.from(aptMap.values()),
          otherAnalytics: Array.from(otherMap.values()),
          testScores: Array.from(scoreMap.values()),
          enrolledCourses: Array.from(coursesMap.values()),
          dailyProgress: mergedDaily,
        },
      });

      await invalidateCacheKey(`cache:user-progress:${userId}`);

      return res.status(200).json(updatedRecord);
    } catch (err: any) {
      logger.error(`Sync user progress failed: ${err.message}`);
      return res.status(500).json({ error: "Failed to sync user progress" });
    }
  }

  public static async getSessionStatus(req: AuthenticatedRequest, res: Response) {
    return res.status(200).json({
      active: true,
      userId: req.user?.id,
      sessionId: req.user?.sessionId,
    });
  }
}

export default AuthController;

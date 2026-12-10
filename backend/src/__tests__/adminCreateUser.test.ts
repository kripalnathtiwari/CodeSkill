import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import prisma from "../config/db";
import AuthController from "../controllers/authController";
import { assignCourseInstructor } from "../controllers/collegeManagementController";
import { closeAllRedisConnections } from "../lib/redis";
import { clearMemoryCacheForTests } from "../middlewares/cacheMiddleware";

const createMockRes = () => {
  let statusCode = 200;
  let body: any = null;
  const res: any = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: any) {
      body = data;
      return res;
    },
    get _status() {
      return statusCode;
    },
    get _body() {
      return body;
    },
  };
  return res;
};

test.before(async () => {
  await closeAllRedisConnections();
  clearMemoryCacheForTests();
});

test.after(async () => {
  await closeAllRedisConnections();
});

test("AuthController.createUser defaults password to 'Welcome' when omitted", async () => {
  const origFindUnique = prisma.user.findUnique;
  const origCreate = prisma.user.create;

  let capturedCreateArgs: any = null;

  (prisma.user as any).findUnique = async () => null;
  (prisma.user as any).create = async (args: any) => {
    capturedCreateArgs = args;
    return {
      id: "user-123",
      email: args.data.email,
      role: args.data.role,
      status: "ACTIVE",
      phoneNumber: args.data.phoneNumber,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      lastLoginAt: null,
      profile: {
        firstName: args.data.profile.create.firstName,
        lastName: args.data.profile.create.lastName,
      },
    };
  };

  try {
    const res = createMockRes();
    await AuthController.createUser(
      {
        body: {
          name: "Jane Doe",
          email: "Jane.Doe@Example.com",
          role: "INSTRUCTOR",
          phoneNumber: "+91 9999999999",
        },
      } as any,
      res
    );

    assert.equal(res._status, 201);
    assert.equal(res._body.user.email, "jane.doe@example.com");
    assert.equal(res._body.user.role, "INSTRUCTOR");
    assert.equal(res._body.user.name, "Jane Doe");
    assert.ok(capturedCreateArgs?.data?.passwordHash);
    assert.equal(await bcrypt.compare("Welcome", capturedCreateArgs.data.passwordHash), true);
  } finally {
    (prisma.user as any).findUnique = origFindUnique;
    (prisma.user as any).create = origCreate;
  }
});

test("AuthController.bulkCreateUsers defaults password to 'Welcome' and skips duplicates", async () => {
  const origFindMany = prisma.user.findMany;
  const origCreate = prisma.user.create;

  const createdRecords: any[] = [];

  (prisma.user as any).findMany = async () => [{ email: "existing@example.com" }];
  (prisma.user as any).create = async (args: any) => {
    createdRecords.push(args.data);
    return {
      id: `user-${createdRecords.length}`,
      email: args.data.email,
      role: args.data.role,
      status: "ACTIVE",
      phoneNumber: args.data.phoneNumber,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      lastLoginAt: null,
      profile: {
        firstName: args.data.profile.create.firstName,
        lastName: args.data.profile.create.lastName,
      },
    };
  };

  try {
    const res = createMockRes();
    await AuthController.bulkCreateUsers(
      {
        body: {
          users: [
            { name: "Existing User", email: "existing@example.com", role: "STUDENT" },
            { name: "New Student", email: "new.student@example.com", role: "STUDENT" },
          ],
        },
      } as any,
      res
    );

    assert.equal(res._status, 201);
    assert.equal(res._body.createdUsers.length, 1);
    assert.equal(res._body.skippedCount, 1);
    assert.equal(createdRecords[0].email, "new.student@example.com");
    assert.equal(await bcrypt.compare("Welcome", createdRecords[0].passwordHash), true);
  } finally {
    (prisma.user as any).findMany = origFindMany;
    (prisma.user as any).create = origCreate;
  }
});

test("assignCourseInstructor provisions new instructor user with default password 'Welcome'", async () => {
  const origInstructorCreate = prisma.collegeCourseInstructor.create;
  const origCategoryFindUnique = prisma.collegeCourseCategory.findUnique;
  const origUserFindUnique = prisma.user.findUnique;
  const origUserCreate = prisma.user.create;

  let createdUserData: any = null;

  (prisma.collegeCourseInstructor as any).create = async () => ({ id: "inst-1" });
  (prisma.collegeCourseCategory as any).findUnique = async () => ({ id: "cat-1", classes: [], instructors: [], students: [] });
  (prisma.user as any).findUnique = async () => null;
  (prisma.user as any).create = async (args: any) => {
    createdUserData = args.data;
    return { id: "user-inst-1", ...args.data };
  };

  try {
    const res = createMockRes();
    await assignCourseInstructor(
      {
        params: { id: "cat-1" },
        query: {},
        body: { name: "Prof. Alan", email: "alan@college.edu", phone: "1234567890" },
      } as any,
      res
    );

    assert.equal(res._status, 200);
    assert.ok(createdUserData);
    assert.equal(createdUserData.role, "INSTRUCTOR");
    assert.equal(await bcrypt.compare("Welcome", createdUserData.passwordHash), true);
  } finally {
    (prisma.collegeCourseInstructor as any).create = origInstructorCreate;
    (prisma.collegeCourseCategory as any).findUnique = origCategoryFindUnique;
    (prisma.user as any).findUnique = origUserFindUnique;
    (prisma.user as any).create = origUserCreate;
  }
});

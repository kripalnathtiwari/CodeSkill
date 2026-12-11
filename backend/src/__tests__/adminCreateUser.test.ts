import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import prisma from "../config/db";
import { Readable } from "stream";
import AuthController from "../controllers/authController";
import { assignCourseInstructor, createInstitution } from "../controllers/collegeManagementController";
import { processCsvImportJob } from "../jobs/fileJob";
import r2Service from "../services/r2Service";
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
  const origUpdate = prisma.user.update;

  const createdRecords: any[] = [];
  const updatedRecords: any[] = [];

  (prisma.user as any).findMany = async () => [
    { id: "u-existing-1", email: "existing@example.com", passwordHash: "already-set" },
    { id: "u-existing-2", email: "nopass@example.com", passwordHash: "" },
  ];
  (prisma.user as any).update = async (args: any) => {
    updatedRecords.push(args);
    return { id: args.where.id, ...args.data };
  };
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
        user: { role: "COLLEGE_ADMIN" },
        body: {
          users: [
            { name: "Existing User", email: "existing@example.com", role: "ADMIN" },
            { name: "No Pass User", email: "nopass@example.com", role: "STUDENT" },
            { name: "New Student", email: "new.student@example.com", role: "ADMIN" },
          ],
        },
      } as any,
      res
    );

    assert.equal(res._status, 201);
    assert.equal(res._body.createdUsers.length, 1);
    assert.equal(res._body.skippedCount, 2);
    assert.equal(createdRecords[0].email, "new.student@example.com");
    assert.equal(createdRecords[0].role, "STUDENT");
    assert.equal(await bcrypt.compare("Welcome", createdRecords[0].passwordHash), true);
    assert.equal(updatedRecords.length, 1);
    assert.equal(updatedRecords[0].where.id, "u-existing-2");
    assert.equal(await bcrypt.compare("Welcome", updatedRecords[0].data.passwordHash), true);
  } finally {
    (prisma.user as any).findMany = origFindMany;
    (prisma.user as any).create = origCreate;
    (prisma.user as any).update = origUpdate;
  }
});

test("createInstitution provisions school admin and tutors with default password 'Welcome'", async () => {
  const origInstitutionCreate = prisma.collegeInstitution.create;
  const origUserFindUnique = prisma.user.findUnique;
  const origUserCreate = prisma.user.create;

  const createdUsers: any[] = [];

  (prisma.collegeInstitution as any).create = async (args: any) => ({
    id: "inst-100",
    name: args.data.name,
    adminEmail: args.data.adminEmail,
    tutors: [],
  });
  (prisma.user as any).findUnique = async () => null;
  (prisma.user as any).create = async (args: any) => {
    createdUsers.push(args.data);
    return { id: `u-${createdUsers.length}`, ...args.data };
  };

  try {
    const res = createMockRes();
    await createInstitution(
      {
        body: {
          name: "Springfield High",
          adminEmail: "school@springfield.edu",
          tutors: [{ name: "Trainer Bob", email: "bob@springfield.edu", phone: "9876543210" }],
        },
      } as any,
      res
    );

    assert.equal(res._status, 201);
    assert.equal(createdUsers.length, 2);
    assert.equal(createdUsers[0].email, "school@springfield.edu");
    assert.equal(createdUsers[0].role, "COLLEGE_ADMIN");
    assert.equal(await bcrypt.compare("Welcome", createdUsers[0].passwordHash), true);
    assert.equal(createdUsers[1].email, "bob@springfield.edu");
    assert.equal(createdUsers[1].role, "INSTRUCTOR");
    assert.equal(await bcrypt.compare("Welcome", createdUsers[1].passwordHash), true);
  } finally {
    (prisma.collegeInstitution as any).create = origInstitutionCreate;
    (prisma.user as any).findUnique = origUserFindUnique;
    (prisma.user as any).create = origUserCreate;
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

test("User created by admin with default password can log in with 'Welcome'", async () => {
  const origFindUnique = prisma.user.findUnique;
  const origCreate = prisma.user.create;
  const origUpdate = prisma.user.update;
  const origSessionFindMany = prisma.deviceSession.findMany;
  const origSessionCreate = prisma.deviceSession.create;
  const origTransaction = prisma.$transaction;

  let storedUser: any = null;

  (prisma.user as any).findUnique = async ({ where }: any) => {
    if (storedUser && where.email === storedUser.email) {
      return storedUser;
    }
    return null;
  };
  (prisma.user as any).create = async (args: any) => {
    storedUser = {
      id: "user-alex-1",
      email: args.data.email,
      passwordHash: args.data.passwordHash,
      role: args.data.role,
      status: "ACTIVE",
      phoneNumber: args.data.phoneNumber,
      createdAt: new Date("2026-12-10T00:00:00.000Z"),
      lastLoginAt: null,
      profile: {
        firstName: args.data.profile.create.firstName,
        lastName: args.data.profile.create.lastName,
      },
    };
    return storedUser;
  };
  (prisma.deviceSession as any).findMany = async () => [];
  (prisma.deviceSession as any).create = (args: any) => args;
  (prisma.user as any).update = (args: any) => args;
  (prisma as any).$transaction = async (ops: any[]) => ops;

  try {
    const createRes = createMockRes();
    await AuthController.createUser(
      {
        user: { role: "ADMIN" },
        body: {
          name: "Alex",
          email: "Alex123@gmail.com",
          role: "STUDENT",
        },
      } as any,
      createRes
    );
    assert.equal(createRes._status, 201);
    assert.equal(storedUser.email, "alex123@gmail.com");

    const loginRes = createMockRes();
    await AuthController.login(
      {
        body: {
          email: "Alex123@gmail.com",
          password: "Welcome",
          cfToken: "test-turnstile-token",
        },
        headers: { "user-agent": "node-test" },
        ip: "127.0.0.1",
      } as any,
      loginRes
    );

    assert.equal(loginRes._status, 200);
    assert.ok(loginRes._body.accessToken);
    assert.equal(loginRes._body.user.email, "alex123@gmail.com");
  } finally {
    (prisma.user as any).findUnique = origFindUnique;
    (prisma.user as any).create = origCreate;
    (prisma.user as any).update = origUpdate;
    (prisma.deviceSession as any).findMany = origSessionFindMany;
    (prisma.deviceSession as any).create = origSessionCreate;
    (prisma as any).$transaction = origTransaction;
  }
});

test("processCsvImportJob imports students with 'Email, Name, Phone Number' headers and default password 'Welcome'", async () => {
  const origJobFindUnique = prisma.backgroundJob.findUnique;
  const origJobUpdate = prisma.backgroundJob.update;
  const origUserFindUnique = prisma.user.findUnique;
  const origUserCreate = prisma.user.create;
  const origGetObjectStream = r2Service.getObjectStream;

  const createdUsers: any[] = [];

  (prisma.backgroundJob as any).findUnique = async () => ({
    id: "job-csv-1",
    inputKey: "imports/students.csv",
  });
  (prisma.backgroundJob as any).update = async () => ({ id: "job-csv-1" });
  (r2Service as any).getObjectStream = async () =>
    Readable.from(["\uFEFFEmail,Name,Phone Number\nStudent1@Example.com,Student One,+91 9876543210\n"]);
  (prisma.user as any).findUnique = async () => null;
  (prisma.user as any).create = async (args: any) => {
    createdUsers.push(args.data);
    return { id: "u-csv-1", ...args.data };
  };

  try {
    const result = await processCsvImportJob({
      backgroundJobId: "job-csv-1",
      target: "STUDENTS",
    });

    assert.equal(result.processedItems, 1);
    assert.equal(result.failedItems, 0);
    assert.equal(createdUsers.length, 1);
    assert.equal(createdUsers[0].email, "student1@example.com");
    assert.equal(createdUsers[0].phoneNumber, "+91 9876543210");
    assert.equal(createdUsers[0].role, "STUDENT");
    assert.equal(createdUsers[0].profile.create.firstName, "Student");
    assert.equal(createdUsers[0].profile.create.lastName, "One");
    assert.equal(await bcrypt.compare("Welcome", createdUsers[0].passwordHash), true);
  } finally {
    (prisma.backgroundJob as any).findUnique = origJobFindUnique;
    (prisma.backgroundJob as any).update = origJobUpdate;
    (prisma.user as any).findUnique = origUserFindUnique;
    (prisma.user as any).create = origUserCreate;
    (r2Service as any).getObjectStream = origGetObjectStream;
  }
});

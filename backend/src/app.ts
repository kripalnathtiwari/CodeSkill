import express from "express";
import http from "http";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";
import path from "path";

dotenv.config();

// Config & Middlewares
import logger from "./config/logger";
import { corsOptions } from "./config/corsConfig";
import { errorHandler } from "./middlewares/errorMiddleware";
import { requestIdMiddleware } from "./middlewares/requestIdMiddleware";
import { initSocketServer } from "./sockets/socketServer";
import compression from "compression";
import { performanceLogger } from "./middlewares/performanceLogger";
import healthRoutes from "./routes/healthRoutes";
import { createAdminQueuesRouter } from "./routes/adminQueueRoutes";
import { closeAllQueues } from "./queues";
import { closeAllRedisConnections } from "./lib/redis";
import { disconnectPrisma, getPoolConfigSummary, measureDbLatencyMs } from "./config/db";

// Route lists
import authRoutes from "./routes/authRoutes";
import questionRoutes from "./routes/questionRoutes";
import submissionRoutes from "./routes/submissionRoutes";
import testRoutes from "./routes/testRoutes";
import collegeRoutes from "./routes/collegeRoutes";
import collegeManagementRoutes from "./routes/collegeManagementRoutes";
import aptitudeRoutes from "./routes/aptitudeRoutes";
import archiveRoutes from "./routes/archiveRoutes";
import contactRoutes from "./routes/contactRoutes";
import adminRoutes from "./routes/adminRoutes";
import atsRoutes from "./routes/atsRoutes";
import cvAdminRoutes from "./routes/cvAdminRoutes";
import jobRoutes from "./routes/jobRoutes";
import cvRoutes from "./routes/cvRoutes";
import projectIdeaRoutes from "./routes/projectIdeaRoutes";
import noteRoutes from "./routes/noteRoutes";
import otherPracticeRoutes from "./routes/otherPracticeRoutes";
import paymentRoutes from "./routes/paymentRoutes";

// Background Jobs
// import "./jobs/submissionWorker";
// import "./jobs/atsQueue";
import { initBackupCronJob } from "./jobs/backupJob";

const app = express();
const server = http.createServer(app);

// Initialize Socket.io WebSockets
initSocketServer(server);

// Security and Logging middleware
app.use(helmet());
// Prevent proxy caching of CORS preflight requests
app.use((req, res, next) => {
  res.setHeader("Vary", "Origin");
  if (req.method === "OPTIONS") {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate, proxy-revalidate");
  }
  next();
});

app.use(requestIdMiddleware);
app.use(cors(corsOptions));
app.options("*", cors(corsOptions)); // Explicit preflight handling
app.use(express.json());
app.use(compression());
app.use(performanceLogger);

// Performance & Cache-Control middleware for public read-only endpoints
app.use((req, res, next) => {
  if (
    req.method === "GET" &&
    (req.path.startsWith("/api/v1/questions") ||
      req.path.startsWith("/api/v1/aptitude-problems") ||
      req.path.startsWith("/api/v1/archives") ||
      req.path.startsWith("/api/v1/colleges") ||
      req.path.startsWith("/api/v1/college-management/public") ||
      req.path.startsWith("/api/v1/admin/cv/sample-cvs") ||
      req.path.startsWith("/api/v1/admin/cv/job-skills") ||
      req.path.startsWith("/api/v1/jobs"))
  ) {
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=600");
  } else if (req.method === "GET" && req.path.startsWith("/public")) {
    res.setHeader("Cache-Control", "public, max-age=86400, immutable");
  }
  next();
});

// Serve public static files for uploads
app.use("/public", express.static(path.join(__dirname, "../public")));

// Bind HTTP access log using Morgan and Winston
const morganFormat = process.env.NODE_ENV === "production" ? "combined" : "dev";
app.use(
  morgan(morganFormat, {
    stream: { write: (message) => logger.http(message.trim()) },
  })
);

// Health check & BullMQ queue metrics endpoints
app.use("/health", healthRoutes);

// Bull Board admin UI behind JWT + ADMIN role middleware
app.use("/admin/queues", createAdminQueuesRouter());

// Bind API route paths
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/questions", questionRoutes);
app.use("/api/v1/submissions", submissionRoutes);
app.use("/api/v1/tests", testRoutes);
app.use("/api/v1/colleges", collegeRoutes);
app.use("/api/v1/college-management", collegeManagementRoutes);
app.use("/api/v1/aptitude-problems", aptitudeRoutes);
app.use("/api/v1/archives", archiveRoutes);
app.use("/api/v1/contact", contactRoutes);
app.use("/api/v1/admin/cv", cvAdminRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/ats", atsRoutes);
app.use("/api/v1/jobs", jobRoutes);
app.use("/api/v1/cv", cvRoutes);
app.use("/api/v1/projects", projectIdeaRoutes);
app.use("/api/v1/notes", noteRoutes);
app.use("/api/v1/other-practice", otherPracticeRoutes);
app.use("/api/v1/payments", paymentRoutes);

// Root informational endpoint
app.get("/", (req, res) => {
  res.status(200).send(`
    <h1>Coding and Assessment Platform API Engine</h1>
    <p>Version: 1.0.0</p>
    <p>Status: Operational</p>
  `);
});

app.get("/api/v1/version", (req, res) => {
  res.status(200).json({ version: "2026-09-19-latest" });
});

// Centralized error handler fallback
app.use(errorHandler);

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 5000;

// Unconditionally start the server. This is a Node.js process, it MUST listen to a port.
initBackupCronJob();
server.listen(PORT, "0.0.0.0", () => {
  logger.info(`Server running on port ${PORT} in ${process.env.NODE_ENV || "development"} mode.`);
  logger.info(`[Startup] Prisma pool config: ${JSON.stringify(getPoolConfigSummary())}`);
  measureDbLatencyMs()
    .then((ms) => logger.info(`[Startup] PostgreSQL round-trip ping: ${ms} ms`))
    .catch((err) => logger.warn(`[Startup] PostgreSQL ping failed: ${err.message}`));
});

const shutdownApi = async (signal: string) => {
  logger.info(`[API] Received ${signal}. Closing HTTP server, queues, Redis, and Prisma...`);
  server.close(async () => {
    await closeAllQueues();
    await closeAllRedisConnections();
    await disconnectPrisma();
    process.exit(0);
  });
};

process.on("SIGTERM", () => void shutdownApi("SIGTERM"));
process.on("SIGINT", () => void shutdownApi("SIGINT"));

export default app;
import express from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import http from "http";

import { connectDB } from "./lib/db.js";
import { errorHandler } from "./middleware/error.middleware.js";
import { protectRoute } from "./middleware/auth.middleware.js";

import authRoutes from "./routes/auth.routes.js";
import msgRoutes from "./routes/msg.routes.js";

const app = express()
const server = http.createServer(app)

dotenv.config();

const PORT = process.env.PORT || 5000;


app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());
app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
    exposedHeaders: ["Authorization"]
  })
);

app.use("/api/auth", authRoutes);
app.use("/api/messages", protectRoute, msgRoutes);

app.use(errorHandler);



server.listen(PORT, async () => {
  console.log(`Server is running on port ${PORT}`);
  await connectDB();
});
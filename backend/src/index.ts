import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import profileRoutes from "./routes/profile.js";
import evalRoutes from "./routes/eval.js";
import restaurantRoutes from "./routes/restaurants.js";
import cartRoutes from "./routes/cart.js";
import orderRoutes from "./routes/orders.js";
import mcpRoutes from "./routes/mcp.js";
import chatRoutes from "./routes/chat.js";
import { AppError } from "./lib/errors.js";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "twiggy-backend", mcp: "/mcp", chat: "/api/chat" });
});

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/eval", evalRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/mcp", mcpRoutes);
app.use("/api/chat", chatRoutes);

app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
        details: err.details,
      });
      return;
    }
    console.error("Unhandled error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
);

app.listen(PORT, () => {
  console.log(`Twiggy backend + MCP + Genie running on http://localhost:${PORT}`);
});
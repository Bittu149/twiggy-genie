import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { runGenieAgent, type ChatMessageInput } from "../agent/genie.js";

const router = Router();

const chatSchema = z.object({
  message: z.string().min(1).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().min(1),
      })
    )
    .optional(),
});

router.post("/", requireAuth, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res
      .status(400)
      .json({ error: "Invalid chat payload", details: parsed.error.issues });
    return;
  }

  let history: ChatMessageInput[] = [];
  if (parsed.data.messages && parsed.data.messages.length > 0) {
    history = parsed.data.messages;
  } else if (parsed.data.message) {
    history = [{ role: "user", content: parsed.data.message }];
  } else {
    res
      .status(400)
      .json({ error: "Provide either 'message' or non-empty 'messages'" });
    return;
  }

  const authHeader = req.headers.authorization || "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : req.user!.apiToken;

  const result = await runGenieAgent(req.user!, bearerToken, history);
  res.json(result);
});

export default router;
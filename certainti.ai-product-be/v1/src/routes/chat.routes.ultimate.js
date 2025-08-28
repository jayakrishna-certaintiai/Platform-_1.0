const express = require("express");
const { chatWithAI, healthCheck } = require("../controllers/chat.controller.ultimate");
const { authorize_jwt } = require("../middlewares/auth.middleware_jwt.js");

const chatRouter = express.Router();

// Ultimate health check
chatRouter.get("/health", healthCheck);

// Ultimate AI chat with full project data integration
chatRouter.post("/ai", authorize_jwt, chatWithAI);

// Test endpoint without authentication
chatRouter.post("/test-ai", chatWithAI);

module.exports = chatRouter;
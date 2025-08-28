const express = require("express");
const { smartChatWithAI } = require("../controllers/smart-chat.controller");
const { authorize_jwt } = require("../middlewares/auth.middleware_jwt.js");

const smartChatRouter = express.Router();

// Smart Chat AI endpoint - intelligent context detection
smartChatRouter.post("/smart-ai", authorize_jwt, smartChatWithAI);

// Test endpoint without authentication (for testing the smart features)
smartChatRouter.post("/test-smart-ai", smartChatWithAI);

module.exports = smartChatRouter;

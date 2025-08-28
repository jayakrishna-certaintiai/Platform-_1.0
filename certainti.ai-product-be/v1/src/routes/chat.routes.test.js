const express = require("express");
const { chatWithAI, testDatabase } = require("../controllers/chat.controller.test");

const chatRouter = express.Router();

// Health check endpoint
chatRouter.get("/health", (req, res) => {
    res.json({
        success: true,
        service: "CertainTi AI Chat Service",
        version: "1.0.0-test",
        status: "operational",
        timestamp: new Date().toISOString()
    });
});

// Simple AI chat endpoint
chatRouter.post("/ai", chatWithAI);

// Database test endpoint
chatRouter.get("/test-db", testDatabase);

module.exports = chatRouter;

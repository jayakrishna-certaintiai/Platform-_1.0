const express = require("express");
const { 
    chatWithAI, 
    healthCheck, 
    getUserProjects,
    getProjectSummary,
    downloadProjectSummary,
    getProjectSummaryHistory,
    executeSQLQuery,
    downloadSQLResults
} = require("../controllers/chat.controller.fixed");
const { authorize_jwt } = require("../middlewares/auth.middleware_jwt.js");

const chatRouter = express.Router();

// Health check endpoint (supports both authenticated and non-authenticated)
chatRouter.get("/health", healthCheck);

// Authenticated chat AI endpoint - full feature access
chatRouter.post("/ai", authorize_jwt, chatWithAI);

// Test endpoint without authentication (limited functionality)
chatRouter.post("/test-ai", chatWithAI);

// Get user's accessible projects
chatRouter.get("/projects", authorize_jwt, getUserProjects);

// Optional: Get projects without authentication (for testing)
chatRouter.get("/test-projects", getUserProjects);

// Project Summary Routes
chatRouter.get("/project-summary/:projectId", authorize_jwt, getProjectSummary);
chatRouter.get("/project-summary/:projectId/download", authorize_jwt, downloadProjectSummary);
chatRouter.get("/project-summary/:projectId/history", authorize_jwt, getProjectSummaryHistory);

// Test project summary routes (without authentication)
chatRouter.get("/test-project-summary/:projectId", getProjectSummary);
chatRouter.get("/test-project-summary/:projectId/download", downloadProjectSummary);
chatRouter.get("/test-project-summary/:projectId/history", getProjectSummaryHistory);

// SQL Query Routes (Natural Language to SQL)
chatRouter.post("/sql-query", authorize_jwt, executeSQLQuery);
chatRouter.post("/sql-query/download", authorize_jwt, downloadSQLResults);

// Test SQL query routes (without authentication)
chatRouter.post("/test-sql-query", executeSQLQuery);
chatRouter.post("/test-sql-query/download", downloadSQLResults);

module.exports = chatRouter;

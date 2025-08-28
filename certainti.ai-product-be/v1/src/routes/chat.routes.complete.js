const express = require("express");
const { 
    chatWithAI, 
    testCompleteDataFetch, 
    getAvailableProjects 
} = require("../controllers/chat.controller.complete");
const { authorize_jwt } = require("../middlewares/auth.middleware_jwt.js");

const chatRouter = express.Router();

// ===== COMPLETE PROJECT DATA INTEGRATION ROUTES =====

// Main AI chat endpoint with COMPLETE project data integration
// Supports both general chat and project-specific analysis with ALL data sources
chatRouter.post("/ai", authorize_jwt, chatWithAI);

// Test endpoint without authentication (for testing purposes)
chatRouter.post("/test-ai", chatWithAI);

// Test complete data fetching for a specific project
// Returns comprehensive data source summary and sample data
chatRouter.get("/test-data/:projectId", authorize_jwt, testCompleteDataFetch);
chatRouter.get("/test-data", testCompleteDataFetch); // Query param version

// Get all available projects for the authenticated user
chatRouter.get("/projects", authorize_jwt, getAvailableProjects);
chatRouter.get("/test-projects", getAvailableProjects); // Test version

// Health check endpoint
chatRouter.get("/health", (req, res) => {
    res.json({
        success: true,
        service: "CertainTi AI Chat Service",
        version: "2.0.0",
        features: [
            "Complete Project Data Integration",
            "ChromaDB Vector Storage Access",
            "SQL Database Integration", 
            "AI-Powered Analysis",
            "Authentication Support",
            "Comprehensive Prompt Building"
        ],
        status: "operational",
        timestamp: new Date().toISOString()
    });
});

// Documentation endpoint
chatRouter.get("/docs", (req, res) => {
    res.json({
        service: "CertainTi AI Chat API Documentation",
        version: "2.0.0",
        endpoints: {
            "POST /ai": {
                description: "Main AI chat with complete project data integration",
                authentication: "Required (JWT)",
                body: {
                    message: "string (required) - User message",
                    projectId: "string (optional) - Project ID for project-specific analysis",
                    conversationHistory: "array (optional) - Previous conversation messages"
                },
                response: {
                    success: "boolean",
                    response: "string - AI generated response",
                    metadata: {
                        projectId: "string|null",
                        userId: "string|null", 
                        responseTime: "number - Total response time in ms",
                        dataFetchTime: "number - Time to fetch project data in ms",
                        aiGenerationTime: "number - Time for AI to generate response in ms",
                        hasProjectData: "boolean - Whether project data was used",
                        dataSourcesCounts: "object - Count of records from each data source",
                        chromaDBEntries: "number - Number of ChromaDB vector entries used"
                    }
                }
            },
            "POST /test-ai": {
                description: "Test AI chat without authentication",
                authentication: "Not required",
                body: "Same as /ai",
                response: "Same as /ai"
            },
            "GET /test-data/:projectId": {
                description: "Test complete data fetching for a project",
                authentication: "Required (JWT)",
                params: {
                    projectId: "string - Project ID to test"
                },
                response: {
                    success: "boolean",
                    projectId: "string",
                    fetchTime: "string - Time taken to fetch data",
                    dataSources: "object - Summary of all data sources",
                    chromaDBDirect: "object - Direct ChromaDB access results",
                    sampleData: "object - Sample data from various sources"
                }
            },
            "GET /projects": {
                description: "Get available projects for authenticated user",
                authentication: "Required (JWT)",
                response: {
                    success: "boolean",
                    projects: "array - List of accessible projects",
                    count: "number - Total project count"
                }
            },
            "GET /health": {
                description: "Service health check",
                authentication: "Not required",
                response: {
                    success: "boolean",
                    service: "string",
                    version: "string",
                    features: "array - List of supported features",
                    status: "string",
                    timestamp: "string"
                }
            }
        },
        features: {
            "Complete Data Integration": "Fetches ALL project data including SQL tables and ChromaDB vectors",
            "Authentication Support": "JWT-based user context extraction",
            "Project-Specific Analysis": "When projectId provided, AI gets complete project context",
            "General Chat": "Works without projectId for general assistance",
            "Performance Monitoring": "Detailed timing and metadata in responses",
            "ChromaDB Integration": "Access to vector embeddings and document storage",
            "Comprehensive Prompting": "Builds rich prompts with all available data sources"
        },
        dataSourcesIntegrated: [
            "master_project_data - Project basic information",
            "master_ai_knowledge_base - ChromaDB paths and vector data",
            "master_project_ai_assessment - AI assessments",
            "master_project_ai_assessment_details - Assessment Q&A",
            "master_ai_summary - AI-generated summaries", 
            "master_ai_summary_sections - Summary sections",
            "master_interactions - Project interactions",
            "master_ai_interactions - AI conversation history",
            "master_survey - Survey data with responses",
            "timesheetdata - Complete timesheet records",
            "master_ai_summarizer_log - System activity logs",
            "master_survey_questions - Survey framework"
        ]
    });
});

module.exports = chatRouter;

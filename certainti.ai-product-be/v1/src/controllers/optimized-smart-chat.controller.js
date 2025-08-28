const { ApiError } = require("../utils/ApiError");
const { ApiResponse } = require("../utils/ApiResponse");
const Project = require("../models/project.model");
const Company = require("../models/company.model");
const sequelize = require("../setups/db/index");
const axios = require("axios");

/**
 * OPTIMIZED Enhanced Smart Chat Controller
 * Pre-loads ALL data for instant search + Smart context selection for AI
 * Solves context limit issues while maintaining account-wide processing
 */

// Global pre-loaded data store (keeps all benefits)
let GLOBAL_DATA_CONTEXT = {
    companies: [],
    projects: [],
    companiesWithProjects: {},
    timesheetSummary: [],
    totalStats: {},
    lastPreloadTime: null,
    isPreloaded: false
};

/**
 * Pre-load ALL companies and projects data (UNCHANGED - keeps benefits)
 */
const preloadAllCompanyData = async () => {
    console.log('🔄 Pre-loading ALL company and project data for instant search & smart context...');
    
    try {
        // [Keep the same pre-loading logic as before - it works great for search]
        const companiesQuery = `
            SELECT 
                companyId,
                s_company_name as companyName,
                COUNT(projectId) as totalProjects,
                SUM(COALESCE(TotalBudget, 0)) as totalBudget,
                SUM(COALESCE(TotalExpense, 0)) as totalExpense,
                SUM(COALESCE(RnDExpenseCurrentYear, 0)) as totalRnDCurrentYear,
                SUM(COALESCE(RnDExpenseCumulative, 0)) as totalRnDCumulative,
                SUM(COALESCE(RnDHoursCurrentYear, 0)) as totalRnDHoursCurrentYear,
                SUM(COALESCE(RnDHoursCumulative, 0)) as totalRnDHoursCumulative
            FROM projects 
            WHERE companyId IS NOT NULL
            GROUP BY companyId, s_company_name
            ORDER BY totalProjects DESC
        `;
        
        const companies = await sequelize.query(companiesQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        const projectsQuery = `
            SELECT 
                projectId,
                projectIdentifier,
                projectCode,
                projectName,
                companyId,
                s_company_name as companyName,
                TotalBudget,
                TotalExpense,
                projectStatus,
                RnDExpenseCurrentYear,
                RnDExpenseCumulative,
                RnDHoursCurrentYear,
                RnDHoursCumulative,
                startDate,
                endDate,
                projectType,
                description
            FROM projects
            ORDER BY companyId, projectId
        `;
        
        const projects = await sequelize.query(projectsQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        // Organize by company (same as before)
        const companiesWithProjects = {};
        
        projects.forEach(project => {
            const companyId = project.companyId;
            const companyName = project.companyName || 'Unknown Company';
            
            if (!companiesWithProjects[companyId]) {
                companiesWithProjects[companyId] = {
                    companyId: companyId,
                    companyName: companyName,
                    projects: [],
                    totalBudget: 0,
                    totalExpense: 0,
                    totalRnD: 0,
                    totalRnDHours: 0
                };
            }
            
            companiesWithProjects[companyId].projects.push({
                projectId: project.projectId,
                projectIdentifier: project.projectIdentifier,
                projectCode: project.projectCode,
                projectName: project.projectName,
                budget: project.TotalBudget || 0,
                expense: project.TotalExpense || 0,
                status: project.projectStatus,
                rndExpense: project.RnDExpenseCurrentYear || 0,
                rndHours: project.RnDHoursCurrentYear || 0,
                description: project.description,
                startDate: project.startDate,
                endDate: project.endDate,
                type: project.projectType
            });
            
            companiesWithProjects[companyId].totalBudget += project.TotalBudget || 0;
            companiesWithProjects[companyId].totalExpense += project.TotalExpense || 0;
            companiesWithProjects[companyId].totalRnD += project.RnDExpenseCurrentYear || 0;
            companiesWithProjects[companyId].totalRnDHours += project.RnDHoursCurrentYear || 0;
        });

        const timesheetQuery = `
            SELECT 
                projectId,
                company_name,
                COUNT(*) as entries,
                SUM(COALESCE(timesheet_efforts, 0)) as totalHours,
                AVG(COALESCE(timesheet_efforts, 0)) as avgHours
            FROM timesheetdata
            WHERE projectId IS NOT NULL
            GROUP BY projectId, company_name
            ORDER BY totalHours DESC
        `;
        
        const timesheetSummary = await sequelize.query(timesheetQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        // Store everything
        GLOBAL_DATA_CONTEXT = {
            companies: companies,
            projects: projects,
            companiesWithProjects: companiesWithProjects,
            timesheetSummary: timesheetSummary,
            totalStats: {
                totalCompanies: companies.length,
                totalProjects: projects.length,
                totalBudget: companies.reduce((sum, c) => sum + (c.totalBudget || 0), 0),
                totalRnD: companies.reduce((sum, c) => sum + (c.totalRnDCurrentYear || 0), 0),
                totalRnDHours: companies.reduce((sum, c) => sum + (c.totalRnDHoursCurrentYear || 0), 0)
            },
            lastPreloadTime: new Date().toISOString(),
            isPreloaded: true
        };

        console.log(`✅ Pre-loaded complete data set:`);
        console.log(`   📊 Companies: ${GLOBAL_DATA_CONTEXT.totalStats.totalCompanies}`);
        console.log(`   📋 Projects: ${GLOBAL_DATA_CONTEXT.totalStats.totalProjects}`);
        console.log(`   🎯 Ready for smart context selection!`);
        
        return GLOBAL_DATA_CONTEXT;

    } catch (error) {
        console.error('❌ Error pre-loading data:', error);
        GLOBAL_DATA_CONTEXT.isPreloaded = false;
        return null;
    }
};

/**
 * Get latest AI summary for a project from master_project_ai_summary table
 */
const getLatestProjectAISummary = async (projectId) => {
    try {
        const summaryQuery = `
            SELECT 
                id,
                projectId,
                summary,
                createdTime,
                modifiedTime
            FROM master_project_ai_summary 
            WHERE projectId = ?
            ORDER BY modifiedTime DESC
            LIMIT 1
        `;
        
        const summaries = await sequelize.query(summaryQuery, {
            type: sequelize.QueryTypes.SELECT,
            replacements: [projectId]
        });
        
        return summaries.length > 0 ? summaries[0] : null;
    } catch (error) {
        console.error(`Error fetching AI summary for project ${projectId}:`, error.message);
        return null;
    }
};

/**
 * NEW: Smart context selection - sends only relevant data to AI
 * This solves the context limit issue while maintaining all benefits
 * NOW INCLUDES AI SUMMARIES from master_project_ai_summary table
 */
const buildSmartContextPrompt = async (userMessage, contextAnalysis) => {
    if (!GLOBAL_DATA_CONTEXT.isPreloaded) {
        return "I don't have access to the complete data set. Please try again in a moment.";
    }

    const data = GLOBAL_DATA_CONTEXT;
    
    // Always start with overview
    let prompt = `You are an intelligent business assistant with access to a comprehensive database of companies and projects.

📊 DATABASE OVERVIEW:
• Total Companies: ${data.totalStats.totalCompanies}
• Total Projects: ${data.totalStats.totalProjects}
• Total Budget: $${data.totalStats.totalBudget.toLocaleString()}
• Total R&D Investment: $${data.totalStats.totalRnD.toLocaleString()}

`;

    // Smart context selection based on user query
    const lowerMessage = userMessage.toLowerCase();
    
    // 1. If asking about all companies
    if (lowerMessage.includes('all companies') || lowerMessage.includes('list companies') || lowerMessage.includes('show companies')) {
        prompt += `🏢 ALL COMPANIES SUMMARY:
`;
        Object.values(data.companiesWithProjects).forEach((company, index) => {
            prompt += `${index + 1}. ${company.companyName} (${company.companyId})
   • Projects: ${company.projects.length}
   • Budget: $${company.totalBudget.toLocaleString()}
   • R&D: $${company.totalRnD.toLocaleString()}
`;
        });
    }
    
    // 2. If asking about specific company ID
    const companyIdMatch = userMessage.match(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i);
    if (companyIdMatch) {
        const companyId = companyIdMatch[0];
        const company = data.companiesWithProjects[companyId];
        if (company) {
            prompt += `🏢 COMPANY DETAILS: ${company.companyName} (${companyId})
• Total Projects: ${company.projects.length}
• Total Budget: $${company.totalBudget.toLocaleString()}
• Total R&D: $${company.totalRnD.toLocaleString()}

📋 ALL PROJECTS IN THIS COMPANY:
`;
            company.projects.forEach((project, index) => {
                prompt += `${index + 1}. Project ${project.projectId} (${project.projectCode})
   - Name: ${project.projectName || 'No name'}
   - Budget: $${(project.budget || 0).toLocaleString()}
   - R&D: $${(project.rndExpense || 0).toLocaleString()}
   - Status: ${project.status || 'Unknown'}
`;
            });
        }
    }
    
    // 3. If asking about specific project ID (NOW WITH AI SUMMARIES!)
    const projectIdMatch = userMessage.match(/\b3\d{6}\b/g);
    if (projectIdMatch) {
        const projectId = projectIdMatch[0];
        const project = data.projects.find(p => p.projectId == projectId);
        if (project) {
            const company = data.companiesWithProjects[project.companyId];
            
            // Get latest AI summary for this project
            const aiSummary = await getLatestProjectAISummary(projectId);
            
            prompt += `🎯 PROJECT DETAILS: ${projectId}
• Project Code: ${project.projectCode}
• Project Name: ${project.projectName}
• Company: ${project.companyName} (${project.companyId})
• Budget: $${(project.TotalBudget || 0).toLocaleString()}
• R&D Expense: $${(project.RnDExpenseCurrentYear || 0).toLocaleString()}
• Status: ${project.projectStatus || 'Unknown'}
• Description: ${project.description || 'No description available'}
`;

            // Add AI Summary if available
            if (aiSummary && aiSummary.summary) {
                prompt += `
🤖 LATEST AI SUMMARY (Modified: ${aiSummary.modifiedTime}):
${aiSummary.summary}

`;
            } else {
                prompt += `
🤖 AI SUMMARY: No AI-generated summary available for this project.

`;
            }

            prompt += `🏢 COMPANY CONTEXT (${company.companyName}):
• Total Projects in Company: ${company.projects.length}
• Company Total Budget: $${company.totalBudget.toLocaleString()}
• Company Total R&D: $${company.totalRnD.toLocaleString()}

📋 OTHER PROJECTS IN SAME COMPANY (showing top 10):
`;
            const otherProjects = company.projects.filter(p => p.projectId != projectId).slice(0, 10);
            otherProjects.forEach((p, index) => {
                prompt += `${index + 1}. ${p.projectId} (${p.projectCode}) - ${p.projectName || 'No name'}
`;
            });
        }
    }
    
    // 4. If asking specifically about AI summaries or summaries in general
    if (lowerMessage.includes('summary') || lowerMessage.includes('ai summary') || 
        lowerMessage.includes('analysis') || lowerMessage.includes('ai analysis') ||
        lowerMessage.includes('summarize') || lowerMessage.includes('overview')) {
        
        // If project ID mentioned, get its AI summary
        if (projectIdMatch) {
            const projectId = projectIdMatch[0];
            const project = data.projects.find(p => p.projectId == projectId);
            const aiSummary = await getLatestProjectAISummary(projectId);
            
            if (aiSummary) {
                prompt += `🤖 AI SUMMARY FOR PROJECT ${projectId}:
• Project Name: ${project ? project.projectName : 'Unknown'}
• Summary ID: ${aiSummary.id}
• Created: ${aiSummary.createdTime}
• Last Modified: ${aiSummary.modifiedTime}

📋 DETAILED AI SUMMARY:
${aiSummary.summary}

`;
            } else {
                prompt += `🤖 AI SUMMARY: No AI-generated summary found for project ${projectId}.

`;
            }
        } else {
            // If no specific project mentioned, look for recent projects or ask for clarification
            prompt += `🤖 AI SUMMARY SYSTEM:

To get a project summary, please specify a project ID (e.g., "summary of project 3000711").

📊 RECENT PROJECTS WITH AI SUMMARIES AVAILABLE:
`;
            // Show some sample projects that might have summaries
            data.projects.slice(0, 5).forEach((project, index) => {
                prompt += `${index + 1}. Project ${project.projectId} - ${project.projectName || 'No name'}
`;
            });
            
            prompt += `
💡 TIP: Ask "summary of project [PROJECT_ID]" to get detailed AI-generated analysis.
`;
        }
    }
    
    // 5. If general query about projects
    if (lowerMessage.includes('projects') && !projectIdMatch && !companyIdMatch) {
        prompt += `📊 PROJECT SUMMARY:
• Total Projects: ${data.totalStats.totalProjects}
• Spread across ${data.totalStats.totalCompanies} companies

🏆 TOP COMPANIES BY PROJECT COUNT:
`;
        const topCompanies = Object.values(data.companiesWithProjects)
            .sort((a, b) => b.projects.length - a.projects.length)
            .slice(0, 5);
        
        topCompanies.forEach((company, index) => {
            prompt += `${index + 1}. ${company.companyName}: ${company.projects.length} projects
`;
        });
        
        prompt += `
📋 SAMPLE PROJECTS (showing top 10 by ID):
`;
        data.projects.slice(0, 10).forEach((project, index) => {
            prompt += `${index + 1}. ${project.projectId} (${project.projectCode}) - ${project.projectName || 'No name'}
`;
        });
    }
    
    // 5. Add timesheet data if relevant
    if (lowerMessage.includes('timesheet') || lowerMessage.includes('hours')) {
        prompt += `
📈 TIMESHEET DATA SUMMARY (Top 10 by hours):
`;
        data.timesheetSummary.slice(0, 10).forEach((entry, index) => {
            prompt += `${index + 1}. Project ${entry.projectId}: ${entry.totalHours} hours (${entry.entries} entries) - ${entry.company_name}
`;
        });
    }

    // Always end with context and instructions
    prompt += `
🎯 USER QUESTION: "${userMessage}"

INSTRUCTIONS:
- Use the specific data provided above to answer the user's question
- If asking about a company, I have provided ALL projects for that company
- If asking about a project, I have provided the project details plus company context
- Always reference actual numbers from the data
- Be specific and helpful in your response
- Format your answers clearly with proper structure

Please provide a comprehensive response based on the focused data set provided above.`;

    return prompt;
};

/**
 * Enhanced smart chat with optimized context selection
 */
const smartChatWithAI = async (req, res) => {
    console.log('=== OPTIMIZED Enhanced Smart Chat Controller Started ===');
    
    try {
        const { 
            message, 
            conversationHistory = []
        } = req.body;

        console.log('Processing message:', message);

        if (!message || !message.trim()) {
            return res.status(400).json(new ApiError("Message is required", 400));
        }

        // Ensure data is pre-loaded
        if (!GLOBAL_DATA_CONTEXT.isPreloaded) {
            console.log('🔄 Data not pre-loaded, loading now...');
            await preloadAllCompanyData();
        }

        // Step 1: Analyze the user message
        const contextAnalysis = await analyzeMessageContext(message);
        console.log('Context analysis:', contextAnalysis);

        // Step 2: Build SMART context prompt with AI summaries (only relevant data)
        const systemPrompt = await buildSmartContextPrompt(message, contextAnalysis);
        console.log(`📊 Smart prompt length: ${systemPrompt.length} characters (~${Math.ceil(systemPrompt.length/4)} tokens)`);
        
        // Step 3: Format conversation history
        const conversationContext = formatConversationHistory(conversationHistory);
        
        console.log('Calling AI service with optimized context...');
        
        // Step 4: Call AI service with optimized context
        let aiResponse;
        try {
            aiResponse = await callAIService(systemPrompt, conversationContext, message);
            console.log('AI response received successfully');
        } catch (aiError) {
            console.error('AI service error:', aiError.message);
            // Fallback response when AI service fails
            aiResponse = `I'm having trouble connecting to the AI service, but I can still help you with your data!

🎯 Your query: "${message}"
📊 Context analysis: ${JSON.stringify(contextAnalysis, null, 2)}

${contextAnalysis.isSummaryRequest ? '📋 Summary request detected! Please specify a project ID for detailed AI summary.' : '💡 Try asking about specific projects, companies, or use project IDs like 3000711.'}

System Status: ✅ Data loaded (${GLOBAL_DATA_CONTEXT.totalStats.totalCompanies} companies, ${GLOBAL_DATA_CONTEXT.totalStats.totalProjects} projects)`;
        }

        return res.status(200).json(new ApiResponse({
            message: aiResponse,
            context: {
                dataScope: {
                    companies: GLOBAL_DATA_CONTEXT.totalStats.totalCompanies,
                    projects: GLOBAL_DATA_CONTEXT.totalStats.totalProjects,
                    totalBudget: GLOBAL_DATA_CONTEXT.totalStats.totalBudget,
                    lastPreloadTime: GLOBAL_DATA_CONTEXT.lastPreloadTime,
                    promptLength: systemPrompt.length,
                    estimatedTokens: Math.ceil(systemPrompt.length/4)
                },
                analysis: contextAnalysis,
                hasCompleteData: GLOBAL_DATA_CONTEXT.isPreloaded,
                optimization: "Smart context selection active"
            }
        }, "Optimized smart response generated successfully"));

    } catch (error) {
        console.error('Smart chat error:', error);
        return res.status(500).json(new ApiError(
            "Failed to process smart chat request", 
            500, 
            error.message
        ));
    }
};

/**
 * Enhanced message analysis with better intent detection including summary detection
 */
const analyzeMessageContext = async (message) => {
    const analysis = {
        intent: 'general',
        entities: {
            projects: [],
            companies: [],
            projectIds: []
        },
        dataTypes: [],
        scope: 'general',
        isSummaryRequest: false
    };

    const lowerMessage = message.toLowerCase();

    // Detect summary-related requests
    const summaryKeywords = ['summary', 'summarize', 'overview', 'analysis', 'ai summary', 'ai analysis'];
    analysis.isSummaryRequest = summaryKeywords.some(keyword => lowerMessage.includes(keyword));

    // Detect intent patterns
    if (lowerMessage.includes('list') || lowerMessage.includes('show') || lowerMessage.includes('all')) {
        analysis.intent = 'list';
    } else if (analysis.isSummaryRequest) {
        analysis.intent = 'summary';
    }
    
    if (lowerMessage.includes('project')) {
        analysis.dataTypes.push('projects');
    }
    
    if (lowerMessage.includes('company') || lowerMessage.includes('companies')) {
        analysis.dataTypes.push('companies');
    }
    
    if (lowerMessage.includes('timesheet') || lowerMessage.includes('hours')) {
        analysis.dataTypes.push('timesheets');
    }

    // Detect specific project IDs
    const projectIdMatches = message.match(/\b3\d{6}\b/g);
    if (projectIdMatches) {
        analysis.entities.projectIds = projectIdMatches;
        analysis.scope = 'specific';
    }

    // Detect company IDs
    const companyIdMatches = message.match(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi);
    if (companyIdMatches) {
        analysis.entities.companies = companyIdMatches;
        analysis.scope = 'specific';
    }

    return analysis;
};

/**
 * Format conversation history (unchanged)
 */
const formatConversationHistory = (history) => {
    if (!history || history.length === 0) {
        return "This is the beginning of the conversation.";
    }

    return history.map((msg, index) => 
        `${msg.role}: ${msg.content}`
    ).join('\n');
};

/**
 * Call AI service using Gemini API
 */
const callAIService = async (systemPrompt, conversationHistory, userMessage) => {
    const API_KEY = process.env.GEMINI_API_KEY;
    const AI_SERVICE_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash-latest:generateContent';

    if (!API_KEY) {
        throw new Error('Gemini API key not configured');
    }

    const requestBody = {
        contents: [
            {
                parts: [
                    {
                        text: `${systemPrompt}\n\nPrevious conversation:\n${conversationHistory}\n\nCurrent question: ${userMessage}`
                    }
                ]
            }
        ],
        generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2000,
        }
    };

    console.log('Making Gemini AI API request...');
    
    const response = await axios.post(`${AI_SERVICE_URL}?key=${API_KEY}`, requestBody, {
        headers: {
            'Content-Type': 'application/json'
        },
        timeout: 30000
    });

    if (response.data && response.data.candidates && response.data.candidates[0] && 
        response.data.candidates[0].content && response.data.candidates[0].content.parts[0]) {
        return response.data.candidates[0].content.parts[0].text;
    } else {
        throw new Error('Invalid response from Gemini AI service');
    }
};

/**
 * Initialize data preloading with proper error handling
 */
const initializeDataPreloading = async () => {
    console.log('🚀 Initializing OPTIMIZED enhanced smart chat...');
    try {
        await preloadAllCompanyData();
        console.log('✅ Optimized data pre-loading complete - ready for smart context selection!');
    } catch (error) {
        console.error('❌ Failed to pre-load data:', error);
        // Don't exit the process, just mark as not preloaded
        GLOBAL_DATA_CONTEXT.isPreloaded = false;
    }
};

// Auto-initialize without blocking the main thread
process.nextTick(() => {
    initializeDataPreloading().catch(error => {
        console.error('❌ Initialization error:', error);
        // Don't let this crash the server
    });
});

module.exports = {
    smartChatWithAI,
    preloadAllCompanyData
};

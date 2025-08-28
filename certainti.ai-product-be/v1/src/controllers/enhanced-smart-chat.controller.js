const { ApiError } = require("../utils/ApiError");
const { ApiResponse } = require("../utils/ApiResponse");
const Project = require("../models/project.model");
const Company = require("../models/company.model");
const sequelize = require("../setups/db/index");
const axios = require("axios");

/**
 * Enhanced Smart Chat Controller with PRE-LOADED context
 * Pre-loads ALL companies and projects data at startup
 * Works without requiring pre-selected projects or companies
 * Provides immediate access to all data for efficient user experience
 */

// Global pre-loaded data store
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
 * Pre-load ALL companies and projects data for immediate LLM context
 * This runs at startup and provides instant access to all data
 */
const preloadAllCompanyData = async () => {
    console.log('🔄 Pre-loading ALL company and project data for instant LLM context...');
    
    try {
        // 1. Get all companies with comprehensive statistics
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

        // 2. Get ALL projects with complete details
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

        // 3. Organize projects by company for instant access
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
            
            // Update company totals
            companiesWithProjects[companyId].totalBudget += project.TotalBudget || 0;
            companiesWithProjects[companyId].totalExpense += project.TotalExpense || 0;
            companiesWithProjects[companyId].totalRnD += project.RnDExpenseCurrentYear || 0;
            companiesWithProjects[companyId].totalRnDHours += project.RnDHoursCurrentYear || 0;
        });

        // 4. Get timesheet data summary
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

        // 5. Store everything in global context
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
        console.log(`   💰 Total Budget: $${GLOBAL_DATA_CONTEXT.totalStats.totalBudget.toLocaleString()}`);
        console.log(`   🔬 Total R&D: $${GLOBAL_DATA_CONTEXT.totalStats.totalRnD.toLocaleString()}`);
        console.log(`   🕒 R&D Hours: ${GLOBAL_DATA_CONTEXT.totalStats.totalRnDHours.toLocaleString()}`);
        
        return GLOBAL_DATA_CONTEXT;

    } catch (error) {
        console.error('❌ Error pre-loading data:', error);
        GLOBAL_DATA_CONTEXT.isPreloaded = false;
        return null;
    }
};

/**
 * Build comprehensive system prompt with ALL pre-loaded data
 * This gives the AI immediate access to complete company and project information
 */
const buildComprehensiveSystemPrompt = (userMessage, contextAnalysis) => {
    if (!GLOBAL_DATA_CONTEXT.isPreloaded) {
        return "I don't have access to the complete data set. Please try again in a moment.";
    }

    const data = GLOBAL_DATA_CONTEXT;
    
    let prompt = `You are an intelligent business assistant with access to a comprehensive database of companies and projects. Here is the complete data context:

📊 COMPLETE DATABASE OVERVIEW:
• Total Companies: ${data.totalStats.totalCompanies}
• Total Projects: ${data.totalStats.totalProjects}
• Total Budget: $${data.totalStats.totalBudget.toLocaleString()}
• Total R&D Investment: $${data.totalStats.totalRnD.toLocaleString()}
• Total R&D Hours: ${data.totalStats.totalRnDHours.toLocaleString()}

🏢 ALL COMPANIES WITH PROJECT DETAILS:
`;

    // Add detailed company and project information
    Object.values(data.companiesWithProjects).forEach((company, index) => {
        prompt += `
${index + 1}. Company: ${company.companyName}
   • Company ID: ${company.companyId}
   • Total Projects: ${company.projects.length}
   • Total Budget: $${company.totalBudget.toLocaleString()}
   • Total R&D: $${company.totalRnD.toLocaleString()}
   
   📋 Projects in this company:`;
   
        company.projects.forEach((project, pIndex) => {
            prompt += `
      ${pIndex + 1}. Project ${project.projectId} (${project.projectCode})
         - Name: ${project.projectName || 'No name'}
         - Budget: $${(project.budget || 0).toLocaleString()}
         - R&D: $${(project.rndExpense || 0).toLocaleString()}
         - Status: ${project.status || 'Unknown'}
         - Type: ${project.type || 'Unknown'}`;
        });
        
        prompt += `\n`;
    });

    // Add timesheet information if available
    if (data.timesheetSummary.length > 0) {
        prompt += `\n📈 TIMESHEET DATA SUMMARY:
Top projects by hours worked:
`;
        data.timesheetSummary.slice(0, 10).forEach((entry, index) => {
            prompt += `${index + 1}. Project ${entry.projectId}: ${entry.totalHours} hours (${entry.entries} entries) - ${entry.company_name}\n`;
        });
    }

    prompt += `\n🎯 USER QUESTION: "${userMessage}"

📋 CONTEXT ANALYSIS: ${JSON.stringify(contextAnalysis, null, 2)}

INSTRUCTIONS:
- Use the complete data provided above to answer user questions
- When users ask "show me projects in company X", list all projects for that company
- When users ask about specific project IDs, provide details from the data
- When users ask for general information, use the comprehensive overview
- Be specific and detailed in your responses
- Format your answers clearly with proper structure
- Always use the actual data provided above, don't make assumptions

Please provide a comprehensive and helpful response based on the complete data set provided.`;

    return prompt;
};

/**
 * Enhanced smart chat with pre-loaded data context
 */
const smartChatWithAI = async (req, res) => {
    console.log('=== Enhanced Smart Chat Controller Started ===');
    
    try {
        const { 
            message, 
            conversationHistory = []
        } = req.body;

        console.log('Processing message:', message);

        // Validate required fields
        if (!message || !message.trim()) {
            return res.status(400).json(new ApiError("Message is required", 400));
        }

        // Ensure data is pre-loaded
        if (!GLOBAL_DATA_CONTEXT.isPreloaded) {
            console.log('🔄 Data not pre-loaded, loading now...');
            await preloadAllCompanyData();
        }

        // Step 1: Analyze the user message for specific context
        const contextAnalysis = await analyzeMessageContext(message);
        console.log('Context analysis:', contextAnalysis);

        // Step 2: Build comprehensive system prompt with ALL data
        const systemPrompt = buildComprehensiveSystemPrompt(message, contextAnalysis);
        
        // Step 3: Format conversation history
        const conversationContext = formatConversationHistory(conversationHistory);
        
        console.log('Calling AI service with comprehensive context...');
        
        // Step 4: Call AI service with complete data context
        const aiResponse = await callAIService(systemPrompt, conversationContext, message);

        console.log('AI response received');

        return res.status(200).json(new ApiResponse({
            response: aiResponse,
            context: {
                dataScope: {
                    companies: GLOBAL_DATA_CONTEXT.totalStats.totalCompanies,
                    projects: GLOBAL_DATA_CONTEXT.totalStats.totalProjects,
                    totalBudget: GLOBAL_DATA_CONTEXT.totalStats.totalBudget,
                    lastPreloadTime: GLOBAL_DATA_CONTEXT.lastPreloadTime
                },
                analysis: contextAnalysis,
                hasCompleteData: GLOBAL_DATA_CONTEXT.isPreloaded
            }
        }, "Smart response generated successfully"));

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
 * Analyze message context (simplified version since we have all data pre-loaded)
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
        scope: 'general'
    };

    const lowerMessage = message.toLowerCase();

    // Detect general intent patterns
    if (lowerMessage.includes('list') || lowerMessage.includes('show')) {
        analysis.intent = 'list';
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

    // Detect specific project IDs (like 3000919)
    const projectIdMatches = message.match(/\b3\d{6}\b/g);
    if (projectIdMatches) {
        analysis.entities.projectIds = projectIdMatches;
        analysis.scope = 'specific';
    }

    return analysis;
};

/**
 * Format conversation history for AI context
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
 * Call AI service with enhanced prompting
 */
const callAIService = async (systemPrompt, conversationHistory, userMessage) => {
    const API_KEY = process.env.OPENAI_API_KEY;
    const AI_SERVICE_URL = 'https://api.openai.com/v1/chat/completions';

    if (!API_KEY) {
        throw new Error('OpenAI API key not configured');
    }

    const requestBody = {
        model: "gpt-4-turbo-preview",
        messages: [
            {
                role: "system",
                content: systemPrompt
            },
            {
                role: "user", 
                content: `Previous conversation:\n${conversationHistory}\n\nCurrent question: ${userMessage}`
            }
        ],
        max_tokens: 2000,
        temperature: 0.7
    };

    console.log('Making AI API request...');
    
    const response = await axios.post(AI_SERVICE_URL, requestBody, {
        headers: {
            'Authorization': `Bearer ${API_KEY}`,
            'Content-Type': 'application/json'
        },
        timeout: 30000
    });

    if (response.data && response.data.choices && response.data.choices[0]) {
        return response.data.choices[0].message.content;
    } else {
        throw new Error('Invalid response from AI service');
    }
};

/**
 * Initialize data preloading when the module loads
 */
const initializeDataPreloading = async () => {
    console.log('🚀 Initializing enhanced smart chat with data pre-loading...');
    try {
        await preloadAllCompanyData();
        console.log('✅ Data pre-loading complete - ready for enhanced chat!');
    } catch (error) {
        console.error('❌ Failed to pre-load data:', error);
    }
};

// Auto-initialize when module loads
initializeDataPreloading();

module.exports = {
    smartChatWithAI,
    preloadAllCompanyData
};

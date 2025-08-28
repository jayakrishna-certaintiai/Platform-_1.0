const projectDataService = require('../services/projectData.service');
const aiPromptService = require('../services/aiPrompt.service');
const comprehensiveDataService = require('../services/comprehensiveData.service');
const comprehensivePromptService = require('../services/comprehensivePrompt.service');
const projectSummaryService = require('../services/projectSummary.service');
const sqlToTextService = require('../services/sqlToText.service');
const sequelize = require('../setups/db/index');
const jwt = require('jsonwebtoken');

// Extract user information from JWT token or request
function extractUserContext(req) {
    try {
        let userId = null;
        let userInfo = {};

        // Try to get user info from JWT token
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7);
            const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
            userId = decoded.userId || decoded.id || decoded.user_id;
            userInfo = decoded;
            console.log('🔑 JWT User extracted:', { userId, userInfo: Object.keys(userInfo) });
        }

        // Fallback: get from request body or query
        if (!userId) {
            userId = req.body.userId || req.query.userId || req.headers['x-user-id'];
            console.log('🔑 Fallback user ID:', userId);
        }

        return {
            userId,
            userInfo,
            projectId: req.body.projectId || req.query.projectId,
            companyId: req.body.companyId || req.query.companyId
        };
    } catch (error) {
        console.log('⚠️ Could not extract user context:', error.message);
        return {
            userId: req.body.userId || req.query.userId || null,
            userInfo: {},
            projectId: req.body.projectId || req.query.projectId,
            companyId: req.body.companyId || req.query.companyId
        };
    }
}

// Main chat function
async function chatWithAI(req, res) {
    const startTime = Date.now();
    
    try {
        const { message, conversationHistory = [] } = req.body;
        const userContext = extractUserContext(req);
        const { userId, projectId, companyId } = userContext;

        const alerts = [];
        let context = {
            dbStatus: 'disconnected',
            aiProvider: 'gemini',
            timestamp: new Date().toISOString(),
            user: userContext,
            dataStats: {}
        };

        console.log('🚀 Authenticated AI Chat Request:', { 
            userId, 
            projectId, 
            companyId,
            messageLength: message?.length,
            hasHistory: conversationHistory.length > 0
        });

        // Validate required parameters
        if (!message || message.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Message is required',
                data: {
                    response: 'Please provide a message to process.',
                    context,
                    alerts: [{
                        type: 'error',
                        message: 'No message provided'
                    }]
                }
            });
        }

        // 🔍 CHECK FOR SQL/DATA QUERY REQUEST (for account-specific mode)
        if ((projectId || companyId) && sqlToTextService.isDataQuery(message)) {
            console.log('🗄️ Detected data query request, attempting SQL conversion...');
            
            try {
                const sqlResult = await sqlToTextService.convertToSQL(message, companyId, projectId);
                
                if (sqlResult.success && sqlResult.sqlQuery) {
                    console.log(`📊 Generated SQL: ${sqlResult.sqlQuery}`);
                    
                    // Execute the SQL query
                    try {
                        const [queryResults] = await sequelize.query(sqlResult.sqlQuery);
                        console.log(`✅ SQL executed successfully, ${queryResults.length} results found`);
                        
                        // Generate human-readable explanation
                        const explanationResult = await sqlToTextService.explainSQLResult(
                            sqlResult.sqlQuery, 
                            queryResults, 
                            message
                        );
                        
                        if (explanationResult.success) {
                            const downloadContent = sqlToTextService.formatResultsForDownload(
                                message,
                                sqlResult.sqlQuery,
                                queryResults,
                                explanationResult.explanation
                            );
                            
                            // Return SQL-based response
                            return res.status(200).json({
                                success: true,
                                message: 'SQL query executed successfully',
                                data: {
                                    response: explanationResult.explanation,
                                    sqlQuery: sqlResult.sqlQuery,
                                    resultsCount: queryResults.length,
                                    rawResults: queryResults.slice(0, 10), // Limit raw results for performance
                                    context: {
                                        ...context,
                                        mode: 'sql_query',
                                        queryType: 'database',
                                        resultsFound: queryResults.length
                                    },
                                    metadata: {
                                        promptLength: 0,
                                        responseLength: explanationResult.explanation.length,
                                        processingTime: Date.now() - startTime,
                                        dataSource: 'sql_database',
                                        downloadAvailable: true,
                                        downloadContent: downloadContent.content
                                    },
                                    alerts: [
                                        ...alerts,
                                        {
                                            type: 'success',
                                            message: `SQL query executed: Found ${queryResults.length} result(s)`
                                        }
                                    ]
                                }
                            });
                        }
                    } catch (sqlExecutionError) {
                        console.log(`❌ SQL execution failed: ${sqlExecutionError.message}`);
                        
                        // Return error but continue with regular AI processing
                        alerts.push({
                            type: 'warning',
                            message: `Database query failed: ${sqlExecutionError.message}. Proceeding with AI analysis.`
                        });
                    }
                } else {
                    console.log(`⚠️ SQL generation failed: ${sqlResult.error || 'Unknown error'}`);
                }
            } catch (sqlError) {
                console.log(`❌ SQL processing error: ${sqlError.message}`);
                alerts.push({
                    type: 'info',
                    message: 'Could not generate database query. Using AI analysis instead.'
                });
            }
        }

        // Fetch user-specific data based on authentication
        let userData = {};
        let prompt = '';

        try {
            console.log('📊 Fetching authenticated user data...');
            
            if (projectId) {
                console.log('🎯 COMPREHENSIVE MODE: Fetching ALL project data including ChromaDB...');
                
                // Use comprehensive data service for complete project analysis
                try {
                    const completeProjectData = await comprehensiveDataService.getCompleteProjectData(projectId, userId);
                    console.log('✅ Complete project data fetched:', {
                        projectInfo: !!completeProjectData.projectInfo,
                        knowledgeBase: completeProjectData.knowledgeBase?.length || 0,
                        aiAssessments: completeProjectData.aiAssessments?.length || 0,
                        assessmentDetails: completeProjectData.assessmentDetails?.length || 0,
                        aiSummaries: completeProjectData.aiSummaries?.length || 0,
                        summarySections: completeProjectData.summarySections?.length || 0,
                        interactions: completeProjectData.interactions?.length || 0,
                        aiInteractions: completeProjectData.aiInteractions?.length || 0,
                        surveys: completeProjectData.surveys?.length || 0,
                        timesheets: completeProjectData.timesheets?.length || 0,
                        summarizerLogs: completeProjectData.summarizerLogs?.length || 0,
                        surveyQuestions: completeProjectData.surveyQuestions?.length || 0,
                        chromaDBEntries: completeProjectData.knowledgeBase?.filter(kb => kb.chroma_collection_name)?.length || 0
                    });

                    // Build comprehensive prompt with ALL project data
                    prompt = comprehensivePromptService.buildCompleteProjectPrompt(
                        completeProjectData, 
                        message, 
                        conversationHistory, 
                        userContext
                    );

                    // Update context with comprehensive data stats
                    context.dataStats = {
                        projects: 1,
                        knowledgeBase: completeProjectData.knowledgeBase?.length || 0,
                        aiAssessments: completeProjectData.aiAssessments?.length || 0,
                        assessmentDetails: completeProjectData.assessmentDetails?.length || 0,
                        aiSummaries: completeProjectData.aiSummaries?.length || 0,
                        summarySections: completeProjectData.summarySections?.length || 0,
                        interactions: completeProjectData.interactions?.length || 0,
                        aiInteractions: completeProjectData.aiInteractions?.length || 0,
                        surveys: completeProjectData.surveys?.length || 0,
                        timesheets: completeProjectData.timesheets?.length || 0,
                        summarizerLogs: completeProjectData.summarizerLogs?.length || 0,
                        surveyQuestions: completeProjectData.surveyQuestions?.length || 0,
                        chromaDBEntries: completeProjectData.knowledgeBase?.filter(kb => kb.chroma_collection_name)?.length || 0
                    };

                    if (completeProjectData.projectInfo) {
                        context.currentProject = {
                            id: completeProjectData.projectInfo.projectId,
                            name: completeProjectData.projectInfo.projectName,
                            code: completeProjectData.projectInfo.projectCode,
                            company: completeProjectData.projectInfo.companyName,
                            status: completeProjectData.projectInfo.projectStatus
                        };
                    }

                    console.log('✅ COMPREHENSIVE MODE: All project data integrated successfully');
                    
                    // 🔍 CHECK FOR PROJECT SUMMARY REQUEST
                    const summaryKeywords = ['summary', 'summarize', 'overview', 'project summary', 'what is this project', 'tell me about this project'];
                    const isRequestingProjectSummary = summaryKeywords.some(keyword => 
                        message.toLowerCase().includes(keyword.toLowerCase())
                    );
                    
                    if (isRequestingProjectSummary) {
                        console.log('📄 Detected project summary request, fetching existing summary...');
                        
                        try {
                            const summaryResult = await projectSummaryService.getLatestProjectSummary(projectId);
                            
                            if (summaryResult.success && summaryResult.hasData) {
                                const formattedSummary = projectSummaryService.formatSummaryForChat(summaryResult);
                                
                                console.log(`✅ Found existing project summary (ID: ${formattedSummary.id})`);
                                
                                // Return the existing summary instead of generating new one
                                return res.status(200).json({
                                    success: true,
                                    data: {
                                        response: `**PROJECT SUMMARY** (Last Updated: ${formattedSummary.modifiedDate})

${formattedSummary.content}

---
*This summary was retrieved from the database (Summary ID: ${formattedSummary.id}). You can download the full summary using the download option.*`,
                                        context: {
                                            ...context,
                                            dbStatus: 'connected',
                                            mode: 'project-summary',
                                            dataStats: {
                                                ...context.dataStats,
                                                mode: 'project-summary',
                                                totalRecords: Object.values(context.dataStats).reduce((a, b) => typeof b === 'number' ? a + b : a, 0)
                                            },
                                            summaryInfo: {
                                                id: formattedSummary.id,
                                                createdDate: formattedSummary.createdDate,
                                                modifiedDate: formattedSummary.modifiedDate,
                                                wordCount: formattedSummary.metadata.wordCount,
                                                downloadAvailable: true
                                            }
                                        },
                                        metadata: {
                                            promptLength: 0,
                                            responseLength: formattedSummary.content.length,
                                            processingTime: Date.now() - startTime,
                                            summarySource: 'database',
                                            downloadUrl: `/api/v1/chat/project-summary/${projectId}/download`
                                        }
                                    }
                                });
                            } else {
                                console.log('📭 No existing project summary found, proceeding with AI generation...');
                                // Continue with normal AI processing
                            }
                        } catch (summaryError) {
                            console.log('⚠️ Error fetching project summary:', summaryError.message);
                            // Continue with normal AI processing
                        }
                    }
                    
                } catch (comprehensiveError) {
                    console.log('⚠️ Comprehensive data failed, falling back to standard mode:', comprehensiveError.message);
                    
                    // Fallback to original project data service
                    userData = await projectDataService.getProjectFullContext(projectId, userId);
                    prompt = aiPromptService.buildContextualPrompt(userData, message, conversationHistory, userContext);
                    
                    context.dataStats = {
                        projects: userData.projects?.length || 0,
                        aiKnowledge: userData.aiKnowledge?.length || 0,
                        assessments: userData.projectAIAssessment?.length || 0,
                        summaries: userData.aiSummaries?.length || 0,
                        interactions: userData.interactions?.length || 0,
                        surveys: userData.surveys?.length || 0,
                        timesheets: userData.timesheets?.length || 0,
                        aiInteractions: userData.aiInteractions?.length || 0
                    };

                    if (userData.mainProject) {
                        context.currentProject = {
                            id: userData.mainProject.projectId,
                            name: userData.mainProject.projectName,
                            code: userData.mainProject.projectCode,
                            company: userData.mainProject.companyName,
                            status: userData.mainProject.projectStatus
                        };
                    }
                }
                
                console.log('✅ Project-specific data loaded for:', projectId);
                
            } else {
                console.log('💬 GENERAL MODE: Using general AI assistant...');
                
                // For general mode, we use the general prompt without loading user project data
                // This makes it a truly general AI assistant that can answer any question
                prompt = aiPromptService.buildGeneralPrompt(message, userContext);
                
                context.dataStats = {
                    mode: 'general_ai',
                    projects: 0,
                    aiKnowledge: 0,
                    assessments: 0,
                    summaries: 0,
                    interactions: 0,
                    surveys: 0,
                    timesheets: 0,
                    aiInteractions: 0
                };
                
                console.log('✅ General AI mode activated for user:', userId);
            }
            
            context.dbStatus = 'connected';
            
            console.log('✅ User-authenticated data loaded successfully:', context.dataStats);
            
            // Add success alert with data summary
            const totalDataPoints = Object.values(context.dataStats).reduce((sum, count) => sum + count, 0);
            if (totalDataPoints > 0) {
                alerts.push({
                    type: 'success',
                    message: `Loaded ${totalDataPoints} data records for comprehensive analysis`
                });
            }
            
        } catch (dbError) {
            console.error('❌ Database error:', dbError.message);
            context.dbStatus = 'error';
            alerts.push({
                type: 'error',
                message: `Database access failed: ${dbError.message}. Using general AI mode.`
            });
            
            // Use general prompt as fallback
            prompt = aiPromptService.buildGeneralPrompt(message, userContext);
        }

        // Call Gemini AI with user-specific context
        let aiResponse = '';
        try {
            console.log('🤖 Calling Gemini AI with user context...');
            console.log(`📝 Prompt length: ${prompt.length} characters`);
            
            const response = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contents: [{
                        parts: [{
                            text: prompt
                        }]
                    }],
                    generationConfig: {
                        temperature: 0.7,
                        topK: 40,
                        topP: 0.95,
                        maxOutputTokens: 4096,
                        stopSequences: []
                    },
                    safetySettings: [
                        {
                            category: "HARM_CATEGORY_HARASSMENT",
                            threshold: "BLOCK_MEDIUM_AND_ABOVE"
                        },
                        {
                            category: "HARM_CATEGORY_HATE_SPEECH", 
                            threshold: "BLOCK_MEDIUM_AND_ABOVE"
                        },
                        {
                            category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
                            threshold: "BLOCK_MEDIUM_AND_ABOVE"
                        },
                        {
                            category: "HARM_CATEGORY_DANGEROUS_CONTENT",
                            threshold: "BLOCK_MEDIUM_AND_ABOVE"
                        }
                    ]
                })
            });

            if (response.ok) {
                const data = await response.json();
                aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response generated';
                console.log(`✅ Gemini AI response generated (${aiResponse.length} characters)`);
            } else {
                const errorText = await response.text();
                throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
            }
        } catch (aiError) {
            console.error('❌ AI Service error:', aiError.message);
            alerts.push({
                type: 'error',
                message: `AI service error: ${aiError.message}`
            });
            
            // Generate intelligent fallback based on available data
            aiResponse = generateContextualFallback(message, userData, userContext, context.dbStatus);
        }

        // Add processing metadata to response
        const processingTime = Date.now() - startTime;
        if (context.dbStatus === 'connected' && Object.values(context.dataStats).some(count => count > 0)) {
            const totalDataPoints = Object.values(context.dataStats).reduce((sum, count) => sum + count, 0);
            aiResponse += `\n\n---\n📊 **Analysis Summary:** Processed ${totalDataPoints} data records from your authenticated session in ${processingTime}ms for this comprehensive response.`;
        }

        return res.json({
            success: true,
            message: 'Authenticated AI response generated successfully',
            data: {
                response: aiResponse,
                context,
                alerts,
                metadata: {
                    promptLength: prompt.length,
                    responseLength: aiResponse.length,
                    processingTime,
                    dataAuthenticated: context.dbStatus === 'connected',
                    userAuthenticated: !!userId
                }
            }
        });

    } catch (error) {
        console.error('❌ Authenticated chat controller error:', error);
        const processingTime = Date.now() - startTime;
        
        return res.status(500).json({
            success: false,
            message: 'Internal server error',
            data: {
                response: 'I apologize, but I encountered an unexpected error while processing your authenticated request. Please try again or contact support.',
                context: {
                    dbStatus: 'error',
                    aiProvider: 'gemini',
                    timestamp: new Date().toISOString(),
                    user: userContext || extractUserContext(req)
                },
                alerts: [{
                    type: 'error',
                    message: `System error: ${error.message}`
                }],
                metadata: {
                    processingTime,
                    errorOccurred: true
                }
            }
        });
    }
}

// Generate fallback response
function generateContextualFallback(message, userData, userContext, dbStatus) {
    const { userId, projectId, companyId } = userContext;
    const msg = message.toLowerCase();
    
    let fallback = `I'm here to help you with your project management needs. `;
    
    if (dbStatus === 'connected' && userData.mainProject) {
        fallback += `I can see you're working with **${userData.mainProject.projectName}** (${userData.mainProject.projectCode}) at ${userData.mainProject.companyName}.\n\n`;
        
        if (msg.includes('summary') || msg.includes('overview')) {
            fallback += `**Project Overview:**\n`;
            fallback += `- Status: ${userData.mainProject.projectStatus}\n`;
            fallback += `- SPOC: ${userData.mainProject.spocName}\n`;
            fallback += `- Company: ${userData.mainProject.companyName}\n\n`;
            
            if (userData.aiSummaries && userData.aiSummaries.length > 0) {
                fallback += `I have ${userData.aiSummaries.length} AI-generated summaries available for analysis.\n`;
            }
            if (userData.projectAIAssessment && userData.projectAIAssessment.length > 0) {
                fallback += `There are ${userData.projectAIAssessment.length} AI assessments completed for this project.\n`;
            }
            if (userData.timesheets && userData.timesheets.length > 0) {
                const totalHours = userData.timesheets.reduce((sum, entry) => sum + parseFloat(entry.hours || 0), 0);
                fallback += `Total logged hours: ${totalHours.toFixed(2)} across ${userData.timesheets.length} timesheet entries.\n`;
            }
        } else if (msg.includes('team') || msg.includes('resource')) {
            fallback += `**Team & Resources:**\n`;
            fallback += `- Project SPOC: ${userData.mainProject.spocName} (${userData.mainProject.spocEmail})\n`;
            if (userData.timesheets && userData.timesheets.length > 0) {
                fallback += `- ${userData.timesheets.length} recent timesheet entries available for productivity analysis\n`;
            }
        } else if (msg.includes('budget') || msg.includes('financial')) {
            fallback += `**Financial Information:**\n`;
            fallback += `- Total Budget: ${userData.mainProject.TotalBudget || 'Not specified'}\n`;
            fallback += `- Total Expense: ${userData.mainProject.TotalExpense || 'Not specified'}\n`;
            fallback += `- R&D Expense: ${userData.mainProject.RnDExpenseCurrentYear || 'Not specified'}\n`;
        } else {
            fallback += `I have access to:\n`;
            fallback += `- ${userData.projects?.length || 0} accessible projects\n`;
            fallback += `- ${userData.projectAIAssessment?.length || 0} AI assessments\n`;
            fallback += `- ${userData.interactions?.length || 0} interaction records\n`;
            fallback += `- ${userData.surveys?.length || 0} survey responses\n`;
            fallback += `- ${userData.timesheets?.length || 0} timesheet entries\n\n`;
            fallback += `Please specify what aspect you'd like me to analyze.`;
        }
    } else if (userId) {
        fallback += `I can see you're authenticated as user ${userId}. `;
        if (projectId) {
            fallback += `While I'm having trouble accessing specific data for project ${projectId}, `;
        }
        fallback += `I can still provide general project management guidance and best practices.`;
    } else {
        fallback += `I can provide general project management guidance, planning advice, and industry best practices.`;
    }
    
    fallback += `\n\nWhat specific aspect of project management would you like help with?`;
    
    return fallback;
}

// Enhanced health check with authentication testing
async function healthCheck(req, res) {
    try {
        console.log('🏥 Running authenticated health check...');
        
        const userContext = extractUserContext(req);
        
        // Test database connection
        const dbHealth = await projectDataService.getHealthStatus();
        
        // Test user data access if user is authenticated
        let userDataAccess = { status: 'not_tested' };
        if (userContext.userId) {
            try {
                const userProjects = await projectDataService.getUserProjects(userContext.userId);
                userDataAccess = { 
                    status: 'accessible', 
                    projectCount: userProjects.length 
                };
            } catch (error) {
                userDataAccess = { 
                    status: 'error', 
                    message: error.message 
                };
            }
        }
        
        // Test Gemini AI
        let aiHealth = { status: 'testing' };
        try {
            const testResponse = await fetch(`https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: "Health check - please respond with 'System OK'" }] }]
                })
            });
            
            if (testResponse.ok) {
                const data = await testResponse.json();
                const response = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
                aiHealth = { status: 'available', response: response.substring(0, 50) };
            } else {
                aiHealth = { status: 'error', message: `HTTP ${testResponse.status}` };
            }
        } catch (error) {
            aiHealth = { status: 'error', message: error.message };
        }

        return res.json({
            status: 'healthy',
            authentication: {
                userContext,
                userDataAccess
            },
            services: {
                database: dbHealth,
                geminiAI: aiHealth
            },
            environment: {
                nodeVersion: process.version,
                platform: process.platform,
                dbName: process.env.DB_NAME
            },
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        return res.status(500).json({
            status: 'error',
            error: error.message,
            timestamp: new Date().toISOString()
        });
    }
}

// Get user's accessible projects
async function getUserProjects(req, res) {
    try {
        const userContext = extractUserContext(req);
        const { userId, companyId } = userContext;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: 'User authentication required',
                data: []
            });
        }

        const projects = await projectDataService.getUserProjects(userId, companyId);
        
        return res.json({
            success: true,
            message: 'User projects retrieved successfully',
            data: projects,
            metadata: {
                userId,
                companyId,
                count: projects.length
            }
        });

    } catch (error) {
        console.error('❌ Error getting user projects:', error);
        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve user projects',
            error: error.message
        });
    }
}

// Get project summary from database
async function getProjectSummary(req, res) {
    try {
        const { projectId } = req.params;
        
        if (!projectId) {
            return res.status(400).json({
                success: false,
                error: 'Project ID is required'
            });
        }

        console.log(`📄 Getting project summary for project: ${projectId}`);
        
        // Get the latest project summary
        const summaryResult = await projectSummaryService.getLatestProjectSummary(projectId);
        
        if (!summaryResult.success) {
            return res.status(500).json({
                success: false,
                error: summaryResult.error
            });
        }

        if (!summaryResult.hasData) {
            return res.status(404).json({
                success: false,
                message: 'No project summary found for this project',
                data: null
            });
        }

        // Format summary for display
        const formattedSummary = projectSummaryService.formatSummaryForChat(summaryResult);
        
        // Get basic project info for context
        let projectInfo = {};
        try {
            const projectData = await comprehensiveDataService.getCompleteProjectData(projectId);
            if (projectData && projectData.projectInfo) {
                projectInfo = {
                    projectName: projectData.projectInfo.projectName,
                    companyName: projectData.projectInfo.companyName
                };
            }
        } catch (error) {
            console.log('⚠️ Could not fetch project info:', error.message);
        }

        return res.json({
            success: true,
            data: {
                summary: formattedSummary,
                projectInfo: projectInfo,
                downloadAvailable: true
            }
        });

    } catch (error) {
        console.error('❌ Error in getProjectSummary:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error while fetching project summary'
        });
    }
}

// Download project summary
async function downloadProjectSummary(req, res) {
    try {
        const { projectId } = req.params;
        
        if (!projectId) {
            return res.status(400).json({
                success: false,
                error: 'Project ID is required'
            });
        }

        console.log(`📥 Downloading project summary for project: ${projectId}`);
        
        // Get the latest project summary
        const summaryResult = await projectSummaryService.getLatestProjectSummary(projectId);
        
        if (!summaryResult.success || !summaryResult.hasData) {
            return res.status(404).json({
                success: false,
                message: 'No project summary available for download'
            });
        }

        // Get project info for context
        let projectInfo = {};
        try {
            const projectData = await comprehensiveDataService.getCompleteProjectData(projectId);
            if (projectData && projectData.projectInfo) {
                projectInfo = {
                    projectName: projectData.projectInfo.projectName,
                    companyName: projectData.projectInfo.companyName
                };
            }
        } catch (error) {
            console.log('⚠️ Could not fetch project info for download:', error.message);
        }

        // Generate downloadable content
        const downloadData = projectSummaryService.generateDownloadableContent(summaryResult, projectInfo);
        
        if (!downloadData) {
            return res.status(500).json({
                success: false,
                error: 'Could not generate downloadable content'
            });
        }

        // Set headers for file download
        res.setHeader('Content-Type', downloadData.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${downloadData.filename}"`);
        res.setHeader('Content-Length', Buffer.byteLength(downloadData.content, 'utf8'));
        
        console.log(`✅ Sending download: ${downloadData.filename}`);
        
        // Send the file content
        return res.send(downloadData.content);

    } catch (error) {
        console.error('❌ Error in downloadProjectSummary:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error while downloading project summary'
        });
    }
}

// Get project summary history
async function getProjectSummaryHistory(req, res) {
    try {
        const { projectId } = req.params;
        const { limit = 10 } = req.query;
        
        if (!projectId) {
            return res.status(400).json({
                success: false,
                error: 'Project ID is required'
            });
        }

        console.log(`📚 Getting summary history for project: ${projectId}`);
        
        const historyResult = await projectSummaryService.getAllProjectSummaries(projectId, parseInt(limit));
        
        if (!historyResult.success) {
            return res.status(500).json({
                success: false,
                error: historyResult.error
            });
        }

        return res.json({
            success: true,
            data: {
                summaries: historyResult.summaries,
                count: historyResult.count,
                projectId: projectId
            }
        });

    } catch (error) {
        console.error('❌ Error in getProjectSummaryHistory:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error while fetching summary history'
        });
    }
}

// Execute SQL query from natural language
async function executeSQLQuery(req, res) {
    try {
        const { message, companyId, projectId } = req.body;
        
        if (!message || message.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Message is required'
            });
        }

        console.log(`🗄️ SQL Query Request: "${message}" (Company: ${companyId}, Project: ${projectId})`);

        // Convert natural language to SQL
        const sqlResult = await sqlToTextService.convertToSQL(message, companyId, projectId);
        
        if (!sqlResult.success) {
            return res.status(400).json({
                success: false,
                error: sqlResult.error || 'Failed to generate SQL query',
                data: {
                    originalQuery: message,
                    sqlGenerated: false
                }
            });
        }

        console.log(`📊 Generated SQL: ${sqlResult.sqlQuery}`);

        // Execute the SQL query
        try {
            const [queryResults] = await sequelize.query(sqlResult.sqlQuery);
            console.log(`✅ SQL executed successfully, ${queryResults.length} results found`);
            
            // Generate human-readable explanation
            const explanationResult = await sqlToTextService.explainSQLResult(
                sqlResult.sqlQuery, 
                queryResults, 
                message
            );
            
            const downloadContent = sqlToTextService.formatResultsForDownload(
                message,
                sqlResult.sqlQuery,
                queryResults,
                explanationResult.explanation || `Found ${queryResults.length} results for your query.`
            );
            
            return res.json({
                success: true,
                data: {
                    originalQuery: message,
                    sqlQuery: sqlResult.sqlQuery,
                    explanation: explanationResult.explanation || `Found ${queryResults.length} results for your query.`,
                    resultsCount: queryResults.length,
                    results: queryResults.slice(0, 100), // Limit results for performance
                    downloadContent: downloadContent.content,
                    metadata: {
                        queryExecuted: true,
                        executionTime: new Date().toISOString(),
                        companyId: companyId,
                        projectId: projectId
                    }
                }
            });
            
        } catch (sqlExecutionError) {
            console.error(`❌ SQL execution failed: ${sqlExecutionError.message}`);
            
            return res.status(400).json({
                success: false,
                error: `SQL execution failed: ${sqlExecutionError.message}`,
                data: {
                    originalQuery: message,
                    sqlQuery: sqlResult.sqlQuery,
                    sqlGenerated: true,
                    sqlExecuted: false
                }
            });
        }
        
    } catch (error) {
        console.error('❌ Error in executeSQLQuery:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error while processing SQL query'
        });
    }
}

// Download SQL query results
async function downloadSQLResults(req, res) {
    try {
        const { message, companyId, projectId } = req.body;
        
        if (!message) {
            return res.status(400).json({
                success: false,
                error: 'Query message is required'
            });
        }

        // Convert natural language to SQL
        const sqlResult = await sqlToTextService.convertToSQL(message, companyId, projectId);
        
        if (!sqlResult.success) {
            return res.status(400).json({
                success: false,
                error: 'Failed to generate SQL query'
            });
        }

        // Execute the SQL query
        const [queryResults] = await sequelize.query(sqlResult.sqlQuery);
        
        // Generate explanation
        const explanationResult = await sqlToTextService.explainSQLResult(
            sqlResult.sqlQuery, 
            queryResults, 
            message
        );
        
        // Generate download content
        const downloadContent = sqlToTextService.formatResultsForDownload(
            message,
            sqlResult.sqlQuery,
            queryResults,
            explanationResult.explanation || `Query results for: ${message}`
        );
        
        // Set download headers
        res.setHeader('Content-Type', downloadContent.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${downloadContent.filename}"`);
        
        res.send(downloadContent.content);
        
    } catch (error) {
        console.error('❌ Error in downloadSQLResults:', error);
        return res.status(500).json({
            success: false,
            error: 'Internal server error while generating download'
        });
    }
}

module.exports = {
    chatWithAI,
    healthCheck,
    getUserProjects,
    getProjectSummary,
    downloadProjectSummary,
    getProjectSummaryHistory,
    executeSQLQuery,
    downloadSQLResults
};

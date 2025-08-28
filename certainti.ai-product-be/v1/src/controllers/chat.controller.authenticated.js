const projectDataService = require('../services/projectData.service');
const aiPromptService = require('../services/aiPrompt.service');
const jwt = require('jsonwebtoken');

class AuthenticatedChatController {
    // Extract user information from JWT token
    extractUserContext(req) {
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

    async chatWithAI(req, res) {
        const startTime = Date.now();
        
        try {
            const { message, conversationHistory = [] } = req.body;
            const userContext = this.extractUserContext(req);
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

            // Fetch user-specific data based on authentication
            let userData = {};
            let prompt = '';

            try {
                console.log('📊 Fetching authenticated user data...');
                
                if (projectId) {
                    // Get specific project data with full context
                    userData = await projectDataService.getProjectFullContext(projectId, userId);
                    console.log('✅ Project-specific data loaded for:', projectId);
                } else {
                    // Get general user data
                    userData = await projectDataService.getUserProjectData(userId, null, companyId);
                    console.log('✅ General user data loaded for:', userId);
                }
                
                context.dbStatus = 'connected';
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

                // Add project-specific context if available
                if (userData.mainProject) {
                    context.currentProject = {
                        id: userData.mainProject.projectId,
                        name: userData.mainProject.projectName,
                        code: userData.mainProject.projectCode,
                        company: userData.mainProject.companyName,
                        status: userData.mainProject.projectStatus
                    };
                }

                // Build comprehensive prompt with user data
                prompt = aiPromptService.buildContextualPrompt(userData, message, conversationHistory, userContext);
                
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
                
                const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${process.env.GEMINI_API_KEY}`, {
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
                aiResponse = this.generateContextualFallback(message, userData, userContext, context.dbStatus);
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
                        user: userContext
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

    generateContextualFallback(message, userData, userContext, dbStatus) {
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
    async healthCheck(req, res) {
        try {
            console.log('🏥 Running authenticated health check...');
            
            const userContext = this.extractUserContext(req);
            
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
                const testResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${process.env.GEMINI_API_KEY}`, {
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
    async getUserProjects(req, res) {
        try {
            const userContext = this.extractUserContext(req);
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
}

module.exports = new AuthenticatedChatController();

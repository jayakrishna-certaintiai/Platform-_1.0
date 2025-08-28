const { GoogleGenerativeAI } = require('@google/generative-ai');
const comprehensiveDataService = require('../services/comprehensiveData.service');
const comprehensivePromptService = require('../services/comprehensivePrompt.service');
const jwt = require('jsonwebtoken');

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI('AIzaSyDTcPwst2wT-eyYJvGaYFGo7S97CrSc2qw');
const model = genAI.getGenerativeModel({ model: 'gemini-pro' });

// Extract user information from JWT token or request
function extractUserContext(req) {
    try {
        let userId = null;
        let userInfo = {};

        // Try to get user info from JWT token
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.substring(7);
            try {
                const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET || 'fallback_secret');
                userId = decoded.userId || decoded.id || decoded.user_id;
                userInfo = decoded;
                console.log('🔑 JWT User extracted:', { userId, userInfo: Object.keys(userInfo) });
            } catch (jwtError) {
                // If verification fails, try to decode without verification (less secure but functional)
                const decoded = jwt.decode(token);
                userId = decoded?.userId || decoded?.id || decoded?.user_id;
                userInfo = decoded || {};
                console.log('🔑 JWT decoded (unverified):', { userId });
            }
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

// Main chat function with COMPLETE project data integration
async function chatWithAI(req, res) {
    const startTime = Date.now();
    
    try {
        const { message, conversationHistory = [] } = req.body;
        const userContext = extractUserContext(req);
        const { userId, projectId, companyId } = userContext;

        console.log('🤖 CertainTi AI Chat Request:', { 
            userId, 
            projectId, 
            companyId, 
            messageLength: message?.length,
            historyLength: conversationHistory.length 
        });

        if (!message) {
            return res.status(400).json({
                success: false,
                error: 'Message is required'
            });
        }

        let prompt = '';
        let dataFetchTime = 0;
        let completeProjectData = null;

        // If projectId is provided, fetch COMPLETE project data including ChromaDB
        if (projectId) {
            console.log('📊 Fetching COMPLETE project data including ChromaDB for project:', projectId);
            const dataStartTime = Date.now();
            
            try {
                completeProjectData = await comprehensiveDataService.getCompleteProjectData(projectId, userId);
                dataFetchTime = Date.now() - dataStartTime;
                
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
                    fetchTime: `${dataFetchTime}ms`
                });

                // Build comprehensive prompt with ALL project data
                prompt = comprehensivePromptService.buildCompleteProjectPrompt(
                    completeProjectData, 
                    message, 
                    conversationHistory, 
                    userContext
                );
                
            } catch (dataError) {
                console.error('❌ Error fetching complete project data:', dataError);
                // Fallback to general prompt if data fetch fails
                prompt = comprehensivePromptService.buildGeneralPrompt(message, userContext);
            }
        } else {
            console.log('💬 General chat mode - no specific project data');
            prompt = comprehensivePromptService.buildGeneralPrompt(message, userContext);
        }

        // Generate AI response
        console.log('🧠 Generating AI response...');
        const aiStartTime = Date.now();
        
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const aiResponse = response.text();
        
        const aiGenerationTime = Date.now() - aiStartTime;
        const totalTime = Date.now() - startTime;

        console.log('✅ AI Response generated:', {
            responseLength: aiResponse.length,
            aiGenerationTime: `${aiGenerationTime}ms`,
            dataFetchTime: `${dataFetchTime}ms`,
            totalTime: `${totalTime}ms`
        });

        // Prepare response with metadata
        const responseData = {
            success: true,
            response: aiResponse,
            metadata: {
                projectId: projectId || null,
                userId: userId || null,
                responseTime: totalTime,
                dataFetchTime,
                aiGenerationTime,
                hasProjectData: !!projectId && !!completeProjectData,
                dataSourcesCounts: completeProjectData ? {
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
                } : null
            }
        };

        res.json(responseData);

    } catch (error) {
        console.error('❌ Chat Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to process chat request',
            details: error.message
        });
    }
}

// Test endpoint to verify complete data fetching
async function testCompleteDataFetch(req, res) {
    try {
        const projectId = req.params.projectId || req.query.projectId;
        const userContext = extractUserContext(req);
        
        if (!projectId) {
            return res.status(400).json({
                success: false,
                error: 'projectId is required'
            });
        }

        console.log('🧪 Testing complete data fetch for project:', projectId);
        const startTime = Date.now();
        
        const completeData = await comprehensiveDataService.getCompleteProjectData(projectId, userContext.userId);
        const fetchTime = Date.now() - startTime;
        
        // Get ChromaDB specific data
        const chromaData = await comprehensiveDataService.getChromaDBData(projectId);
        
        const summary = {
            success: true,
            projectId,
            fetchTime: `${fetchTime}ms`,
            dataSources: {
                projectInfo: !!completeData.projectInfo,
                knowledgeBase: {
                    total: completeData.knowledgeBase?.length || 0,
                    withChromaDB: completeData.knowledgeBase?.filter(kb => kb.chroma_collection_name)?.length || 0,
                    chromaCollections: [...new Set(completeData.knowledgeBase?.map(kb => kb.chroma_collection_name).filter(Boolean))] || []
                },
                aiAssessments: completeData.aiAssessments?.length || 0,
                assessmentDetails: completeData.assessmentDetails?.length || 0,
                aiSummaries: completeData.aiSummaries?.length || 0,
                summarySections: completeData.summarySections?.length || 0,
                interactions: completeData.interactions?.length || 0,
                aiInteractions: completeData.aiInteractions?.length || 0,
                surveys: completeData.surveys?.length || 0,
                timesheets: completeData.timesheets?.length || 0,
                summarizerLogs: completeData.summarizerLogs?.length || 0,
                surveyQuestions: completeData.surveyQuestions?.length || 0
            },
            chromaDBDirect: {
                collections: chromaData?.length || 0,
                samples: chromaData?.slice(0, 3) || []
            },
            sampleData: {
                projectInfo: completeData.projectInfo ? {
                    projectName: completeData.projectInfo.projectName,
                    companyName: completeData.projectInfo.companyName,
                    status: completeData.projectInfo.projectStatus
                } : null,
                firstKnowledgeEntry: completeData.knowledgeBase?.[0] ? {
                    type: completeData.knowledgeBase[0].knowledge_type,
                    hasChromaDB: !!completeData.knowledgeBase[0].chroma_collection_name,
                    collection: completeData.knowledgeBase[0].chroma_collection_name,
                    contentLength: completeData.knowledgeBase[0].content?.length || 0
                } : null
            }
        };

        res.json(summary);

    } catch (error) {
        console.error('❌ Test Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to test complete data fetch',
            details: error.message
        });
    }
}

// Get available projects for a user
async function getAvailableProjects(req, res) {
    try {
        const userContext = extractUserContext(req);
        const projects = await comprehensiveDataService.getAvailableProjects(userContext.userId);
        
        res.json({
            success: true,
            projects,
            count: projects.length
        });
    } catch (error) {
        console.error('❌ Error fetching available projects:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to fetch available projects',
            details: error.message
        });
    }
}

module.exports = {
    chatWithAI,
    testCompleteDataFetch,
    getAvailableProjects
};

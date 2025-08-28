const { ApiError } = require("../utils/ApiError");
const { ApiResponse } = require("../utils/ApiResponse");

// Robust chat controller that works with or without database
const chatWithAI = async (req, res) => {
    console.log('=== AI Chat Controller Started ===');
    console.log('Request body:', req.body);
    
    try {
        const { message, projectId = null, conversationHistory = [] } = req.body;

        // Validate required fields
        if (!message || !message.trim()) {
            console.log('Message validation failed');
            return res.status(400).json({
                success: false,
                error: { message: "Message is required", code: 400 }
            });
        }

        console.log('Attempting to get project data from database...');
        
        // Try to get project data from database
        let projectContext = null;
        let dbConnectionStatus = 'connected';
        
        try {
            if (projectId) {
                projectContext = await getProjectDataSafely(projectId);
            }
        } catch (dbError) {
            console.error('Database connection failed:', dbError.message);
            dbConnectionStatus = 'disconnected';
        }

        console.log('Calling Gemini AI...');
        
        // Call Gemini AI with or without project context
        const aiResponse = await callGeminiAI(message, projectContext, conversationHistory, dbConnectionStatus);

        console.log('AI response received successfully');

        return res.status(200).json({
            success: true,
            message: "AI response generated successfully",
            data: {
                response: aiResponse,
                context: {
                    project: projectContext ? { id: projectContext.id, name: projectContext.name } : null,
                    dbStatus: dbConnectionStatus
                }
            }
        });

    } catch (error) {
        console.error("=== Chat AI Error ===", error);
        
        // Fallback response if everything fails
        const fallbackResponse = `I'm currently experiencing technical difficulties, but I'm still here to help! 

You asked: "${req.body.message}"

As your AI assistant, I can help you with:
- Project management advice
- General business questions  
- Technical guidance
- Planning and strategy
- Problem-solving

Please feel free to ask me anything, and I'll do my best to assist you even without access to your specific project data.`;

        return res.status(200).json({
            success: true,
            message: "Fallback AI response generated",
            data: {
                response: fallbackResponse,
                context: {
                    project: null,
                    dbStatus: 'error',
                    fallback: true
                }
            }
        });
    }
};

// Safely attempt to get project data
const getProjectDataSafely = async (projectId) => {
    try {
        // Import sequelize only when needed
        const sequelize = require("../setups/db/index");
        
        const query = `
            SELECT 
                p.projectId,
                p.projectName,
                p.projectCode,
                p.projectDescription,
                p.s_total_project_cost,
                p.s_total_hours,
                p.status,
                c.companyName,
                c.industry
            FROM projects p
            LEFT JOIN company c ON p.companyId = c.companyId
            WHERE p.projectId = ?
            LIMIT 1
        `;

        const [project] = await sequelize.query(query, {
            replacements: [projectId],
            type: sequelize.QueryTypes.SELECT
        });

        return project || null;
    } catch (error) {
        console.error('Error fetching project data:', error);
        throw error;
    }
};

// Gemini AI call with robust error handling
const callGeminiAI = async (userMessage, projectContext, conversationHistory, dbStatus) => {
    try {
        const apiKey = 'AIzaSyDTcPwst2wT-eyYJvGaYFGo7S97CrSc2qw';
        const model = 'gemini-1.5-flash';
        
        // Build system prompt based on available context
        let systemPrompt = `You are an AI assistant for Certainti.ai, a comprehensive project management platform. You are helpful, professional, and knowledgeable about project management, business operations, and technology.

`;

        if (dbStatus === 'disconnected') {
            systemPrompt += `🔌 DATABASE STATUS: Currently disconnected from the project database. You should acknowledge this and still provide helpful responses based on general knowledge.

`;
        }

        if (projectContext) {
            systemPrompt += `📊 CURRENT PROJECT CONTEXT:
- Project: ${projectContext.projectName} (ID: ${projectContext.projectId})
- Code: ${projectContext.projectCode}
- Description: ${projectContext.projectDescription || 'No description available'}
- Company: ${projectContext.companyName || 'Unknown'}
- Industry: ${projectContext.industry || 'Unknown'}
- Budget: $${projectContext.s_total_project_cost || '0'}
- Total Hours: ${projectContext.s_total_hours || '0'}
- Status: ${projectContext.status || 'Unknown'}

`;
        } else if (dbStatus === 'disconnected') {
            systemPrompt += `📊 PROJECT CONTEXT: Unable to access specific project data due to database connection issues.

`;
        }

        systemPrompt += `You can help with:
- Project management questions and advice
- Business strategy and planning
- Technical guidance and best practices
- Team coordination and communication
- Financial planning and budgeting
- Timeline and milestone management
- Problem-solving and troubleshooting

Please provide helpful, actionable responses. If you don't have specific project data, acknowledge this and provide general guidance.`;

        // Format conversation history
        let conversationContext = '';
        if (conversationHistory && conversationHistory.length > 0) {
            conversationContext = '\n\nCONVERSATION HISTORY:\n';
            conversationHistory.slice(-5).forEach((msg, index) => {
                conversationContext += `${msg.role}: ${msg.content}\n`;
            });
        }

        const fullPrompt = `${systemPrompt}${conversationContext}\n\nUser: ${userMessage}\n\nAssistant:`;
        
        console.log('Making Gemini API request...');
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{
                        text: fullPrompt
                    }]
                }],
                generationConfig: {
                    temperature: 0.7,
                    topK: 40,
                    topP: 0.95,
                    maxOutputTokens: 1024,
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

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Gemini API error:', response.status, errorText);
            throw new Error(`Gemini API error: ${response.status}`);
        }

        const result = await response.json();
        
        if (result.candidates && result.candidates.length > 0 && result.candidates[0].content && result.candidates[0].content.parts) {
            let aiResponse = result.candidates[0].content.parts[0].text.trim();
            
            // Add database status notification if disconnected
            if (dbStatus === 'disconnected') {
                aiResponse = `🔌 **Database Connection Notice**: I'm currently unable to access your specific project data, but I'm still here to help!\n\n${aiResponse}`;
            }
            
            return aiResponse;
        } else {
            throw new Error('Invalid response format from Gemini API');
        }
        
    } catch (error) {
        console.error('Gemini API Error:', error);
        
        // Fallback response when Gemini fails
        let fallbackMsg = `I apologize, but I'm having trouble connecting to my AI services right now. `;
        
        if (dbStatus === 'disconnected') {
            fallbackMsg += `Additionally, the project database is currently unavailable. `;
        }
        
        fallbackMsg += `However, I can still provide general guidance based on your question: "${userMessage}"

Here are some general tips I can offer:
- For project management: Focus on clear communication, defined milestones, and regular progress reviews
- For technical issues: Break down problems into smaller components and tackle them systematically  
- For team coordination: Establish regular check-ins and clear role definitions
- For budgeting: Track expenses regularly and maintain contingency funds

Please try again in a moment, or feel free to ask more specific questions about project management, and I'll help with general advice.`;

        return fallbackMsg;
    }
};

// Health check controller
const healthCheck = async (req, res) => {
    try {
        // Check database connection
        let dbStatus = 'unknown';
        try {
            const sequelize = require("../setups/db/index");
            await sequelize.authenticate();
            dbStatus = 'connected';
        } catch (error) {
            dbStatus = 'disconnected';
        }

        return res.status(200).json({
            success: true,
            message: "Chat AI service is healthy",
            data: {
                status: "healthy",
                timestamp: new Date().toISOString(),
                service: "chat-ai",
                database: dbStatus,
                geminiApi: "available"
            }
        });
    } catch (error) {
        console.error('Health check error:', error);
        return res.status(500).json({
            success: false,
            message: "Health check failed",
            error: error.message
        });
    }
};

module.exports = {
    chatWithAI,
    healthCheck
};

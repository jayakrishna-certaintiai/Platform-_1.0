// Simple and reliable AI chat controller
const chatWithAI = async (req, res) => {
    console.log('🤖 AI Chat Request Received');
    console.log('Request Body:', req.body);
    
    try {
        const { message, projectId = null, conversationHistory = [] } = req.body;

        // Validate message
        if (!message || typeof message !== 'string' || !message.trim()) {
            return res.status(400).json({
                success: false,
                error: "Message is required and must be a non-empty string",
                data: null
            });
        }

        console.log('📝 Processing message:', message);

        // Initialize response structure
        const response = {
            success: true,
            message: "AI response generated successfully",
            data: {
                response: "",
                context: {
                    project: null,
                    dbStatus: "unknown",
                    aiProvider: "gemini",
                    timestamp: new Date().toISOString()
                },
                alerts: []
            }
        };

        // Try to fetch project data if projectId is provided
        if (projectId) {
            console.log('🔍 Attempting to fetch project data for ID:', projectId);
            try {
                const projectData = await fetchProjectData(projectId);
                if (projectData) {
                    response.data.context.project = {
                        id: projectData.projectId,
                        name: projectData.projectName,
                        code: projectData.projectCode,
                        status: projectData.status
                    };
                    response.data.context.dbStatus = "connected";
                    console.log('✅ Project data fetched successfully');
                } else {
                    response.data.context.dbStatus = "connected";
                    response.data.alerts.push({
                        type: "warning",
                        message: `Project with ID ${projectId} not found in database`
                    });
                    console.log('⚠️ Project not found');
                }
            } catch (dbError) {
                console.error('❌ Database connection failed:', dbError.message);
                response.data.context.dbStatus = "disconnected";
                response.data.alerts.push({
                    type: "error",
                    message: "Database connection failed - AI will work with general knowledge only"
                });
            }
        } else {
            response.data.context.dbStatus = "not_requested";
        }

        // Call Gemini AI
        console.log('🚀 Calling Gemini AI...');
        try {
            const aiResponse = await callGeminiAPI(message, response.data.context, conversationHistory);
            response.data.response = aiResponse;
            console.log('✅ Gemini AI response received');
        } catch (aiError) {
            console.error('❌ Gemini AI failed:', aiError.message);
            response.data.alerts.push({
                type: "error",
                message: "AI service temporarily unavailable - using fallback response"
            });
            response.data.response = generateFallbackResponse(message, response.data.context);
        }

        return res.status(200).json(response);

    } catch (error) {
        console.error('💥 Unexpected error in chat controller:', error);
        return res.status(500).json({
            success: false,
            error: "Internal server error",
            data: {
                response: generateFallbackResponse(req.body?.message || "Hello", { dbStatus: "error" }),
                context: {
                    project: null,
                    dbStatus: "error",
                    aiProvider: "fallback",
                    timestamp: new Date().toISOString()
                },
                alerts: [{
                    type: "error",
                    message: "System error occurred - using fallback response"
                }]
            }
        });
    }
};

// Fetch project data safely
const fetchProjectData = async (projectId) => {
    try {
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
        throw new Error(`Database query failed: ${error.message}`);
    }
};

// Call Gemini API
const callGeminiAPI = async (userMessage, context, conversationHistory) => {
    const apiKey = 'AIzaSyDTcPwst2wT-eyYJvGaYFGo7S97CrSc2qw';
    const model = 'gemini-1.5-flash';
    
    // Build system prompt
    let systemPrompt = `You are an AI assistant for Certainti.ai, a project management platform. You are helpful, professional, and knowledgeable.

`;

    // Add database status information
    if (context.dbStatus === "disconnected") {
        systemPrompt += `🔌 IMPORTANT: The project database is currently unavailable. You should acknowledge this limitation but still provide helpful general advice.

`;
    } else if (context.dbStatus === "connected" && context.project) {
        systemPrompt += `📊 CURRENT PROJECT:
- Name: ${context.project.name}
- Code: ${context.project.code}
- Status: ${context.project.status}

`;
    }

    systemPrompt += `You specialize in:
- Project management advice and best practices
- Team coordination and communication strategies
- Business planning and strategy
- Technical guidance and problem-solving
- Financial planning and budgeting
- Timeline and milestone management

Provide clear, actionable responses. Be concise but helpful.`;

    // Add conversation history
    let conversationContext = '';
    if (conversationHistory && conversationHistory.length > 0) {
        conversationContext = '\n\nRecent conversation:\n';
        conversationHistory.slice(-3).forEach((msg) => {
            conversationContext += `${msg.role}: ${msg.content}\n`;
        });
    }

    const fullPrompt = `${systemPrompt}${conversationContext}\n\nUser: ${userMessage}\n\nAssistant:`;

    // Make API call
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
        throw new Error(`Gemini API error: ${response.status} - ${errorText}`);
    }

    const result = await response.json();
    
    if (result.candidates && result.candidates.length > 0 && 
        result.candidates[0].content && result.candidates[0].content.parts) {
        return result.candidates[0].content.parts[0].text.trim();
    } else {
        throw new Error('Invalid response format from Gemini API');
    }
};

// Generate fallback response when AI fails
const generateFallbackResponse = (userMessage, context) => {
    const responses = [
        `Thank you for your message: "${userMessage}"`,
        `I understand you're asking about: "${userMessage}"`,
        `Regarding your question: "${userMessage}"`
    ];
    
    const randomResponse = responses[Math.floor(Math.random() * responses.length)];
    
    let fallback = `${randomResponse}

I'm currently experiencing technical difficulties with my AI services, but I can still provide some general guidance:

**For Project Management:**
- Break down large tasks into smaller, manageable components
- Set clear deadlines and milestones
- Maintain regular communication with team members
- Document important decisions and changes

**For Team Coordination:**
- Hold regular stand-up meetings
- Use project management tools for task tracking
- Establish clear roles and responsibilities
- Encourage open communication

**For Problem Solving:**
- Identify the root cause of issues
- Brainstorm multiple solutions
- Evaluate pros and cons of each option
- Implement solutions incrementally

`;

    if (context.dbStatus === "disconnected") {
        fallback += `\n📊 **Note:** I'm also unable to access your specific project data at the moment due to database connectivity issues.`;
    }

    fallback += `\n\nPlease try again in a moment, or feel free to ask more specific questions about project management, and I'll help with general best practices.`;

    return fallback;
};

// Health check endpoint
const healthCheck = async (req, res) => {
    try {
        let dbStatus = "unknown";
        
        // Test database connection
        try {
            const sequelize = require("../setups/db/index");
            await sequelize.authenticate();
            dbStatus = "connected";
        } catch (error) {
            dbStatus = "disconnected";
        }

        // Test Gemini API
        let geminiStatus = "unknown";
        try {
            const testResponse = await callGeminiAPI("Hello", { dbStatus }, []);
            geminiStatus = testResponse ? "available" : "unavailable";
        } catch (error) {
            geminiStatus = "unavailable";
        }

        return res.status(200).json({
            success: true,
            message: "Chat AI service health check complete",
            data: {
                status: "healthy",
                timestamp: new Date().toISOString(),
                services: {
                    database: dbStatus,
                    geminiAPI: geminiStatus,
                    fallbackMode: geminiStatus === "unavailable" ? "enabled" : "disabled"
                }
            }
        });
    } catch (error) {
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

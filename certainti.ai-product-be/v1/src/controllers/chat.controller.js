const { ApiError } = require("../utils/ApiError");
const { ApiResponse } = require("../utils/ApiResponse");
const Project = require("../models/project.model");
const Company = require("../models/company.model");
const projectQueries = require("../queries/project.queries");
const sequelize = require("../setups/db/index");

// Chat with AI controller
const chatWithAI = async (req, res) => {
    console.log('=== ChatWithAI Controller Started ===');
    console.log('Request body:', req.body);
    
    try {
        const { 
            message, 
            conversationHistory = [], 
            projectId = null, 
            companyId = null 
        } = req.body;

        console.log('Extracted parameters:', { message, projectId, companyId });

        // Validate required fields
        if (!message || !message.trim()) {
            console.log('Message validation failed');
            return res.status(400).json(new ApiError("Message is required", 400));
        }

        console.log('Starting context gathering...');
        
        // Get comprehensive project and company context if provided
        let projectContext = null;
        let companyContext = null;

        if (projectId) {
            console.log('Getting project context for projectId:', projectId);
            // Get detailed project information including team, financials, timesheets
            try {
                projectContext = await getComprehensiveProjectData(projectId);
                console.log('Project context gathered:', !!projectContext);
            } catch (error) {
                console.error('Error getting project context:', error);
                // Continue without project context
            }
        } else if (companyId) {
            console.log('Getting company context for companyId:', companyId);
            try {
                const company = await Company.findOne({
                    where: { companyId },
                    attributes: ['companyId', 'name', 'industry', 'primaryCurrency', 'email', 'phone', 'website']
                });
                
                if (company) {
                    companyContext = company;
                    console.log('Company context gathered:', !!companyContext);
                }
            } catch (error) {
                console.error('Error getting company context:', error);
                // Continue without company context
            }
        }

        console.log('Building system prompt...');
        // Build the AI prompt with comprehensive context
        const systemPrompt = buildSystemPrompt(companyContext, projectContext);
        const conversationContext = formatConversationHistory(conversationHistory);
        
        console.log('Calling AI service...');
        // Call the AI service
        const aiResponse = await callAIService(systemPrompt, conversationContext, message);

        console.log('AI response received:', !!aiResponse);

        return res.status(200).json(new ApiResponse({
            response: aiResponse,
            context: {
                project: projectContext ? {
                    id: projectContext.id,
                    name: projectContext.name,
                    code: projectContext.code
                } : null,
                company: companyContext
            }
        }, "AI response generated successfully", true));

    } catch (error) {
        console.error("=== Chat AI Error ===", error);
        console.error("Error stack:", error.stack);
        return res.status(500).json(new ApiError(error.message || "Internal server error", 500, error));
    }
};

// Get comprehensive project data including all related information
const getComprehensiveProjectData = async (projectId) => {
    try {
        // Get basic project information
        const project = await Project.findOne({
            where: { projectId },
            include: [{
                model: Company,
                as: 'company',
                attributes: ['companyId', 'name', 'industry', 'primaryCurrency']
            }]
        });

        if (!project) {
            return null;
        }

        // Get team members
        const teamQuery = `
            SELECT 
                c.name,
                c.email,
                c.phone,
                pt.projectRole,
                pt.hourlyRate,
                pt.totalHours,
                pt.totalExpense
            FROM project_team pt
            JOIN contacts c ON pt.contactId = c.contactId
            WHERE pt.projectId = ?
        `;
        const [teamMembers] = await sequelize.query(teamQuery, {
            replacements: [projectId],
            type: sequelize.QueryTypes.SELECT
        });

        // Get project financials
        const financialQuery = `
            SELECT 
                fteCost,
                subconCost,
                totalProjectCost,
                rndCredits,
                rndPotential,
                rndFinal,
                s_fte_hours as fteHours,
                s_subcon_hours as subconHours,
                s_total_hours as totalHours
            FROM projects 
            WHERE projectId = ?
        `;
        const [financials] = await sequelize.query(financialQuery, {
            replacements: [projectId],
            type: sequelize.QueryTypes.SELECT
        });

        // Get recent timesheets summary
        const timesheetQuery = `
            SELECT 
                COUNT(*) as totalTimesheets,
                SUM(totalHours) as totalLoggedHours,
                MAX(weekEndingDate) as lastTimesheetDate
            FROM timesheets 
            WHERE projectId = ?
        `;
        const [timesheetSummary] = await sequelize.query(timesheetQuery, {
            replacements: [projectId],
            type: sequelize.QueryTypes.SELECT
        });

        // Get project milestones
        const milestoneQuery = `
            SELECT 
                milestoneName,
                milestoneDescription,
                startDate,
                endDate,
                status,
                completionPercentage
            FROM project_milestones 
            WHERE projectId = ?
            ORDER BY startDate
        `;
        const [milestones] = await sequelize.query(milestoneQuery, {
            replacements: [projectId],
            type: sequelize.QueryTypes.SELECT
        });

        // Get recent interactions/surveys
        const interactionQuery = `
            SELECT 
                COUNT(*) as totalInteractions,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completedInteractions,
                MAX(sentdate) as lastInteractionDate
            FROM master_interactions 
            WHERE projectId = ?
        `;
        const [interactionSummary] = await sequelize.query(interactionQuery, {
            replacements: [projectId],
            type: sequelize.QueryTypes.SELECT
        });

        // Compile comprehensive project context
        const comprehensiveContext = {
            id: project.projectId,
            code: project.code,
            name: project.name,
            description: project.description,
            status: project.status,
            teamLead: project.teamLead,
            spocEmail: project.spocEmail,
            projectType: project.projectType,
            fiscalYear: project.fiscalYear,
            startDate: project.startDate,
            endDate: project.endDate,
            company: project.company,
            
            // Financial information
            financials: financials[0] || {},
            
            // Team information
            team: {
                members: teamMembers || [],
                totalMembers: teamMembers?.length || 0
            },
            
            // Timesheet summary
            timesheets: timesheetSummary[0] || {},
            
            // Milestones
            milestones: milestones || [],
            
            // Interactions summary
            interactions: interactionSummary[0] || {},
            
            // Status summary
            statusSummary: {
                projectStatus: project.status,
                dataGathering: project.s_data_gathering,
                technicalSummary: project.s_technical_summary_status,
                financialSummary: project.s_financial_summary_status,
                surveyStatus: project.s_survey_status
            }
        };

        return comprehensiveContext;
    } catch (error) {
        console.error('Error fetching comprehensive project data:', error);
        return null;
    }
};

// Build system prompt with comprehensive context
const buildSystemPrompt = (companyContext, projectContext) => {
    let prompt = `You are an intelligent AI assistant for Certainti.ai, a comprehensive R&D project management platform. You help users with project management, financial tracking, R&D activities, compliance documentation, and business intelligence.

Your primary capabilities include:
- Project status and timeline management
- Technical summaries and documentation reviews
- Budget allocations and expense tracking
- Team assignments and employee information
- Document management and compliance workflows
- Survey and interaction tracking
- Real-time project data analysis and insights
- R&D credit calculations and compliance reporting

`;

    if (companyContext) {
        prompt += `Company Context:
- Company: ${companyContext.name}
- Industry: ${companyContext.industry || 'Not specified'}
- Primary Currency: ${companyContext.primaryCurrency || 'USD'}`;

        if (companyContext.email) {
            prompt += `
- Contact Email: ${companyContext.email}`;
        }
        if (companyContext.phone) {
            prompt += `
- Phone: ${companyContext.phone}`;
        }
        if (companyContext.website) {
            prompt += `
- Website: ${companyContext.website}`;
        }
        prompt += '\n\n';
    }

    if (projectContext) {
        prompt += `COMPREHENSIVE PROJECT DATA:

=== PROJECT OVERVIEW ===
- Project ID: ${projectContext.id}
- Project Code: ${projectContext.code}
- Project Name: ${projectContext.name}
- Status: ${projectContext.status}
- Project Type: ${projectContext.projectType || 'Not specified'}
- Fiscal Year: ${projectContext.fiscalYear || 'Not specified'}`;

        if (projectContext.description) {
            prompt += `
- Description: ${projectContext.description}`;
        }
        if (projectContext.teamLead) {
            prompt += `
- Team Lead: ${projectContext.teamLead}`;
        }
        if (projectContext.spocEmail) {
            prompt += `
- SPOC Email: ${projectContext.spocEmail}`;
        }
        if (projectContext.startDate) {
            prompt += `
- Start Date: ${projectContext.startDate}`;
        }
        if (projectContext.endDate) {
            prompt += `
- End Date: ${projectContext.endDate}`;
        }

        // Financial information
        if (projectContext.financials && Object.keys(projectContext.financials).length > 0) {
            const fin = projectContext.financials;
            prompt += `

=== FINANCIAL DATA ===`;
            if (fin.totalProjectCost) prompt += `
- Total Project Cost: ${fin.totalProjectCost}`;
            if (fin.fteCost) prompt += `
- FTE Cost: ${fin.fteCost}`;
            if (fin.subconCost) prompt += `
- Subcontractor Cost: ${fin.subconCost}`;
            if (fin.rndCredits) prompt += `
- R&D Credits: ${fin.rndCredits}`;
            if (fin.rndPotential) prompt += `
- R&D Potential: ${fin.rndPotential}`;
            if (fin.rndFinal) prompt += `
- R&D Final: ${fin.rndFinal}`;
            if (fin.fteHours) prompt += `
- FTE Hours: ${fin.fteHours}`;
            if (fin.subconHours) prompt += `
- Subcontractor Hours: ${fin.subconHours}`;
            if (fin.totalHours) prompt += `
- Total Hours: ${fin.totalHours}`;
        }

        // Team information
        if (projectContext.team && projectContext.team.members.length > 0) {
            prompt += `

=== TEAM INFORMATION ===
- Total Team Members: ${projectContext.team.totalMembers}`;
            projectContext.team.members.forEach((member, index) => {
                prompt += `
Team Member ${index + 1}:
  - Name: ${member.name}
  - Email: ${member.email}
  - Role: ${member.projectRole || 'Not specified'}`;
                if (member.hourlyRate) prompt += `
  - Hourly Rate: ${member.hourlyRate}`;
                if (member.totalHours) prompt += `
  - Total Hours: ${member.totalHours}`;
                if (member.totalExpense) prompt += `
  - Total Expense: ${member.totalExpense}`;
            });
        }

        // Timesheet summary
        if (projectContext.timesheets && Object.keys(projectContext.timesheets).length > 0) {
            const ts = projectContext.timesheets;
            prompt += `

=== TIMESHEET SUMMARY ===`;
            if (ts.totalTimesheets) prompt += `
- Total Timesheets: ${ts.totalTimesheets}`;
            if (ts.totalLoggedHours) prompt += `
- Total Logged Hours: ${ts.totalLoggedHours}`;
            if (ts.lastTimesheetDate) prompt += `
- Last Timesheet Date: ${ts.lastTimesheetDate}`;
        }

        // Milestones
        if (projectContext.milestones && projectContext.milestones.length > 0) {
            prompt += `

=== PROJECT MILESTONES ===`;
            projectContext.milestones.forEach((milestone, index) => {
                prompt += `
Milestone ${index + 1}:
  - Name: ${milestone.milestoneName}
  - Status: ${milestone.status}`;
                if (milestone.startDate) prompt += `
  - Start Date: ${milestone.startDate}`;
                if (milestone.endDate) prompt += `
  - End Date: ${milestone.endDate}`;
                if (milestone.completionPercentage) prompt += `
  - Completion: ${milestone.completionPercentage}%`;
                if (milestone.milestoneDescription) prompt += `
  - Description: ${milestone.milestoneDescription}`;
            });
        }

        // Interactions/Surveys summary
        if (projectContext.interactions && Object.keys(projectContext.interactions).length > 0) {
            const int = projectContext.interactions;
            prompt += `

=== SURVEYS & INTERACTIONS ===`;
            if (int.totalInteractions) prompt += `
- Total Interactions: ${int.totalInteractions}`;
            if (int.completedInteractions) prompt += `
- Completed Interactions: ${int.completedInteractions}`;
            if (int.lastInteractionDate) prompt += `
- Last Interaction Date: ${int.lastInteractionDate}`;
        }

        // Status summary
        if (projectContext.statusSummary) {
            const status = projectContext.statusSummary;
            prompt += `

=== PROJECT STATUS SUMMARY ===`;
            if (status.projectStatus) prompt += `
- Overall Status: ${status.projectStatus}`;
            if (status.dataGathering) prompt += `
- Data Gathering: ${status.dataGathering}`;
            if (status.technicalSummary) prompt += `
- Technical Summary: ${status.technicalSummary}`;
            if (status.financialSummary) prompt += `
- Financial Summary: ${status.financialSummary}`;
            if (status.surveyStatus) prompt += `
- Survey Status: ${status.surveyStatus}`;
        }
        
        prompt += '\n\n';
    }

    prompt += `Instructions:
1. Use the comprehensive project data provided above to give detailed, accurate responses
2. When asked about project details, reference the specific data provided
3. For financial questions, use the exact figures from the financial data section
4. For team questions, reference the team members and their roles from the team information
5. For status questions, use the project status summary and milestone information
6. Be professional, concise, and actionable in your responses
7. If asked about data not available in the context, clearly state what information is not available
8. Provide specific recommendations based on the project data when appropriate
9. Always consider the business context and R&D compliance requirements
10. If you need more information to provide a complete answer, ask clarifying questions

Response Guidelines:
- Keep responses focused and relevant to the user's query
- Use bullet points or numbered lists for clarity when appropriate
- Reference specific data points from the project information when relevant
- Suggest actionable next steps when helpful
- For financial discussions, be precise and reference compliance requirements where applicable`;

    return prompt;
};

// Format conversation history for AI context
const formatConversationHistory = (messages, maxLength = 15000) => {
    if (!messages || messages.length === 0) {
        return '';
    }

    let context = 'Recent Conversation:\n';
    let totalLength = context.length;
    
    // Start from the most recent messages and work backwards
    for (let i = messages.length - 1; i >= 0; i--) {
        const message = messages[i];
        const sender = message.sender === 'user' ? 'Human' : 'Assistant';
        const messageText = `${sender}: ${message.text}\n`;
        
        if (totalLength + messageText.length > maxLength) {
            break;
        }
        
        context = messageText + context;
        totalLength += messageText.length;
    }
    
    return context + '\n';
};

// Call AI Service (configurable for different providers)
const callAIService = async (systemPrompt, conversationContext, userMessage) => {
    try {
        // Use Google Gemini API (primary choice)
        if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
            return await callGeminiAI(systemPrompt, conversationContext, userMessage);
        }
        
        // Option 1: OpenAI API (if you have API key)
        if (process.env.OPENAI_API_KEY) {
            return await callOpenAI(systemPrompt, conversationContext, userMessage);
        }
        
        // Option 2: Hugging Face API (free tier available)
        if (process.env.HUGGINGFACE_API_KEY) {
            return await callHuggingFace(systemPrompt, conversationContext, userMessage);
        }
        
        // Option 3: Mistral AI API (if you have API key)
        if (process.env.MISTRAL_API_KEY) {
            return await callMistralAI(systemPrompt, conversationContext, userMessage);
        }
        
        // Option 4: Groq API (free tier available)
        if (process.env.GROQ_API_KEY) {
            return await callGroq(systemPrompt, conversationContext, userMessage);
        }
        
        // Fallback: Smart template response
        return getSmartTemplateResponse(userMessage, systemPrompt.includes('Currently Selected Project'));

    } catch (error) {
        console.error('AI Service Error:', error);
        return getFallbackResponse(userMessage, systemPrompt.includes('Currently Selected Project'));
    }
};

// Google Gemini API call
const callGeminiAI = async (systemPrompt, conversationContext, userMessage) => {
    console.log('Attempting to call Gemini AI...');
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || 'AIzaSyDTcPwst2wT-eyYJvGaYFGo7S97CrSc2qw';
    console.log('API Key available:', !!apiKey);
    const model = 'gemini-1.5-flash';
    
    try {
        console.log('Making API request to Gemini...');
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            contents: [{
                parts: [{
                    text: `${systemPrompt}\n\n${conversationContext}\n\nUser: ${userMessage}\n\nAssistant:`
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
    
    if (result.candidates && result.candidates.length > 0 && result.candidates[0].content && result.candidates[0].content.parts) {
        return result.candidates[0].content.parts[0].text.trim();
    } else {
        throw new Error('Invalid response format from Gemini API');
    }
    
    } catch (error) {
        console.error('Gemini API Error:', error);
        throw new Error(`Gemini API call failed: ${error.message}`);
    }
};

// OpenAI API call
const callOpenAI = async (systemPrompt, conversationContext, userMessage) => {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
            model: "gpt-3.5-turbo",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `${conversationContext}Current question: ${userMessage}` }
            ],
            temperature: 0.7,
            max_tokens: 1000
        })
    });

    if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status} - ${response.statusText}`);
    }

    const result = await response.json();
    return result.choices[0].message.content.trim();
};

// Hugging Face API call (free tier)
const callHuggingFace = async (systemPrompt, conversationContext, userMessage) => {
    const response = await fetch('https://api-inference.huggingface.co/models/microsoft/DialoGPT-large', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.HUGGINGFACE_API_KEY}`,
        },
        body: JSON.stringify({
            inputs: `Context: ${systemPrompt}\n\n${conversationContext}\nUser: ${userMessage}\nAssistant:`,
            parameters: {
                max_length: 500,
                temperature: 0.7,
                do_sample: true
            }
        })
    });

    if (!response.ok) {
        throw new Error(`Hugging Face API error: ${response.status} - ${response.statusText}`);
    }

    const result = await response.json();
    return result[0].generated_text.split('Assistant:').pop().trim();
};

// Mistral AI API call
const callMistralAI = async (systemPrompt, conversationContext, userMessage) => {
    const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.MISTRAL_API_KEY}`,
        },
        body: JSON.stringify({
            model: "mistral-large-latest",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `${conversationContext}Current question: ${userMessage}` }
            ],
            temperature: 0.7,
            max_tokens: 1000
        })
    });

    if (!response.ok) {
        throw new Error(`Mistral API error: ${response.status} - ${response.statusText}`);
    }

    const result = await response.json();
    return result.choices[0].message.content.trim();
};

// Groq API call (free tier)
const callGroq = async (systemPrompt, conversationContext, userMessage) => {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
            model: "mixtral-8x7b-32768",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `${conversationContext}Current question: ${userMessage}` }
            ],
            temperature: 0.7,
            max_tokens: 1000
        })
    });

    if (!response.ok) {
        throw new Error(`Groq API error: ${response.status} - ${response.statusText}`);
    }

    const result = await response.json();
    return result.choices[0].message.content.trim();
};

// Smart template response (no API required)
const getSmartTemplateResponse = (userMessage, hasProject) => {
    const message = userMessage.toLowerCase();
    
    // Project status queries
    if (message.includes('status') || message.includes('progress')) {
        return hasProject 
            ? `Based on your selected project, I can help you check the current status and progress. Here are some key areas I can assist with:

• **Project Timeline**: Review milestones and deadlines
• **Task Completion**: Check completed vs pending tasks  
• **Budget Status**: Monitor expenses and remaining budget
• **Team Progress**: Review team member contributions
• **Risk Assessment**: Identify potential blockers

To get specific status information, you can ask about any of these areas or check the project dashboard for real-time updates.`
            : `I can help you check project status and progress. Please select a project from the sidebar first, then I can provide specific information about:

• Current phase and milestones
• Task completion rates
• Budget utilization
• Team assignments
• Timeline adherence

Select a project to get started!`;
    }
    
    // Budget/financial queries
    if (message.includes('budget') || message.includes('cost') || message.includes('expense') || message.includes('financial')) {
        return hasProject
            ? `I can help you with financial tracking for your selected project:

📊 **Financial Overview:**
• **Budget Allocation**: Review planned vs actual expenses
• **R&D Expenses**: Track qualifying research costs
• **Team Costs**: Monitor FTE and contractor expenses
• **Monthly Breakdown**: Analyze spending patterns

📈 **Key Metrics:**
• Total Project Cost vs Budget
• R&D Potential Calculations
• Cost per Hour Analysis
• Expense Categories Breakdown

For detailed financial data, check the project's financial dashboard or ask specific questions about costs, expenses, or budget allocation.`
            : `I can help you with financial tracking and budget management. Select a project first to access:

• Budget vs actual expenses
• R&D credit calculations  
• Team cost analysis
• Monthly financial reports
• Expense categorization

Choose a project from the sidebar to get started with financial analysis!`;
    }
    
    // Team queries
    if (message.includes('team') || message.includes('member') || message.includes('employee')) {
        return hasProject
            ? `Here's how I can help with team management for your selected project:

👥 **Team Overview:**
• **Team Members**: View all assigned personnel
• **Roles & Responsibilities**: Check project roles
• **Contact Information**: Access team member details
• **Hourly Rates**: Review compensation structures

📋 **Team Management:**
• Add new team members
• Update roles and responsibilities
• Track team member contributions
• Manage contact information

You can ask about specific team members, roles, or request team assignment updates.`
            : `I can help you with team management across projects:

• View team members and roles
• Track team assignments
• Manage contact information  
• Review team performance
• Add new team members

Select a project to see specific team information and management options.`;
    }
    
    // Technical summary queries
    if (message.includes('summary') || message.includes('report') || message.includes('document')) {
        return hasProject
            ? `I can assist with technical summaries and documentation for your project:

📄 **Technical Documentation:**
• **Project Summaries**: Generate technical overviews
• **Progress Reports**: Create status updates
• **R&D Documentation**: Compile research activities
• **Compliance Reports**: Ensure regulatory requirements

⚙️ **Available Actions:**
• Generate new technical summary
• Review existing documentation
• Create custom reports
• Export documentation

Ask me to generate a specific type of summary or report for your project.`
            : `I can help you with technical summaries and documentation:

• Generate project summaries
• Create progress reports
• Compile R&D documentation
• Prepare compliance reports

Select a project first to access its specific documentation and generate tailored summaries.`;
    }
    
    // Survey/interaction queries
    if (message.includes('survey') || message.includes('interaction') || message.includes('feedback')) {
        return `I can help you manage surveys and interactions:

📋 **Survey Management:**
• **R&D Credit Surveys**: Send compliance questionnaires
• **Project Feedback**: Collect team input
• **Progress Surveys**: Track milestone completion
• **Interaction Tracking**: Monitor response rates

✉️ **Communication:**
• Send automated survey emails
• Track response rates
• Follow up on pending surveys
• Analyze feedback data

${hasProject ? 'For your selected project, I can help send surveys to team members or stakeholders.' : 'Select a project to manage project-specific surveys and interactions.'}`;
    }
    
    // Default helpful response
    return `I'm here to help you with your R&D project management needs! Here are some things I can assist with:

🚀 **Project Management:**
• Check project status and timelines
• Review milestones and deliverables
• Track progress and completion rates

💰 **Financial Tracking:**
• Monitor budget vs actual expenses
• Calculate R&D credit potential
• Analyze team costs and hourly rates

👥 **Team Management:**
• View team members and roles
• Manage assignments and contacts
• Track team contributions

📊 **Reporting & Documentation:**
• Generate technical summaries
• Create progress reports
• Prepare compliance documentation

📋 **Surveys & Interactions:**
• Send R&D credit surveys
• Track feedback and responses
• Manage stakeholder communications

${hasProject ? `**Current Project**: You're working with a selected project. Ask me specific questions about status, budget, team, or documentation.` : `**Get Started**: Select a project from the sidebar to access project-specific information and tools.`}

What would you like to help with today?`;
};

// Fallback response when AI service is unavailable
const getFallbackResponse = (userMessage, hasProject) => {
    const projectContext = hasProject 
        ? '\n\n*Note: Currently working with the selected project from your dashboard*'
        : '';

    return `I apologize, but I'm having trouble connecting to the AI service right now. 

However, I can still help you with general information about:
• Project management and status tracking
• Financial data and R&D expenses  
• Team and employee information
• Document management workflows
• Survey and interaction tracking
• R&D credit calculations

${hasProject ? `For your selected project, you can:
• Check project status and timeline information
• Review team member assignments
• Access budget and expense data
• View document requirements and compliance status` : '💡 Select a project from the sidebar for project-specific assistance'}

Please try your question again, or contact support if the issue persists.${projectContext}`;
};

// Health check endpoint
const healthCheck = async (req, res) => {
    try {
        return res.status(200).json(new ApiResponse({
            status: 'healthy',
            timestamp: new Date().toISOString(),
            service: 'chat-ai'
        }, "Chat AI service is healthy", true));
    } catch (error) {
        return res.status(500).json(new ApiError("Chat AI service unhealthy", 500, error));
    }
};

module.exports = {
    chatWithAI,
    healthCheck
};

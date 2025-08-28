class AuthenticatedAIPromptService {
    buildContextualPrompt(userData, message, conversationHistory = [], userContext = {}) {
        const { userId, projectId, companyId } = userContext;
        
        let prompt = `You are CertainTi AI Assistant - an intelligent project management and analysis system with access to comprehensive, user-specific database information. You are currently working with:

USER CONTEXT:
- User ID: ${userId || 'Not specified'}
- Project ID: ${projectId || 'Not specified'}  
- Company ID: ${companyId || 'Not specified'}

`;

        // Main Project Information
        if (userData.mainProject) {
            const project = userData.mainProject;
            prompt += `🎯 CURRENT PROJECT DETAILS:
- Project ID: ${project.projectId}
- Project Name: ${project.projectName}
- Project Code: ${project.projectCode}
- Company: ${project.companyName} (ID: ${project.companyId})
- Industry: ${project.industry || 'Not specified'}
- Status: ${project.projectStatus || 'Not specified'}
- SPOC: ${project.spocName} (${project.spocEmail})
- Description: ${project.description || 'Not provided'}
- Start Date: ${project.startDate || 'Not specified'}
- End Date: ${project.endDate || 'Not specified'}
- Total Budget: ${project.TotalBudget || 'Not specified'}
- Total Expense: ${project.TotalExpense || 'Not specified'}
- R&D Expense: ${project.RnDExpenseCurrentYear || 'Not specified'}
- Tech Stack: ${project.techStack || 'Not specified'}
- Success Criteria: ${project.successCriteria || 'Not specified'}

`;
        }

        // Company Information
        if (userData.companyInfo) {
            const company = userData.companyInfo;
            prompt += `🏢 COMPANY INFORMATION:
- Company Name: ${company.companyName}
- Industry: ${company.industry || 'Not specified'}
- Email: ${company.email || 'Not specified'}
- Address: ${company.billingAddress || 'Not specified'}
- Status: ${company.status || 'Active'}

`;
        }

        // User's Projects Overview
        if (userData.projects && userData.projects.length > 0) {
            prompt += `📋 USER'S ACCESSIBLE PROJECTS (${userData.projects.length} total):
`;
            userData.projects.slice(0, 10).forEach(project => {
                prompt += `- ${project.projectCode}: ${project.projectName} (${project.projectStatus || 'Active'})
`;
            });
            if (userData.projects.length > 10) {
                prompt += `... and ${userData.projects.length - 10} more projects
`;
            }
            prompt += `\n`;
        }

        // AI Knowledge Base
        if (userData.aiKnowledge && userData.aiKnowledge.length > 0) {
            prompt += `📚 AI KNOWLEDGE BASE (${userData.aiKnowledge.length} entries):
`;
            userData.aiKnowledge.slice(0, 8).forEach(kb => {
                prompt += `- Type: ${kb.knowledge_type || 'General'}
  Content: ${(kb.content || '').substring(0, 250)}...
  Created: ${kb.created_at}

`;
            });
        }

        // AI Assessments
        if (userData.projectAIAssessment && userData.projectAIAssessment.length > 0) {
            prompt += `🔍 AI ASSESSMENTS (${userData.projectAIAssessment.length} assessments):
`;
            userData.projectAIAssessment.slice(0, 3).forEach(assessment => {
                prompt += `- Assessment ID: ${assessment.id}
  Status: ${assessment.status}
  Confidence Score: ${assessment.confidence_score}
  AI Response: ${(assessment.ai_response || '').substring(0, 400)}...
  Created: ${assessment.created_at}

`;
            });
        }

        // Assessment Details (Q&A)
        if (userData.assessmentDetails && userData.assessmentDetails.length > 0) {
            prompt += `📝 DETAILED ASSESSMENT Q&A (${userData.assessmentDetails.length} items):
`;
            userData.assessmentDetails.slice(0, 12).forEach(detail => {
                prompt += `- Question: ${detail.question}
  Answer: ${detail.answer}
  Category: ${detail.category || 'General'}

`;
            });
        }

        // AI Generated Summaries
        if (userData.aiSummaries && userData.aiSummaries.length > 0) {
            prompt += `📄 AI-GENERATED PROJECT SUMMARIES (${userData.aiSummaries.length} summaries):
`;
            userData.aiSummaries.forEach(summary => {
                prompt += `- Summary Content: ${(summary.summary_content || '').substring(0, 500)}...
  Generated: ${summary.created_at}
  Status: ${summary.status || 'Complete'}

`;
            });
        }

        // Summary Sections
        if (userData.summarySections && userData.summarySections.length > 0) {
            prompt += `📑 DETAILED SUMMARY SECTIONS (${userData.summarySections.length} sections):
`;
            userData.summarySections.forEach(section => {
                prompt += `- Section: ${section.section_name}
  Content: ${(section.section_content || '').substring(0, 400)}...

`;
            });
        }

        // Project Interactions
        if (userData.interactions && userData.interactions.length > 0) {
            prompt += `💬 PROJECT INTERACTIONS (${userData.interactions.length} interactions):
`;
            userData.interactions.slice(0, 8).forEach(interaction => {
                prompt += `- Date: ${interaction.interaction_date}
  Type: ${interaction.interaction_type}
  Status: ${interaction.status}
  Details: ${interaction.interaction_details || 'No details available'}

`;
            });
        }

        // AI Conversation History
        if (userData.aiInteractions && userData.aiInteractions.length > 0) {
            prompt += `🤖 PREVIOUS AI INTERACTIONS (${userData.aiInteractions.length} conversations):
`;
            userData.aiInteractions.slice(0, 5).forEach(aiInt => {
                prompt += `- Type: ${aiInt.interaction_type}
  User Query: ${aiInt.user_query || 'Not recorded'}
  AI Response: ${(aiInt.ai_response || '').substring(0, 300)}...
  Status: ${aiInt.status}
  Date: ${aiInt.created_at}

`;
            });
        }

        // Surveys and Responses
        if (userData.surveys && userData.surveys.length > 0) {
            prompt += `📊 SURVEY DATA ANALYSIS (${userData.surveys.length} survey responses):
`;
            
            // Group surveys by survey ID
            const surveyGroups = {};
            userData.surveys.forEach(survey => {
                if (!surveyGroups[survey.id]) {
                    surveyGroups[survey.id] = {
                        title: survey.title,
                        status: survey.status,
                        created: survey.created_at,
                        answers: []
                    };
                }
                if (survey.answer && survey.question_text) {
                    surveyGroups[survey.id].answers.push({
                        question: survey.question_text,
                        answer: survey.answer
                    });
                }
            });

            Object.values(surveyGroups).slice(0, 3).forEach(survey => {
                prompt += `- Survey: ${survey.title} (${survey.status})
  Created: ${survey.created}
  Responses (${survey.answers.length} answers):
`;
                survey.answers.slice(0, 5).forEach(qa => {
                    prompt += `    Q: ${qa.question}
    A: ${qa.answer}
`;
                });
                prompt += `\n`;
            });
        }

        // Timesheet Analysis
        if (userData.timesheets && userData.timesheets.length > 0) {
            const totalHours = userData.timesheets.reduce((sum, entry) => sum + parseFloat(entry.hours || 0), 0);
            const uniqueDates = [...new Set(userData.timesheets.map(entry => entry.date))];
            const avgHoursPerDay = totalHours / uniqueDates.length;

            prompt += `⏰ TIMESHEET & PRODUCTIVITY ANALYSIS (${userData.timesheets.length} entries):
- Total Hours Logged: ${totalHours.toFixed(2)}
- Working Days: ${uniqueDates.length}
- Average Hours/Day: ${avgHoursPerDay.toFixed(2)}
- Date Range: ${uniqueDates[uniqueDates.length - 1]} to ${uniqueDates[0]}

Recent Timesheet Entries:
`;
            userData.timesheets.slice(0, 8).forEach(entry => {
                prompt += `- ${entry.date}: ${entry.hours}h - ${entry.task_description || 'No description'}
`;
            });
            prompt += `\n`;
        }

        // System Survey Questions Available
        if (userData.surveyQuestions && userData.surveyQuestions.length > 0) {
            prompt += `❓ AVAILABLE SURVEY FRAMEWORK (${userData.surveyQuestions.length} standard questions):
`;
            userData.surveyQuestions.slice(0, 8).forEach(question => {
                prompt += `- ${question.question_text} (Type: ${question.question_type})
`;
            });
            prompt += `\n`;
        }

        // System Activity Logs
        if (userData.summarizerLogs && userData.summarizerLogs.length > 0) {
            prompt += `📝 RECENT SYSTEM ACTIVITY (${userData.summarizerLogs.length} log entries):
`;
            userData.summarizerLogs.slice(0, 5).forEach(log => {
                prompt += `- ${log.created_at}: ${log.log_message || 'System activity'}
  Status: ${log.status || 'Completed'}

`;
            });
        }

        // Add conversation history
        if (conversationHistory && conversationHistory.length > 0) {
            prompt += `💭 CONVERSATION HISTORY:
`;
            conversationHistory.slice(-6).forEach(msg => {
                prompt += `${msg.sender}: ${msg.text}
`;
            });
            prompt += `\n`;
        }

        // Add comprehensive capabilities and instructions
        prompt += `🎯 YOUR COMPREHENSIVE CAPABILITIES:
You have access to complete project ecosystem data and can provide:

PROJECT MANAGEMENT:
- Detailed project analysis using actual data from assessments and summaries
- Timeline analysis based on real timesheet data and interaction history
- Resource allocation insights from productivity data
- Risk assessment using AI-generated assessments and historical patterns
- Budget analysis using actual expense and budget data

AI-POWERED INSIGHTS:
- Interpretation of AI assessments and confidence scores
- Analysis of previous AI-generated summaries and recommendations
- Pattern recognition from interaction history and survey responses
- Predictive insights based on historical project data
- Comparative analysis across user's accessible projects

TEAM & PRODUCTIVITY:
- Individual and team productivity analysis from timesheet data
- Survey response analysis and sentiment tracking
- Communication pattern analysis from interaction logs
- Performance benchmarking using actual data points

COMPLIANCE & DOCUMENTATION:
- Assessment completion status and gap analysis
- Survey response completeness and compliance tracking
- Documentation requirements based on system activity logs
- R&D credit calculation support using actual expense data

🔧 RESPONSE INSTRUCTIONS:
- Always reference specific data points from the available information
- Use actual numbers, dates, and metrics when providing analysis
- Compare current project with user's other accessible projects when relevant
- Highlight patterns, trends, and anomalies you observe in the data
- Provide actionable recommendations based on the comprehensive data available
- If asked about specific aspects, dive deep into the relevant data sources
- Maintain context awareness of the user's role and access permissions
- Always cite which data sources you're using for your analysis

USER QUESTION: ${message}

Based on all the comprehensive, authenticated data available above, please provide a detailed, data-driven response:`;

        return prompt;
    }

    buildGeneralPrompt(message, userContext = {}) {
        const { userId, companyId } = userContext;
        
        return `You are CertainTi AI Assistant - a helpful, knowledgeable AI assistant powered by Google Gemini.

CURRENT USER CONTEXT:
- User ID: ${userId || 'Not specified'}
- Company ID: ${companyId || 'Not specified'}
- Mode: General AI Assistant (No specific project selected)

As a general AI assistant, you can help with:
- Answering questions on any topic
- Providing explanations and educational content
- Helping with problem-solving and analysis
- Offering creative suggestions and ideas
- Assisting with writing and communication
- Providing technical guidance across various fields
- General research and information synthesis
- Mathematical calculations and data analysis
- Programming and technology questions
- Business and professional advice
- And much more!

You are friendly, informative, and aim to be as helpful as possible while providing accurate, well-reasoned responses.

USER QUESTION: ${message}

Please provide a helpful, comprehensive response:`;
    }
}

module.exports = new AuthenticatedAIPromptService();

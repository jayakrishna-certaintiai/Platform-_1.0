class ComprehensiveAIPromptService {
    buildCompleteProjectPrompt(completeData, message, conversationHistory = [], userContext = {}) {
        const { userId, projectId, companyId } = userContext;
        
        let prompt = `You are CertainTi AI Assistant - an advanced project intelligence system with access to COMPLETE project data including SQL database records AND ChromaDB vector embeddings. You have comprehensive knowledge about this specific project from multiple data sources.

🎯 CURRENT SESSION CONTEXT:
- User ID: ${userId || 'Not authenticated'}
- Project ID: ${projectId}
- Company ID: ${companyId || 'Not specified'}
- Analysis Mode: COMPLETE PROJECT DATA ANALYSIS

`;

        // Project Basic Information
        if (completeData.projectInfo) {
            const project = completeData.projectInfo;
            prompt += `📋 PROJECT OVERVIEW:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Project ID: ${project.projectId}
• Project Name: ${project.projectName}
• Project Code: ${project.projectCode}
• Company: ${project.companyName} (Industry: ${project.industry || 'Not specified'})
• Status: ${project.projectStatus || 'Active'}
• SPOC: ${project.spocName} (${project.spocEmail || 'No email'})
• Description: ${project.description || 'No description provided'}

📊 PROJECT FINANCIALS:
• Total Budget: ${project.TotalBudget || 'Not specified'}
• Total Expense: ${project.TotalExpense || 'Not specified'}
• R&D Expense (Current Year): ${project.RnDExpenseCurrentYear || 'Not specified'}
• R&D Expense (Cumulative): ${project.RnDExpenseCumulative || 'Not specified'}
• R&D Hours (Current Year): ${project.RnDHoursCurrentYear || 'Not specified'}
• R&D Hours (Cumulative): ${project.RnDHoursCumulative || 'Not specified'}

📅 PROJECT TIMELINE:
• Start Date: ${project.startDate || 'Not specified'}
• End Date: ${project.endDate || 'Not specified'}
• Actual Start: ${project.actualStartDate || 'Not specified'}
• Actual End: ${project.actualEndDate || 'Not specified'}

🔧 PROJECT TECHNICAL DETAILS:
• Tech Stack: ${project.techStack || 'Not specified'}
• Success Criteria: ${project.successCriteria || 'Not specified'}
• Project Type: ${project.projectType || 'Not specified'}
• Nature of Project: ${project.natureofProject || 'Not specified'}

`;
        }

        // ChromaDB Knowledge Base (Vector Embeddings & Documents)
        if (completeData.knowledgeBase && completeData.knowledgeBase.length > 0) {
            prompt += `📚 COMPLETE KNOWLEDGE BASE (${completeData.knowledgeBase.length} entries):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
This includes ALL documents, embeddings, and ChromaDB vector data:

`;
            completeData.knowledgeBase.forEach((kb, index) => {
                prompt += `${index + 1}. Knowledge Entry:
   • Type: ${kb.knowledge_type || 'General'}
   • Content: ${(kb.content || '').substring(0, 500)}${kb.content && kb.content.length > 500 ? '...' : ''}
   • ChromaDB Collection: ${kb.chroma_collection_name || 'Not in ChromaDB'}
   • Vector Path: ${kb.vector_embedding_path || 'No vector path'}
   • Document ID: ${kb.chroma_document_id || 'No document ID'}
   • Metadata: ${kb.metadata || 'No metadata'}
   • Created: ${kb.created_at}

`;
            });
        }

        // AI Assessments
        if (completeData.aiAssessments && completeData.aiAssessments.length > 0) {
            prompt += `🔍 COMPLETE AI ASSESSMENTS (${completeData.aiAssessments.length} assessments):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.aiAssessments.forEach((assessment, index) => {
                prompt += `${index + 1}. Assessment:
   • ID: ${assessment.id}
   • Status: ${assessment.status}
   • Confidence Score: ${assessment.confidence_score}
   • AI Response: ${(assessment.ai_response || '').substring(0, 600)}${assessment.ai_response && assessment.ai_response.length > 600 ? '...' : ''}
   • Created: ${assessment.created_at}

`;
            });
        }

        // Detailed Assessment Q&A
        if (completeData.assessmentDetails && completeData.assessmentDetails.length > 0) {
            prompt += `📝 DETAILED ASSESSMENT Q&A (${completeData.assessmentDetails.length} Q&As):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.assessmentDetails.forEach((detail, index) => {
                prompt += `${index + 1}. Q: ${detail.question}
   A: ${detail.answer}
   Category: ${detail.category || 'General'}

`;
            });
        }

        // AI-Generated Summaries
        if (completeData.aiSummaries && completeData.aiSummaries.length > 0) {
            prompt += `📄 AI-GENERATED PROJECT SUMMARIES (${completeData.aiSummaries.length} summaries):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.aiSummaries.forEach((summary, index) => {
                prompt += `${index + 1}. Summary:
   Content: ${(summary.summary_content || '').substring(0, 800)}${summary.summary_content && summary.summary_content.length > 800 ? '...' : ''}
   Status: ${summary.status || 'Complete'}
   Generated: ${summary.created_at}

`;
            });
        }

        // Summary Sections
        if (completeData.summarySections && completeData.summarySections.length > 0) {
            prompt += `📑 DETAILED SUMMARY SECTIONS (${completeData.summarySections.length} sections):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.summarySections.forEach((section, index) => {
                prompt += `${index + 1}. Section: ${section.section_name}
   Content: ${(section.section_content || '').substring(0, 600)}${section.section_content && section.section_content.length > 600 ? '...' : ''}

`;
            });
        }

        // Project Interactions
        if (completeData.interactions && completeData.interactions.length > 0) {
            prompt += `💬 ALL PROJECT INTERACTIONS (${completeData.interactions.length} interactions):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.interactions.slice(0, 20).forEach((interaction, index) => {
                prompt += `${index + 1}. ${interaction.interaction_date}: ${interaction.interaction_type}
   Status: ${interaction.status}
   Details: ${interaction.interaction_details || 'No details'}

`;
            });
            if (completeData.interactions.length > 20) {
                prompt += `... and ${completeData.interactions.length - 20} more interactions\n\n`;
            }
        }

        // AI Conversation History
        if (completeData.aiInteractions && completeData.aiInteractions.length > 0) {
            prompt += `🤖 PREVIOUS AI CONVERSATIONS (${completeData.aiInteractions.length} AI interactions):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.aiInteractions.slice(0, 10).forEach((aiInt, index) => {
                prompt += `${index + 1}. AI Interaction:
   Type: ${aiInt.interaction_type}
   User Query: ${aiInt.user_query || 'Not recorded'}
   AI Response: ${(aiInt.ai_response || '').substring(0, 400)}${aiInt.ai_response && aiInt.ai_response.length > 400 ? '...' : ''}
   Status: ${aiInt.status}
   Date: ${aiInt.created_at}

`;
            });
        }

        // Complete Survey Analysis
        if (completeData.surveys && completeData.surveys.length > 0) {
            prompt += `📊 COMPLETE SURVEY ANALYSIS (${completeData.surveys.length} survey entries):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            
            // Group surveys
            const surveyGroups = {};
            completeData.surveys.forEach(survey => {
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

            Object.values(surveyGroups).forEach((survey, index) => {
                prompt += `${index + 1}. Survey: ${survey.title} (${survey.status})
   Created: ${survey.created}
   Total Responses: ${survey.answers.length}
   
   Q&A Details:
`;
                survey.answers.forEach(qa => {
                    prompt += `   • Q: ${qa.question}
     A: ${qa.answer}
`;
                });
                prompt += `\n`;
            });
        }

        // Complete Timesheet Analysis
        if (completeData.timesheets && completeData.timesheets.length > 0) {
            const totalHours = completeData.timesheets.reduce((sum, entry) => sum + parseFloat(entry.hours || 0), 0);
            const uniqueDates = [...new Set(completeData.timesheets.map(entry => entry.date))];
            const avgHoursPerDay = totalHours / uniqueDates.length;
            
            prompt += `⏰ COMPLETE TIMESHEET ANALYSIS (${completeData.timesheets.length} entries):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📊 SUMMARY STATISTICS:
• Total Hours Logged: ${totalHours.toFixed(2)} hours
• Total Working Days: ${uniqueDates.length} days
• Average Hours/Day: ${avgHoursPerDay.toFixed(2)} hours
• Date Range: ${uniqueDates[uniqueDates.length - 1]} to ${uniqueDates[0]}

📅 DETAILED ENTRIES:
`;
            completeData.timesheets.slice(0, 30).forEach((entry, index) => {
                prompt += `${index + 1}. ${entry.date}: ${entry.hours}h - ${entry.task_description || 'No description'}
`;
            });
            if (completeData.timesheets.length > 30) {
                prompt += `... and ${completeData.timesheets.length - 30} more timesheet entries\n`;
            }
            prompt += `\n`;
        }

        // System Activity Logs
        if (completeData.summarizerLogs && completeData.summarizerLogs.length > 0) {
            prompt += `📝 SYSTEM ACTIVITY LOGS (${completeData.summarizerLogs.length} log entries):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.summarizerLogs.slice(0, 15).forEach((log, index) => {
                prompt += `${index + 1}. ${log.created_at}: ${log.log_message || 'System activity'}
   Status: ${log.status || 'Completed'}

`;
            });
        }

        // Survey Framework
        if (completeData.surveyQuestions && completeData.surveyQuestions.length > 0) {
            prompt += `❓ AVAILABLE SURVEY FRAMEWORK (${completeData.surveyQuestions.length} standard questions):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            completeData.surveyQuestions.slice(0, 10).forEach((question, index) => {
                prompt += `${index + 1}. ${question.question_text} (Type: ${question.question_type})
`;
            });
            prompt += `\n`;
        }

        // Add conversation history
        if (conversationHistory && conversationHistory.length > 0) {
            prompt += `💭 CONVERSATION HISTORY:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`;
            conversationHistory.slice(-8).forEach(msg => {
                prompt += `${msg.sender}: ${msg.text}
`;
            });
            prompt += `\n`;
        }

        // Comprehensive capabilities
        prompt += `🎯 YOUR COMPREHENSIVE CAPABILITIES WITH COMPLETE PROJECT DATA:
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🔍 DEEP PROJECT ANALYSIS:
• Complete project lifecycle analysis from all available data sources
• Financial performance analysis with actual budget vs. expense data
• Timeline analysis using real dates and milestone information
• Resource utilization analysis from comprehensive timesheet data
• Risk assessment using AI assessments and historical patterns

📚 KNOWLEDGE BASE INTEGRATION:
• Access to ALL documents and embeddings stored in ChromaDB
• Vector-based similarity search across project documentation
• Integration of structured data with unstructured knowledge
• Cross-reference between different data sources and formats

🤖 AI-POWERED INSIGHTS:
• Interpretation of previous AI assessments and confidence scores
• Analysis of AI-generated summaries and recommendations
• Pattern recognition across all interaction types and survey responses
• Predictive insights based on complete historical project data

📊 COMPREHENSIVE REPORTING:
• Multi-dimensional analysis combining SQL data and vector embeddings
• Survey response analysis with full question context
• Team productivity insights from detailed timesheet analysis
• Compliance tracking using assessment details and system logs

🔧 ACTIONABLE RECOMMENDATIONS:
• Data-driven recommendations based on complete project context
• Best practice suggestions using knowledge base insights
• Performance optimization based on comprehensive productivity data
• Risk mitigation strategies from assessment and interaction patterns

INSTRUCTION FOR RESPONSES:
- Always reference specific data points from the comprehensive dataset
- Use actual numbers, dates, and metrics when providing analysis
- Cross-reference between different data sources for deeper insights
- Highlight patterns and correlations you observe across all data types
- Provide actionable recommendations based on the complete project context
- If ChromaDB paths are available, mention the vector knowledge integration
- Always cite which specific data sources support your analysis

USER QUESTION: ${message}

Based on ALL the comprehensive project data above (SQL + ChromaDB + Vector embeddings), please provide a detailed, multi-dimensional analysis:`;

        return prompt;
    }

    buildGeneralPrompt(message, userContext = {}) {
        return `You are CertainTi AI Assistant - an intelligent project management consultant.

I can help with:
- Project planning and execution strategies
- Team management and resource allocation
- Budget analysis and financial planning
- Risk assessment and mitigation
- Timeline management and milestone tracking
- Performance analytics and reporting
- Survey design and analysis
- Documentation and compliance

USER QUESTION: ${message}

Please provide helpful guidance:`;
    }
}

module.exports = new ComprehensiveAIPromptService();

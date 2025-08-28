const sequelize = require('../setups/db/index');

class ComprehensiveProjectDataService {
    constructor() {
        this.sequelize = sequelize;
    }

    // Get ALL project data including ChromaDB vectors for a specific project
    async getCompleteProjectData(projectId, userId = null) {
        try {
            console.log(`🎯 Fetching COMPLETE data for project: ${projectId}`);
            const completeData = {};

            // 1. Get Basic Project Information
            try {
                const [projects] = await this.sequelize.query(`
                    SELECT p.*, c.companyName, c.billingAddress, c.industry, c.email as companyEmail
                    FROM projects p
                    LEFT JOIN company c ON p.companyId = c.companyId
                    WHERE p.projectId = :projectId
                    LIMIT 1
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.projectInfo = projects[0] || null;
                console.log(`📊 Project Info: ${projects.length > 0 ? 'Found' : 'Not Found'}`);
            } catch (error) {
                console.log(`⚠️ projects table: ${error.message}`);
                completeData.projectInfo = null;
            }

            // 2. Get ALL ChromaDB Knowledge Base Data for this project
            try {
                const [knowledgeBase] = await this.sequelize.query(`
                    SELECT * FROM master_ai_knowledge_base 
                    WHERE projectId = :projectId OR projectId IS NULL
                    ORDER BY createdat DESC
                `, { 
                    replacements: { projectId },
                    timeout: 20000
                });
                completeData.knowledgeBase = knowledgeBase;
                console.log(`📚 Knowledge Base: ${knowledgeBase.length} records (including ChromaDB paths)`);
            } catch (error) {
                console.log(`⚠️ master_ai_knowledge_base: ${error.message}`);
                completeData.knowledgeBase = [];
            }

            // 3. Get ALL AI Assessments for this project
            try {
                const [assessments] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_assessment 
                    WHERE projectId = :projectId
                    ORDER BY createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.aiAssessments = assessments;
                console.log(`🔍 AI Assessments: ${assessments.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_assessment: ${error.message}`);
                completeData.aiAssessments = [];
            }

            // 4. Get ALL Assessment Details (Q&A)
            try {
                const [assessmentDetails] = await this.sequelize.query(`
                    SELECT * FROM master_project_assessment_details 
                    WHERE projectId = :projectId
                    ORDER BY createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.assessmentDetails = assessmentDetails;
                console.log(`📝 Assessment Details: ${assessmentDetails.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_assessment_details: ${error.message}`);
                completeData.assessmentDetails = [];
            }

            // 5. Get ALL AI Summaries
            try {
                const [summaries] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_summary 
                    WHERE projectId = :projectId
                    ORDER BY createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.aiSummaries = summaries;
                console.log(`📄 AI Summaries: ${summaries.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_summary: ${error.message}`);
                completeData.aiSummaries = [];
            }

            // 6. Get ALL Summary Sections
            try {
                const [summarySections] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_summary_sections 
                    WHERE projectId = :projectId
                    ORDER BY createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.summarySections = summarySections;
                console.log(`📑 Summary Sections: ${summarySections.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_summary_sections: ${error.message}`);
                completeData.summarySections = [];
            }

            // 7. Get ALL Interactions
            try {
                const [interactions] = await this.sequelize.query(`
                    SELECT * FROM master_interactions 
                    WHERE projectidentifier = :projectId
                    ORDER BY createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.interactions = interactions;
                console.log(`💬 Interactions: ${interactions.length} records`);
            } catch (error) {
                console.log(`⚠️ master_interactions: ${error.message}`);
                completeData.interactions = [];
            }

            // 8. Get ALL AI Interactions
            try {
                const [aiInteractions] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_interaction 
                    WHERE projectId = :projectId
                    ORDER BY createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.aiInteractions = aiInteractions;
                console.log(`🤖 AI Interactions: ${aiInteractions.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_interaction: ${error.message}`);
                completeData.aiInteractions = [];
            }

            // 9. Get ALL Surveys and Answers
            try {
                const [surveys] = await this.sequelize.query(`
                    SELECT s.*, sa.answer, sa.surveyquestionsid, sq.question
                    FROM master_survey s
                    LEFT JOIN master_survey_answer sa ON s.id = sa.surveyid
                    LEFT JOIN system_survey_question sq ON sa.surveyquestionsid = sq.id
                    WHERE s.projectid = :projectId
                    ORDER BY s.createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.surveys = surveys;
                console.log(`📊 Survey Data: ${surveys.length} records`);
            } catch (error) {
                console.log(`⚠️ survey data: ${error.message}`);
                completeData.surveys = [];
            }

            // 10. Get ALL Timesheet Data
            try {
                const [timesheets] = await this.sequelize.query(`
                    SELECT * FROM timesheetdata 
                    WHERE projectId = :projectId
                    ORDER BY task_date DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.timesheets = timesheets;
                console.log(`⏰ Timesheet Data: ${timesheets.length} records`);
            } catch (error) {
                console.log(`⚠️ timesheetdata: ${error.message}`);
                completeData.timesheets = [];
            }

            // 11. Get ALL Summarizer Logs
            try {
                const [logs] = await this.sequelize.query(`
                    SELECT * FROM master_project_summarizer_logs 
                    WHERE projectId = :projectId
                    ORDER BY createdtime DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                completeData.summarizerLogs = logs;
                console.log(`📝 Summarizer Logs: ${logs.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_summarizer_logs: ${error.message}`);
                completeData.summarizerLogs = [];
            }

            // 12. Get System Survey Questions for context
            try {
                const [surveyQuestions] = await this.sequelize.query(`
                    SELECT * FROM system_survey_question 
                    ORDER BY id ASC
                `, { timeout: 10000 });
                completeData.surveyQuestions = surveyQuestions;
                console.log(`❓ Survey Questions: ${surveyQuestions.length} records`);
            } catch (error) {
                console.log(`⚠️ system_survey_question: ${error.message}`);
                completeData.surveyQuestions = [];
            }

            // Calculate total data points
            const totalRecords = Object.values(completeData).reduce((sum, data) => {
                if (Array.isArray(data)) return sum + data.length;
                if (data) return sum + 1;
                return sum;
            }, 0);

            console.log(`✅ COMPLETE project data fetched: ${totalRecords} total records`);
            console.log(`🎯 Project: ${completeData.projectInfo?.projectName || 'Unknown'}`);
            console.log(`📚 ChromaDB entries: ${completeData.knowledgeBase.length}`);
            
            return completeData;

        } catch (error) {
            console.error('❌ Error fetching complete project data:', error);
            throw error;
        }
    }

    // Extract ChromaDB vector data specifically
    async getChromaDBData(projectId) {
        try {
            console.log(`🔍 Extracting ChromaDB data for project: ${projectId}`);
            
            const [chromaData] = await this.sequelize.query(`
                SELECT 
                    id,
                    projectId,
                    knowledge_type,
                    content,
                    metadata,
                    chroma_collection_name,
                    chroma_document_id,
                    vector_embedding_path,
                    similarity_threshold,
                    created_at,
                    updated_at
                FROM master_ai_knowledge_base 
                WHERE projectId = :projectId 
                AND (chroma_collection_name IS NOT NULL OR vector_embedding_path IS NOT NULL)
                ORDER BY created_at DESC
            `, { 
                replacements: { projectId },
                timeout: 15000
            });

            console.log(`📊 ChromaDB specific data: ${chromaData.length} records`);
            return chromaData;

        } catch (error) {
            console.error('❌ Error fetching ChromaDB data:', error);
            return [];
        }
    }

    // Get health status
    async getHealthStatus() {
        try {
            const [result] = await this.sequelize.query('SELECT COUNT(*) as total FROM projects');
            const [knowledgeCount] = await this.sequelize.query('SELECT COUNT(*) as total FROM master_ai_knowledge_base');
            
            return {
                status: 'connected',
                totalProjects: result[0].total,
                totalKnowledgeBase: knowledgeCount[0].total,
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            return {
                status: 'error',
                error: error.message,
                timestamp: new Date().toISOString()
            };
        }
    }

    // Get available projects for user
    async getAvailableProjects(userId = null, limit = 50) {
        try {
            const [projects] = await this.sequelize.query(`
                SELECT 
                    p.projectId, 
                    p.projectName, 
                    p.projectCode, 
                    p.projectStatus,
                    p.spocName,
                    c.companyName,
                    COUNT(kb.id) as knowledgeBaseCount
                FROM projects p
                LEFT JOIN company c ON p.companyId = c.id
                LEFT JOIN master_ai_knowledge_base kb ON p.projectId = kb.projectId
                GROUP BY p.projectId
                ORDER BY p.modifiedTime DESC
                LIMIT ${limit}
            `, { timeout: 15000 });

            return projects;
        } catch (error) {
            console.error('❌ Error fetching available projects:', error);
            return [];
        }
    }
}

module.exports = new ComprehensiveProjectDataService();


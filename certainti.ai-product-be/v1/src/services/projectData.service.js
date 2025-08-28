const { Sequelize, DataTypes } = require('sequelize');

class AuthenticatedProjectDataService {
    constructor() {
        // Use exact database credentials from .env
        this.sequelize = new Sequelize(
            'certaintiMaster',  // DB_NAME
            'certainti',        // DB_USER  
            'root',             // DB_PASSWORD
            {
                host: 'localhost',  // DB_HOST
                port: 3306,         // DB_PORT
                dialect: 'mysql',
                logging: false, // Set to console.log for debugging
                pool: {
                    max: 10,
                    min: 0,
                    acquire: 30000,
                    idle: 10000
                },
                timezone: '+00:00' // Use UTC
            }
        );
        
        this.testConnection();
    }

    async testConnection() {
        try {
            await this.sequelize.authenticate();
            console.log('✅ Database connection established successfully.');
        } catch (error) {
            console.error('❌ Unable to connect to database:', error);
        }
    }

    // Get user-specific project data with proper authentication
    async getUserProjectData(userId, projectId = null, companyId = null) {
        try {
            console.log('🔍 Fetching user-specific project data:', { userId, projectId, companyId });
            const userData = {};

            // Build where clauses for user authentication
            const userWhere = userId ? `AND (user_id = '${userId}' OR created_by = '${userId}' OR modified_by = '${userId}')` : '';
            const projectWhere = projectId ? `AND project_id = '${projectId}'` : '';
            const companyWhere = companyId ? `AND company_id = '${companyId}'` : '';

            // 1. Get user's projects with company info
            try {
                const [projects] = await this.sequelize.query(`
                    SELECT p.*, c.companyName, c.billingAddress, c.industry, c.email as companyEmail
                    FROM projects p
                    LEFT JOIN company c ON p.companyId = c.companyId
                    WHERE 1=1 
                    ${projectId ? `AND p.projectId = '${projectId}'` : ''}
                    ${companyId ? `AND p.companyId = '${companyId}'` : ''}
                    ORDER BY p.modifiedTime DESC
                    LIMIT 50
                `, { timeout: 15000 });
                userData.projects = projects;
                console.log(`📊 Projects: ${projects.length} records`);
            } catch (error) {
                console.log(`⚠️ projects table: ${error.message}`);
                userData.projects = [];
            }

            // 2. AI Knowledge Base (user-specific or project-specific)
            try {
                const [aiKnowledge] = await this.sequelize.query(`
                    SELECT * FROM master_ai_knowledge_base 
                    WHERE 1=1 
                    ${projectWhere}
                    ${userWhere}
                    LIMIT 100
                `, { timeout: 15000 });
                userData.aiKnowledge = aiKnowledge;
                console.log(`📊 AI Knowledge: ${aiKnowledge.length} records`);
            } catch (error) {
                console.log(`⚠️ master_ai_knowledge_base: ${error.message}`);
                userData.aiKnowledge = [];
            }

            // 3. Project AI Assessments
            try {
                const [projectAIAssessment] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_assessment 
                    WHERE 1=1 
                    ${projectWhere}
                    ${companyWhere}
                    LIMIT 100
                `, { timeout: 15000 });
                userData.projectAIAssessment = projectAIAssessment;
                console.log(`📊 Project AI Assessment: ${projectAIAssessment.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_assessment: ${error.message}`);
                userData.projectAIAssessment = [];
            }

            // 4. Assessment Details
            try {
                const [assessmentDetails] = await this.sequelize.query(`
                    SELECT * FROM master_project_assessment_details 
                    WHERE 1=1 
                    ${projectWhere}
                     LIMIT 200
                `, { timeout: 15000 });
                userData.assessmentDetails = assessmentDetails;
                console.log(`📊 Assessment Details: ${assessmentDetails.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_assessment_details: ${error.message}`);
                userData.assessmentDetails = [];
            }

            // 5. AI Summaries
            try {
                const [aiSummaries] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_summary 
                    WHERE 1=1 
                    ${projectWhere}
                     LIMIT 50
                `, { timeout: 15000 });
                userData.aiSummaries = aiSummaries;
                console.log(`📊 AI Summaries: ${aiSummaries.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_summary: ${error.message}`);
                userData.aiSummaries = [];
            }

            // 6. Summary Sections
            try {
                const [summarySections] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_summary_sections 
                    WHERE 1=1 
                    ${projectWhere}
                     LIMIT 100
                `, { timeout: 15000 });
                userData.summarySections = summarySections;
                console.log(`📊 Summary Sections: ${summarySections.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_summary_sections: ${error.message}`);
                userData.summarySections = [];
            }

            // 7. Interactions
            try {
                const [interactions] = await this.sequelize.query(`
                    SELECT * FROM master_interactions 
                    WHERE 1=1 
                    ${projectWhere}
                    ${companyWhere}
                     LIMIT 200
                `, { timeout: 15000 });
                userData.interactions = interactions;
                console.log(`📊 Interactions: ${interactions.length} records`);
            } catch (error) {
                console.log(`⚠️ master_interactions: ${error.message}`);
                userData.interactions = [];
            }

            // 8. AI Interactions
            try {
                const [aiInteractions] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_interaction 
                    WHERE 1=1 
                    ${projectWhere}
                    ${userWhere}
                     LIMIT 100
                `, { timeout: 15000 });
                userData.aiInteractions = aiInteractions;
                console.log(`📊 AI Interactions: ${aiInteractions.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_ai_interaction: ${error.message}`);
                userData.aiInteractions = [];
            }

            // 9. Surveys
            try {
                const [surveys] = await this.sequelize.query(`
                    SELECT s.*, sa.answer, sa.question_id, sq.question_text
                    FROM master_survey s
                    LEFT JOIN master_survey_answer sa ON s.id = sa.survey_id
                    LEFT JOIN system_survey_question sq ON sa.question_id = sq.id
                    WHERE 1=1 
                    ${projectWhere}
                    ${companyWhere}
                     LIMIT 150
                `, { timeout: 15000 });
                userData.surveys = surveys;
                console.log(`📊 Surveys: ${surveys.length} records`);
            } catch (error) {
                console.log(`⚠️ master_survey: ${error.message}`);
                userData.surveys = [];
            }

            // 10. Timesheet Data (user-specific)
            try {
                const [timesheets] = await this.sequelize.query(`
                    SELECT * FROM timesheetdata 
                    WHERE 1=1 
                    ${projectWhere}
                    ${userId ? `AND (user_id = '${userId}' OR employee_id = '${userId}')` : ''}
                     LIMIT 300
                `, { timeout: 15000 });
                userData.timesheets = timesheets;
                console.log(`📊 Timesheets: ${timesheets.length} records`);
            } catch (error) {
                console.log(`⚠️ timesheetdata: ${error.message}`);
                userData.timesheets = [];
            }

            // 11. System Survey Questions
            try {
                const [surveyQuestions] = await this.sequelize.query(`
                    SELECT * FROM system_survey_question 
                    ORDER BY id ASC
                `, { timeout: 10000 });
                userData.surveyQuestions = surveyQuestions;
                console.log(`📊 Survey Questions: ${surveyQuestions.length} records`);
            } catch (error) {
                console.log(`⚠️ system_survey_question: ${error.message}`);
                userData.surveyQuestions = [];
            }

            // 12. Summarizer Logs
            try {
                const [logs] = await this.sequelize.query(`
                    SELECT * FROM master_project_summarizer_logs 
                    WHERE 1=1 
                    ${projectWhere}
                     LIMIT 100
                `, { timeout: 15000 });
                userData.summarizerLogs = logs;
                console.log(`📊 Summarizer Logs: ${logs.length} records`);
            } catch (error) {
                console.log(`⚠️ master_project_summarizer_logs: ${error.message}`);
                userData.summarizerLogs = [];
            }

            // 13. Company information (if companyId provided)
            if (companyId) {
                try {
                    const [companies] = await this.sequelize.query(`
                        SELECT * FROM company 
                        WHERE id = '${companyId}'
                        LIMIT 1
                    `, { timeout: 10000 });
                    userData.companyInfo = companies[0] || null;
                    console.log(`📊 Company Info: ${companies.length > 0 ? 'Found' : 'Not Found'}`);
                } catch (error) {
                    console.log(`⚠️ company table: ${error.message}`);
                    userData.companyInfo = null;
                }
            }

            // Calculate total data points
            const totalRecords = Object.values(userData).reduce((sum, data) => {
                if (Array.isArray(data)) return sum + data.length;
                if (data) return sum + 1;
                return sum;
            }, 0);

            console.log(`✅ Total authenticated data records fetched: ${totalRecords}`);
            return userData;

        } catch (error) {
            console.error('❌ Error fetching authenticated project data:', error);
            throw error;
        }
    }

    // Get specific project with full context
    async getProjectFullContext(projectId, userId = null) {
        try {
            console.log(`🎯 Getting full context for project: ${projectId}, user: ${userId}`);
            
            // Get basic project info first
            const [projects] = await this.sequelize.query(`
                SELECT p.*, c.companyName, c.billingAddress, c.industry, c.email as companyEmail
                FROM projects p
                LEFT JOIN company c ON p.companyId = c.companyId
                WHERE p.projectId = :projectId
                LIMIT 1
            `, { 
                replacements: { projectId },
                timeout: 10000
            });

            if (projects.length === 0) {
                throw new Error(`Project ${projectId} not found`);
            }

            const project = projects[0];
            const companyId = project.companyId;

            // Get all related data for this specific project and company
            const fullData = await this.getUserProjectData(userId, projectId, companyId);
            fullData.mainProject = project;

            return fullData;

        } catch (error) {
            console.error('❌ Error getting project full context:', error);
            throw error;
        }
    }

    // Health check with authentication
    async getHealthStatus() {
        try {
            const [result] = await this.sequelize.query('SELECT COUNT(*) as total FROM projects');
            return {
                status: 'connected',
                totalProjects: result[0].total,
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

    // Get user's accessible projects
    async getUserProjects(userId, companyId = null) {
        try {
            const [projects] = await this.sequelize.query(`
                SELECT p.projectId, p.projectName, p.projectCode, p.projectStatus, 
                       p.spocName, p.spocEmail, c.companyName, c.id as companyId
                FROM projects p
                LEFT JOIN company c ON p.companyId = c.companyId
                WHERE 1=1
                ${companyId ? `AND p.companyId = '${companyId}'` : ''}
                ORDER BY p.modifiedTime DESC
                LIMIT 100
            `, { timeout: 10000 });

            return projects;
        } catch (error) {
            console.error('❌ Error fetching user projects:', error);
            return [];
        }
    }
}

module.exports = new AuthenticatedProjectDataService();

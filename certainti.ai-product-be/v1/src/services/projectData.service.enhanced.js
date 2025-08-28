const { Sequelize } = require('sequelize');
const fs = require('fs');
const path = require('path');

class EnhancedProjectDataService {
    constructor() {
        // Initialize database connection using your exact credentials
        this.sequelize = new Sequelize(
            process.env.DB_NAME,     // certaintiMaster
            process.env.DB_USER,     // certainti
            process.env.DB_PASSWORD, // root
            {
                host: process.env.DB_HOST,     // localhost
                port: process.env.DB_PORT,     // 3306
                dialect: 'mysql',
                logging: console.log,
                pool: {
                    max: 10,
                    min: 0,
                    acquire: 30000,
                    idle: 10000
                }
            }
        );
        
        this.testConnection();
    }

    async testConnection() {
        try {
            await this.sequelize.authenticate();
            console.log('✅ Enhanced Database connection established successfully.');
        } catch (error) {
            console.error('❌ Database connection failed:', error);
        }
    }

    async getCompleteProjectData(projectId, userId = null, companyId = null) {
        try {
            console.log(`🔍 Fetching COMPLETE project data for Project: ${projectId}, User: ${userId}, Company: ${companyId}`);
            
            const projectData = {
                metadata: {
                    projectId,
                    userId,
                    companyId,
                    fetchTimestamp: new Date().toISOString()
                },
                sqlData: {},
                chromaDbData: {},
                aggregatedData: {}
            };

            // ==================== STEP 1: GET ALL SQL DATA ====================
            
            // 1.1 Basic Project Information
            try {
                const [basicProject] = await this.sequelize.query(`
                    SELECT p.*, c.companyName, c.billingAddress, c.primaryContact
                    FROM projects p
                    LEFT JOIN company c ON p.companyId = c.id
                    WHERE p.projectId = :projectId
                    ${companyId ? 'AND p.companyId = :companyId' : ''}
                `, { 
                    replacements: { projectId, companyId },
                    timeout: 15000
                });
                
                projectData.sqlData.basicProject = basicProject[0] || null;
                console.log(`📊 Basic Project: ${basicProject.length > 0 ? 'Found' : 'Not Found'}`);
            } catch (error) {
                console.log(`⚠️ Basic Project Error: ${error.message}`);
                projectData.sqlData.basicProject = null;
            }

            // 1.2 AI Knowledge Base (This contains ChromaDB references!)
            try {
                const [aiKnowledge] = await this.sequelize.query(`
                    SELECT * FROM master_ai_knowledge_base 
                    WHERE project_id = :projectId OR project_id IS NULL
                    ORDER BY created_at DESC
                `, { 
                    replacements: { projectId },
                    timeout: 15000
                });
                
                projectData.sqlData.aiKnowledge = aiKnowledge;
                console.log(`📊 AI Knowledge Base: ${aiKnowledge.length} records`);
                
                // Extract ChromaDB paths
                projectData.chromaDbData.paths = aiKnowledge
                    .filter(kb => kb.chroma_db_path || kb.vector_store_path || kb.embedding_path)
                    .map(kb => ({
                        id: kb.id,
                        chromaPath: kb.chroma_db_path || kb.vector_store_path || kb.embedding_path,
                        knowledgeType: kb.knowledge_type,
                        content: kb.content,
                        metadata: kb.metadata ? JSON.parse(kb.metadata) : null
                    }));
                
                console.log(`🗂️ ChromaDB Paths Found: ${projectData.chromaDbData.paths.length}`);
                
            } catch (error) {
                console.log(`⚠️ AI Knowledge Base Error: ${error.message}`);
                projectData.sqlData.aiKnowledge = [];
                projectData.chromaDbData.paths = [];
            }

            // 1.3 Project AI Assessments
            try {
                const [assessments] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_assessment 
                    WHERE project_id = :projectId
                    ORDER BY created_at DESC
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.assessments = assessments;
                console.log(`📊 AI Assessments: ${assessments.length} records`);
            } catch (error) {
                console.log(`⚠️ AI Assessments Error: ${error.message}`);
                projectData.sqlData.assessments = [];
            }

            // 1.4 Assessment Details
            try {
                const [assessmentDetails] = await this.sequelize.query(`
                    SELECT * FROM master_project_assessment_details 
                    WHERE project_id = :projectId
                    ORDER BY created_at DESC
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.assessmentDetails = assessmentDetails;
                console.log(`📊 Assessment Details: ${assessmentDetails.length} records`);
            } catch (error) {
                console.log(`⚠️ Assessment Details Error: ${error.message}`);
                projectData.sqlData.assessmentDetails = [];
            }

            // 1.5 AI Summaries
            try {
                const [summaries] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_summary 
                    WHERE project_id = :projectId
                    ORDER BY created_at DESC
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.summaries = summaries;
                console.log(`📊 AI Summaries: ${summaries.length} records`);
            } catch (error) {
                console.log(`⚠️ AI Summaries Error: ${error.message}`);
                projectData.sqlData.summaries = [];
            }

            // 1.6 Summary Sections
            try {
                const [summarySections] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_summary_sections 
                    WHERE project_id = :projectId
                    ORDER BY created_at DESC
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.summarySections = summarySections;
                console.log(`📊 Summary Sections: ${summarySections.length} records`);
            } catch (error) {
                console.log(`⚠️ Summary Sections Error: ${error.message}`);
                projectData.sqlData.summarySections = [];
            }

            // 1.7 Interactions
            try {
                const [interactions] = await this.sequelize.query(`
                    SELECT * FROM master_interactions 
                    WHERE project_id = :projectId
                    ORDER BY interaction_date DESC LIMIT 100
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.interactions = interactions;
                console.log(`📊 Interactions: ${interactions.length} records`);
            } catch (error) {
                console.log(`⚠️ Interactions Error: ${error.message}`);
                projectData.sqlData.interactions = [];
            }

            // 1.8 Project AI Interactions
            try {
                const [aiInteractions] = await this.sequelize.query(`
                    SELECT * FROM master_project_ai_interaction 
                    WHERE project_id = :projectId
                    ORDER BY created_at DESC LIMIT 50
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.aiInteractions = aiInteractions;
                console.log(`📊 AI Interactions: ${aiInteractions.length} records`);
            } catch (error) {
                console.log(`⚠️ AI Interactions Error: ${error.message}`);
                projectData.sqlData.aiInteractions = [];
            }

            // 1.9 Surveys and Answers
            try {
                const [surveys] = await this.sequelize.query(`
                    SELECT s.*, sa.answer, sa.question_id, ssq.question_text
                    FROM master_survey s
                    LEFT JOIN master_survey_answer sa ON s.id = sa.survey_id
                    LEFT JOIN system_survey_question ssq ON sa.question_id = ssq.id
                    WHERE s.project_id = :projectId
                    ORDER BY s.created_at DESC
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.surveys = surveys;
                console.log(`📊 Surveys: ${surveys.length} records`);
            } catch (error) {
                console.log(`⚠️ Surveys Error: ${error.message}`);
                projectData.sqlData.surveys = [];
            }

            // 1.10 Timesheet Data
            try {
                const [timesheets] = await this.sequelize.query(`
                    SELECT * FROM timesheetdata 
                    WHERE project_id = :projectId
                    ORDER BY date DESC LIMIT 200
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.timesheets = timesheets;
                console.log(`📊 Timesheets: ${timesheets.length} records`);
            } catch (error) {
                console.log(`⚠️ Timesheets Error: ${error.message}`);
                projectData.sqlData.timesheets = [];
            }

            // 1.11 Summarizer Logs
            try {
                const [summarizerLogs] = await this.sequelize.query(`
                    SELECT * FROM master_project_summarizer_logs 
                    WHERE project_id = :projectId
                    ORDER BY created_at DESC LIMIT 50
                `, { replacements: { projectId }, timeout: 15000 });
                
                projectData.sqlData.summarizerLogs = summarizerLogs;
                console.log(`📊 Summarizer Logs: ${summarizerLogs.length} records`);
            } catch (error) {
                console.log(`⚠️ Summarizer Logs Error: ${error.message}`);
                projectData.sqlData.summarizerLogs = [];
            }

            // ==================== STEP 2: FETCH CHROMADB DATA ====================
            await this.fetchChromaDbData(projectData);

            // ==================== STEP 3: AGGREGATE ALL DATA ====================
            this.aggregateProjectData(projectData);

            return projectData;

        } catch (error) {
            console.error('❌ Error fetching complete project data:', error);
            throw error;
        }
    }

    async fetchChromaDbData(projectData) {
        console.log('🔍 Fetching ChromaDB data...');
        
        projectData.chromaDbData.collections = [];
        projectData.chromaDbData.documents = [];
        projectData.chromaDbData.embeddings = [];

        for (const pathInfo of projectData.chromaDbData.paths) {
            try {
                console.log(`📂 Processing ChromaDB path: ${pathInfo.chromaPath}`);
                
                // Check if the path exists and is accessible
                if (pathInfo.chromaPath && fs.existsSync(pathInfo.chromaPath)) {
                    // Try to read ChromaDB data based on the path
                    const chromaData = await this.readChromaDbCollection(pathInfo.chromaPath);
                    
                    if (chromaData) {
                        projectData.chromaDbData.collections.push({
                            pathInfo,
                            data: chromaData
                        });
                        console.log(`✅ ChromaDB data loaded from: ${pathInfo.chromaPath}`);
                    }
                } else {
                    console.log(`⚠️ ChromaDB path not accessible: ${pathInfo.chromaPath}`);
                    
                    // If direct path doesn't work, try to extract data from the knowledge base content
                    if (pathInfo.content) {
                        projectData.chromaDbData.documents.push({
                            source: 'knowledge_base',
                            content: pathInfo.content,
                            type: pathInfo.knowledgeType,
                            metadata: pathInfo.metadata
                        });
                    }
                }
            } catch (error) {
                console.log(`⚠️ Error processing ChromaDB path ${pathInfo.chromaPath}: ${error.message}`);
            }
        }

        console.log(`📊 ChromaDB Collections: ${projectData.chromaDbData.collections.length}`);
        console.log(`📊 ChromaDB Documents: ${projectData.chromaDbData.documents.length}`);
    }

    async readChromaDbCollection(chromaPath) {
        try {
            // This is a simplified ChromaDB reader
            // In a real implementation, you'd use the ChromaDB client
            
            // For now, we'll try to read any JSON files in the path
            if (fs.statSync(chromaPath).isDirectory()) {
                const files = fs.readdirSync(chromaPath);
                const jsonFiles = files.filter(file => file.endsWith('.json'));
                
                let collectionData = [];
                for (const file of jsonFiles) {
                    try {
                        const filePath = path.join(chromaPath, file);
                        const content = fs.readFileSync(filePath, 'utf8');
                        const data = JSON.parse(content);
                        collectionData.push({
                            file: file,
                            data: data
                        });
                    } catch (fileError) {
                        console.log(`⚠️ Error reading file ${file}: ${fileError.message}`);
                    }
                }
                
                return collectionData;
            } else if (chromaPath.endsWith('.json')) {
                // Single JSON file
                const content = fs.readFileSync(chromaPath, 'utf8');
                return JSON.parse(content);
            }
            
            return null;
        } catch (error) {
            console.log(`⚠️ Error reading ChromaDB collection: ${error.message}`);
            return null;
        }
    }

    aggregateProjectData(projectData) {
        console.log('🔄 Aggregating project data...');
        
        const aggregated = projectData.aggregatedData;
        
        // Basic project summary
        if (projectData.sqlData.basicProject) {
            aggregated.projectSummary = {
                id: projectData.sqlData.basicProject.projectId,
                name: projectData.sqlData.basicProject.projectName,
                code: projectData.sqlData.basicProject.projectCode,
                description: projectData.sqlData.basicProject.description,
                status: projectData.sqlData.basicProject.projectStatus,
                company: projectData.sqlData.basicProject.companyName,
                spoc: projectData.sqlData.basicProject.spocName,
                startDate: projectData.sqlData.basicProject.startDate,
                endDate: projectData.sqlData.basicProject.endDate
            };
        }

        // Aggregate AI insights
        aggregated.aiInsights = {
            assessmentCount: projectData.sqlData.assessments?.length || 0,
            summaryCount: projectData.sqlData.summaries?.length || 0,
            interactionCount: projectData.sqlData.aiInteractions?.length || 0,
            knowledgeBaseEntries: projectData.sqlData.aiKnowledge?.length || 0,
            chromaDbCollections: projectData.chromaDbData.collections?.length || 0
        };

        // Aggregate timesheet data
        if (projectData.sqlData.timesheets && projectData.sqlData.timesheets.length > 0) {
            const totalHours = projectData.sqlData.timesheets.reduce((sum, entry) => 
                sum + parseFloat(entry.hours || 0), 0
            );
            const uniqueDates = [...new Set(projectData.sqlData.timesheets.map(entry => entry.date))];
            
            aggregated.timesheetSummary = {
                totalEntries: projectData.sqlData.timesheets.length,
                totalHours: totalHours.toFixed(2),
                workingDays: uniqueDates.length,
                averageHoursPerDay: (totalHours / uniqueDates.length).toFixed(2),
                latestEntry: projectData.sqlData.timesheets[0]?.date
            };
        }

        // Aggregate survey data
        if (projectData.sqlData.surveys && projectData.sqlData.surveys.length > 0) {
            const surveyMap = {};
            projectData.sqlData.surveys.forEach(survey => {
                if (!surveyMap[survey.id]) {
                    surveyMap[survey.id] = {
                        title: survey.title,
                        status: survey.status,
                        answers: []
                    };
                }
                if (survey.answer) {
                    surveyMap[survey.id].answers.push({
                        questionId: survey.question_id,
                        question: survey.question_text,
                        answer: survey.answer
                    });
                }
            });
            
            aggregated.surveyData = Object.values(surveyMap);
        }

        console.log('✅ Project data aggregation complete');
    }

    async getHealthStatus() {
        try {
            await this.sequelize.query('SELECT 1 as status');
            return { status: 'connected', timestamp: new Date().toISOString() };
        } catch (error) {
            return { status: 'error', error: error.message, timestamp: new Date().toISOString() };
        }
    }
}

module.exports = new EnhancedProjectDataService();
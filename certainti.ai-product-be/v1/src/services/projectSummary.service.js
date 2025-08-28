const sequelize = require('../setups/db/index');

class ProjectSummaryService {
    constructor() {
        this.sequelize = sequelize;
    }

    // Get the most recent project summary
    async getLatestProjectSummary(projectId) {
        try {
            console.log(`📄 Fetching latest summary for project: ${projectId}`);
            
            const [summaries] = await this.sequelize.query(`
                SELECT 
                    id,
                    intent_framework_id,
                    companyId,
                    projectId,
                    projectCode,
                    summary,
                    summary_identifier,
                    status,
                    createdtime,
                    createdby,
                    modifiedtime,
                    modifiedby
                FROM master_project_ai_summary 
                WHERE projectId = :projectId 
                AND status = 'active'
                ORDER BY modifiedtime DESC, createdtime DESC
                LIMIT 1
            `, { 
                replacements: { projectId },
                timeout: 10000
            });

            if (summaries.length > 0) {
                const summary = summaries[0];
                console.log(`📋 Found latest summary: ID ${summary.id}, Modified: ${summary.modifiedtime}`);
                return {
                    success: true,
                    summary: summary,
                    hasData: true
                };
            } else {
                console.log(`📭 No summaries found for project: ${projectId}`);
                return {
                    success: true,
                    summary: null,
                    hasData: false,
                    message: 'No project summary found for this project.'
                };
            }
            
        } catch (error) {
            console.error(`❌ Error fetching project summary: ${error.message}`);
            return {
                success: false,
                error: error.message,
                hasData: false
            };
        }
    }

    // Get all summaries for a project (for history)
    async getAllProjectSummaries(projectId, limit = 10) {
        try {
            console.log(`📚 Fetching all summaries for project: ${projectId}`);
            
            const [summaries] = await this.sequelize.query(`
                SELECT 
                    id,
                    summary_identifier,
                    summary,
                    status,
                    createdtime,
                    createdby,
                    modifiedtime,
                    modifiedby
                FROM master_project_ai_summary 
                WHERE projectId = :projectId 
                ORDER BY modifiedtime DESC, createdtime DESC
                LIMIT :limit
            `, { 
                replacements: { projectId, limit },
                timeout: 10000
            });

            console.log(`📊 Found ${summaries.length} summaries for project: ${projectId}`);
            
            return {
                success: true,
                summaries: summaries,
                count: summaries.length
            };
            
        } catch (error) {
            console.error(`❌ Error fetching all project summaries: ${error.message}`);
            return {
                success: false,
                error: error.message,
                summaries: []
            };
        }
    }

    // Format summary for display in chat
    formatSummaryForChat(summaryData) {
        if (!summaryData || !summaryData.summary) {
            return null;
        }

        const summary = summaryData.summary;
        const createdDate = new Date(summary.createdtime).toLocaleDateString();
        const modifiedDate = new Date(summary.modifiedtime).toLocaleDateString();
        
        return {
            id: summary.id,
            projectId: summary.projectId,
            projectCode: summary.projectCode,
            content: summary.summary,
            identifier: summary.summary_identifier,
            status: summary.status,
            createdDate: createdDate,
            modifiedDate: modifiedDate,
            createdBy: summary.createdby,
            modifiedBy: summary.modifiedby,
            metadata: {
                isLatest: true,
                wordCount: summary.summary ? summary.summary.split(' ').length : 0,
                charCount: summary.summary ? summary.summary.length : 0
            }
        };
    }

    // Generate downloadable content
    generateDownloadableContent(summaryData, projectInfo = {}) {
        if (!summaryData || !summaryData.summary) {
            return null;
        }

        const summary = summaryData.summary;
        const createdDate = new Date(summary.createdtime).toLocaleString();
        const modifiedDate = new Date(summary.modifiedtime).toLocaleString();
        
        const downloadContent = `
PROJECT SUMMARY REPORT
========================

Project Information:
- Project ID: ${summary.projectId}
- Project Code: ${summary.projectCode || 'N/A'}
- Project Name: ${projectInfo.projectName || 'N/A'}
- Company: ${projectInfo.companyName || 'N/A'}

Summary Details:
- Summary ID: ${summary.id}
- Identifier: ${summary.summary_identifier || 'N/A'}
- Status: ${summary.status}

Timeline:
- Created: ${createdDate}
- Created By: ${summary.createdby || 'N/A'}
- Last Modified: ${modifiedDate}
- Modified By: ${summary.modifiedby || 'N/A'}

========================
PROJECT SUMMARY
========================

${summary.summary}

========================
Report Generated: ${new Date().toLocaleString()}
Generated by: CertainTi AI System
========================
        `.trim();

        return {
            content: downloadContent,
            filename: `Project_Summary_${summary.projectId}_${new Date().toISOString().split('T')[0]}.txt`,
            mimeType: 'text/plain'
        };
    }
}

module.exports = new ProjectSummaryService();

const { GoogleGenerativeAI } = require('@google/generative-ai');

class SQLToTextService {
    constructor() {
        this.genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        this.model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
        
        // Complete Database schema for natural language to SQL conversion
        this.databaseSchema = `
        DATABASE SCHEMA:
        
        You are an intelligent SQL Assistant. Your job is to translate natural language questions into valid SQL queries based on the database schema provided.
        
        RULES:
        - Always output SQL in <sql> </sql> tags
        - Never invent data outside the schema
        - Use only the tables and columns provided below
        - Always give a human-friendly explanation after SQL execution results are provided
        - If the question cannot be answered with the schema, respond: "Not available in database schema"
        
        TABLES AND COLUMNS:
        
        1. master_ai_knowledge_base (AI Knowledge Base)
           - id (VARCHAR(128)) - Primary key
           - projectId (VARCHAR(128)) - Project identifier
           - companyId (VARCHAR(128)) - Company identifier
           - projectCode (VARCHAR(128)) - Project code
           - document (TEXT) - Document content
           - document_id (TEXT) - Document identifier
           - data (TEXT) - Stored data
           - createdat (TIMESTAMP) - Creation date
           - updatedat (TIMESTAMP) - Update date
           - summary_tags (TEXT) - Summary tags
           - assessment_tags (TEXT) - Assessment tags
           - used_flag (TINYINT(1)) - Usage flag
           - summarized_flag (TINYINT(1)) - Summarization flag
           - relevant_flag (TINYINT(1)) - Relevance flag
           - document_uploaded_date (TIMESTAMP) - Upload date
           - document_type (TEXT) - Document type
           - character_length (INT) - Character count
           - status (VARCHAR) - Record status
        
        2. master_interactions (Interactions)
           - id (VARCHAR(36)) - Primary key
           - interactionsid (INT) - Auto-increment ID
           - spocname (VARCHAR(128)) - SPOC name
           - spocemail (VARCHAR(128)) - SPOC email
           - projectidentifier (VARCHAR(45)) - Project identifier
           - companyid (VARCHAR(36)) - Company ID
           - assessmentid (VARCHAR(36)) - Assessment ID
           - statusid (VARCHAR(36)) - Status ID
           - createdtime (TIMESTAMP) - Creation time
           - modifiedtime (TIMESTAMP) - Modification time
        
        3. master_interactions_qa (Interaction Q&A)
           - id (VARCHAR(36)) - Primary key
           - aistatus (VARCHAR(16)) - AI status
           - question (TEXT) - Question text
           - answer (TEXT) - Answer text
           - aiinteractionid (VARCHAR(36)) - AI interaction ID
           - projectidentifier (VARCHAR(45)) - Project identifier
           - companyid (VARCHAR(36)) - Company ID
           - interactionsid (VARCHAR(36)) - Interaction ID
           - createdtime (TIMESTAMP) - Creation time
        
        4. master_project_ai_assessment (Project AI Assessment)
           - id (VARCHAR(128)) - Primary key
           - companyId (VARCHAR(128)) - Company ID
           - projectId (VARCHAR(128)) - Project ID
           - projectCode (VARCHAR(128)) - Project code
           - assessment_date (TIMESTAMP) - Assessment date
           - rd_score (DECIMAL(18,2)) - R&D score
           - rd_potential (VARCHAR(16)) - R&D potential
           - status (VARCHAR(16)) - Assessment status
           - createdtime (TIMESTAMP) - Creation time
        
        5. master_project_ai_interaction (Project AI Interaction)
           - id (VARCHAR(128)) - Primary key
           - companyId (VARCHAR(128)) - Company ID
           - projectId (VARCHAR(128)) - Project ID
           - projectCode (VARCHAR(128)) - Project code
           - interaction (TEXT) - Interaction content
           - status (VARCHAR(16)) - Status
           - createdtime (TIMESTAMP) - Creation time
        
        6. master_project_ai_summary (Project AI Summary)
           - id (VARCHAR(128)) - Primary key
           - companyId (VARCHAR(128)) - Company ID
           - projectId (VARCHAR(128)) - Project ID
           - projectCode (VARCHAR(128)) - Project code
           - summary (TEXT) - Summary content
           - status (VARCHAR(16)) - Summary status
           - createdtime (TIMESTAMP) - Creation time
           - summary_identifier (INT) - Auto-increment identifier
        
        7. master_project_ai_summary_sections (Project Summary Sections)
           - id (VARCHAR(128)) - Primary key
           - project_ai_summary_id (VARCHAR(128)) - Foreign key to summary
           - companyId (VARCHAR(128)) - Company ID
           - projectId (VARCHAR(128)) - Project ID
           - projectCode (VARCHAR(128)) - Project code
           - summary (TEXT) - Section summary
           - section (TEXT) - Section content
           - status (VARCHAR(16)) - Section status
           - createdtime (TIMESTAMP) - Creation time
        
        8. master_project_assessment_details (Project Assessment Details)
           - id (VARCHAR(128)) - Primary key
           - companyId (VARCHAR(128)) - Company ID
           - projectId (VARCHAR(128)) - Project ID
           - projectCode (VARCHAR(128)) - Project code
           - project_ai_assessment_id (VARCHAR(128)) - Assessment ID
           - intent (TEXT) - Intent text
           - intent_response (TEXT) - Intent response
           - score (FLOAT) - Assessment score
           - missing_info (TINYINT(1)) - Missing information flag
           - status (VARCHAR(16)) - Detail status
           - createdtime (TIMESTAMP) - Creation time
           - reference (JSON) - Reference data
           - reason (TEXT) - Assessment reason
        
        9. master_project_summarizer_logs (Project Summarizer Logs)
           - id (VARCHAR(128)) - Primary key
           - projectId (VARCHAR(128)) - Project ID
           - companyId (VARCHAR(128)) - Company ID
           - documentid (TEXT) - Document ID
           - document (TEXT) - Document content
           - llm_model (TEXT) - LLM model used
           - summary (TEXT) - Generated summary
           - timetaken (FLOAT) - Processing time
           - character_count (FLOAT) - Character count
           - status (VARCHAR(36)) - Processing status
           - createdtime (TIMESTAMP) - Creation time
        
        10. master_survey (Surveys)
            - id (VARCHAR(36)) - Primary key
            - surveyid (INT) - Auto-increment survey ID
            - surveyname (VARCHAR(255)) - Survey name
            - description (TEXT) - Survey description
            - sentdate (TIMESTAMP) - Survey sent date
            - closedate (TIMESTAMP) - Survey close date
            - companyid (VARCHAR(36)) - Company ID
            - projectid (VARCHAR(45)) - Project ID
            - spocname (VARCHAR(128)) - SPOC name
            - spocemail (VARCHAR(128)) - SPOC email
            - aistatus (VARCHAR(16)) - AI processing status
            - createdtime (DATETIME) - Creation time
        
        11. master_survey_answer (Survey Answers)
            - id (VARCHAR(36)) - Primary key
            - answer (TEXT) - Answer content
            - surveyassignmentid (VARCHAR(36)) - Survey assignment ID
            - surveyquestionsid (VARCHAR(36)) - Survey question ID
            - surveyid (VARCHAR(36)) - Survey ID
            - companyid (VARCHAR(36)) - Company ID
            - createdtime (DATETIME) - Creation time
            - saveddate (TIMESTAMP) - Save date
        
        12. timesheetdata (Timesheet Data)
            - employeeid (VARCHAR(36)) - Employee ID
            - company_name (VARCHAR(128)) - Company name
            - employee_name (VARCHAR(128)) - Employee name
            - grade (VARCHAR(16)) - Employee grade
            - department_type (VARCHAR(16)) - Department type
            - designation (VARCHAR(64)) - Employee designation
            - task_date (DATE) - Task date
            - leave_applied (VARCHAR(8)) - Leave applied
            - status (VARCHAR(16)) - Timesheet status
            - timesheet_efforts (DECIMAL(18,2)) - Hours worked
            - timesheet_approval_status (VARCHAR(16)) - Approval status
            - category (VARCHAR(16)) - Task category
            - projectId (VARCHAR(36)) - Project ID
            - project_name (VARCHAR(255)) - Project name
            - project_task_description (TEXT) - Task description
            - location (VARCHAR(36)) - Work location
            - city (VARCHAR(64)) - City
            - country (VARCHAR(64)) - Country
            - project_manager_name (VARCHAR(128)) - Project manager
            - project_manager_email (VARCHAR(128)) - PM email
            - companyid (VARCHAR(36)) - Company ID
            - timesheetid (VARCHAR(64)) - Timesheet ID
        
        RELATIONSHIPS:
        - master_ai_knowledge_base.projectId → timesheetdata.projectId
        - master_ai_knowledge_base.companyId → timesheetdata.companyid
        - master_interactions.companyid → timesheetdata.companyid
        - master_project_ai_assessment.projectId → timesheetdata.projectId
        - master_project_ai_summary.projectId → timesheetdata.projectId
        - master_survey.projectid → timesheetdata.projectId
        - master_survey.companyid → timesheetdata.companyid
        `;
        
        this.exampleQueries = `
        EXAMPLE QUERIES:
        
        Q: "What projects have the highest R&D scores?"
        SQL: <sql>SELECT projectCode, rd_score, rd_potential FROM master_project_ai_assessment ORDER BY rd_score DESC LIMIT 10;</sql>
        
        Q: "Show me all surveys for company ABC"
        SQL: <sql>SELECT s.surveyname, s.description, s.sentdate, s.closedate FROM master_survey s WHERE s.companyid = 'ABC';</sql>
        
        Q: "What are the total timesheet efforts by project?"
        SQL: <sql>SELECT project_name, SUM(timesheet_efforts) as total_hours FROM timesheetdata GROUP BY projectId, project_name ORDER BY total_hours DESC;</sql>
        
        Q: "Which employees worked on project XYZ?"
        SQL: <sql>SELECT DISTINCT employee_name, designation, department_type FROM timesheetdata WHERE projectId = 'XYZ';</sql>
        
        Q: "Show me project summaries for active projects"
        SQL: <sql>SELECT ps.projectCode, ps.summary, ps.createdtime FROM master_project_ai_summary ps WHERE ps.status = 'active' ORDER BY ps.createdtime DESC;</sql>
        
        Q: "What is the average timesheet effort per day?"
        SQL: <sql>SELECT task_date, AVG(timesheet_efforts) as avg_hours FROM timesheetdata GROUP BY task_date ORDER BY task_date DESC;</sql>
        
        Q: "How many documents are uploaded per project?"
        SQL: <sql>SELECT projectCode, COUNT(*) as document_count FROM master_ai_knowledge_base GROUP BY projectId, projectCode ORDER BY document_count DESC;</sql>
        
        Q: "Show me survey completion rates by project"
        SQL: <sql>SELECT s.projectid, COUNT(sa.id) as responses, s.surveyname FROM master_survey s LEFT JOIN master_survey_answer sa ON s.id = sa.surveyid GROUP BY s.projectid, s.surveyname;</sql>
        
        Q: "Which projects have missing assessment information?"
        SQL: <sql>SELECT projectCode, COUNT(*) as missing_count FROM master_project_assessment_details WHERE missing_info = 1 GROUP BY projectId, projectCode;</sql>
        
        Q: "Show timesheet efforts by location and project"
        SQL: <sql>SELECT location, project_name, SUM(timesheet_efforts) as total_hours FROM timesheetdata GROUP BY location, projectId, project_name ORDER BY total_hours DESC;</sql>
        `;
    }

    async convertToSQL(naturalLanguageQuery, companyId = null, projectId = null) {
        try {
            console.log(`🔍 Converting to SQL: "${naturalLanguageQuery}"`);
            
            let contextFilter = '';
            if (companyId) {
                contextFilter = `\nCONTEXT: User is viewing data for companyId = ${companyId}`;
            }
            if (projectId) {
                contextFilter += `\nCONTEXT: User is viewing data for projectId = '${projectId}'`;
            }

            const prompt = `
You are an intelligent SQL Assistant. Your job is to translate natural language questions into valid SQL queries based on the database schema provided.

CRITICAL RULES:
1. Understand the QUESTION from the user
2. Map the QUESTION to the database schema (tables, columns, and relations)
3. Generate the correct SQL QUERY
4. Return the SQL QUERY separately inside <sql> </sql> tags
5. Do not hallucinate tables or columns. Use only the schema provided
6. If the question cannot be answered with the schema, respond: "Not available in database schema"

${this.databaseSchema}

${this.exampleQueries}

${contextFilter}

ADDITIONAL RULES:
- Always use proper table joins when referencing multiple tables
- Use LIKE '%text%' for partial string matches
- For date queries, use appropriate MySQL date functions
- Always include proper WHERE clauses for filtering
- Use appropriate aggregation functions (SUM, COUNT, AVG) when needed
- Use single quotes for string values
- Format output as: <sql>YOUR_SQL_QUERY</sql>

QUESTION: "${naturalLanguageQuery}"

Please provide the SQL query in <sql> </sql> tags:`;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            let responseText = response.text().trim();
            
            // Extract SQL from <sql> tags
            const sqlMatch = responseText.match(/<sql>(.*?)<\/sql>/s);
            let sqlQuery = '';
            
            if (sqlMatch) {
                sqlQuery = sqlMatch[1].trim();
            } else {
                // Fallback: try to extract SQL without tags
                sqlQuery = responseText.replace(/```sql\n?/g, '').replace(/```\n?/g, '').trim();
            }
            
            // Clean up the SQL query
            if (sqlQuery.endsWith(';')) {
                sqlQuery = sqlQuery.slice(0, -1);
            }
            
            console.log(`✅ Generated SQL: ${sqlQuery}`);
            
            return {
                success: true,
                sqlQuery: sqlQuery,
                originalQuery: naturalLanguageQuery
            };
            
        } catch (error) {
            console.error(`❌ Error converting to SQL: ${error.message}`);
            return {
                success: false,
                error: error.message,
                sqlQuery: null,
                originalQuery: naturalLanguageQuery
            };
        }
    }

    async explainSQLResult(sqlQuery, results, originalQuestion) {
        try {
            console.log(`📊 Explaining results for: "${originalQuestion}"`);
            
            const resultsText = JSON.stringify(results, null, 2);
            
            const prompt = `
You are a data analyst explaining SQL query results in natural language.

ORIGINAL QUESTION: "${originalQuestion}"
SQL QUERY EXECUTED: ${sqlQuery}
QUERY RESULTS: ${resultsText}

Please provide a clear, human-readable explanation of the results. Include:
1. A direct answer to the original question
2. Key insights from the data
3. Any notable trends or patterns
4. Format numbers appropriately (currency, percentages, etc.)

If the results are empty, explain that no data was found matching the criteria.
Keep the explanation concise but informative.

EXPLANATION:`;

            const result = await this.model.generateContent(prompt);
            const response = await result.response;
            const explanation = response.text().trim();
            
            console.log(`✅ Generated explanation: ${explanation.substring(0, 100)}...`);
            
            return {
                success: true,
                explanation: explanation,
                rawResults: results
            };
            
        } catch (error) {
            console.error(`❌ Error explaining results: ${error.message}`);
            return {
                success: false,
                error: error.message,
                explanation: `I found ${results?.length || 0} result(s) for your query, but couldn't generate a detailed explanation.`,
                rawResults: results
            };
        }
    }

    formatResultsForDownload(originalQuery, sqlQuery, results, explanation) {
        const timestamp = new Date().toLocaleString();
        const resultCount = Array.isArray(results) ? results.length : 0;
        
        let formattedResults = '';
        if (Array.isArray(results) && results.length > 0) {
            // Format as table
            const headers = Object.keys(results[0]);
            formattedResults = headers.join('\t') + '\n';
            results.forEach(row => {
                formattedResults += headers.map(header => row[header] || '').join('\t') + '\n';
            });
        } else {
            formattedResults = 'No data found matching the criteria.';
        }

        const downloadContent = `
CertainTi AI - Query Report
===========================

Generated: ${timestamp}

Original Question:
${originalQuery}

SQL Query Executed:
${sqlQuery}

Results Found: ${resultCount} record(s)

Explanation:
${explanation}

Raw Data:
${formattedResults}

===========================
Report generated by CertainTi AI System
        `.trim();

        return {
            content: downloadContent,
            filename: `query_report_${Date.now()}.txt`,
            mimeType: 'text/plain'
        };
    }

    // Validate if a question seems to be asking for database information
    isDataQuery(message) {
        const dataKeywords = [
            'budget', 'cost', 'expense', 'spend', 'spent', 'money',
            'project', 'kpi', 'metric', 'performance', 'completion',
            'hours', 'time', 'timesheet', 'worked', 'progress',
            'survey', 'response', 'feedback', 'rating',
            'company', 'account', 'client', 'customer',
            'show me', 'what is', 'how much', 'how many', 'when',
            'list', 'find', 'search', 'get', 'fetch', 'retrieve',
            'total', 'sum', 'count', 'average', 'min', 'max',
            'active', 'completed', 'status', 'year', 'month',
            'compare', 'analysis', 'report', 'dashboard'
        ];
        
        const lowerMessage = message.toLowerCase();
        return dataKeywords.some(keyword => lowerMessage.includes(keyword));
    }
}

module.exports = new SQLToTextService();
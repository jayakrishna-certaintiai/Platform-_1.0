const { ApiError } = require("../utils/ApiError");
const { ApiResponse } = require("../utils/ApiResponse");
const Project = require("../models/project.model");
const Company = require("../models/company.model");
const sequelize = require("../setups/db/index");
const axios = require("axios");

/**
 * Enhanced Smart Chat Controller
 * Automatically detects context from user questions and provides intelligent responses
 * Works without requiring pre-selected projects or companies
 */

const smartChatWithAI = async (req, res) => {
    console.log('=== Smart Chat Controller Started ===');
    console.log('Request body:', req.body);
    
    try {
        const { 
            message, 
            conversationHistory = []
        } = req.body;

        console.log('Processing message:', message);

        // Validate required fields
        if (!message || !message.trim()) {
            console.log('Message validation failed');
            return res.status(400).json(new ApiError("Message is required", 400));
        }

        // Step 1: Analyze the user message to extract context
        const contextAnalysis = await analyzeMessageContext(message);
        console.log('Context analysis:', contextAnalysis);

        // Step 2: Fetch relevant data based on detected context
        const contextData = await fetchContextualData(contextAnalysis);
        console.log('Context data fetched:', !!contextData);

        // Step 3: Build intelligent system prompt with all relevant context
        const systemPrompt = buildIntelligentSystemPrompt(contextData, contextAnalysis);
        const conversationContext = formatConversationHistory(conversationHistory);
        
        console.log('Calling AI service...');
        // Step 4: Call AI service with enhanced context
        const aiResponse = await callAIService(systemPrompt, conversationContext, message);

        console.log('AI response received:', !!aiResponse);

        return res.status(200).json(new ApiResponse({
            response: aiResponse,
            detectedContext: contextAnalysis,
            dataScope: {
                companies: contextData.companies?.length || 0,
                projects: contextData.projects?.length || 0,
                timesheets: contextData.timesheets?.length || 0
            }
        }, "Smart AI response generated successfully", true));

    } catch (error) {
        console.error("=== Smart Chat AI Error ===", error);
        console.error("Error stack:", error.stack);
        return res.status(500).json(new ApiError(error.message || "Internal server error", 500, error));
    }
};

/**
 * Analyze user message to detect context (companies, projects, data types, etc.)
 */
const analyzeMessageContext = async (message) => {
    const analysis = {
        entities: {
            companies: [],
            projects: [],
            employees: [],
            dates: []
        },
        intent: 'general',
        dataTypes: [],
        scope: 'general' // 'specific', 'account-wide', 'general'
    };

    const lowerMessage = message.toLowerCase();

    // Detect intent
    if (lowerMessage.includes('timesheet') || lowerMessage.includes('hours') || lowerMessage.includes('effort')) {
        analysis.intent = 'timesheet_query';
        analysis.dataTypes.push('timesheets');
    }
    if (lowerMessage.includes('budget') || lowerMessage.includes('cost') || lowerMessage.includes('expense') || lowerMessage.includes('financial')) {
        analysis.intent = 'financial_query';
        analysis.dataTypes.push('financials');
    }
    if (lowerMessage.includes('team') || lowerMessage.includes('member') || lowerMessage.includes('employee')) {
        analysis.intent = 'team_query';
        analysis.dataTypes.push('team');
    }
    if (lowerMessage.includes('project') && (lowerMessage.includes('status') || lowerMessage.includes('progress'))) {
        analysis.intent = 'project_status';
        analysis.dataTypes.push('projects');
    }

    // Detect company names from database
    try {
        const companiesQuery = `
            SELECT companyId, companyName, companyIdentifier
            FROM company
            WHERE companyName IS NOT NULL
        `;
        
        const companies = await sequelize.query(companiesQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        for (const company of companies) {
            const companyNameLower = company.companyName.toLowerCase();
            const variations = [
                companyNameLower,
                company.companyIdentifier?.toLowerCase(),
                companyNameLower.replace(/[^a-z0-9]/g, ''), // Remove special chars
                companyNameLower.split(' ')[0] // First word
            ].filter(Boolean);

            for (const variation of variations) {
                if (lowerMessage.includes(variation)) {
                    analysis.entities.companies.push({
                        id: company.companyId,
                        name: company.companyName,
                        matched: variation
                    });
                    analysis.scope = 'account-wide';
                    break;
                }
            }
        }
    } catch (error) {
        console.error('Error detecting companies:', error);
    }

    // Detect project codes/names
    try {
        const projectsQuery = `
            SELECT projectId, projectName, projectCode, companyId
            FROM projects
            WHERE projectName IS NOT NULL OR projectCode IS NOT NULL
        `;
        
        const projects = await sequelize.query(projectsQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        for (const project of projects) {
            const projectCodeLower = project.projectCode?.toLowerCase() || '';
            const projectNameLower = project.projectName?.toLowerCase() || '';
            
            if ((projectCodeLower && lowerMessage.includes(projectCodeLower)) ||
                (projectNameLower && lowerMessage.includes(projectNameLower))) {
                analysis.entities.projects.push({
                    id: project.projectId,
                    name: project.projectName,
                    code: project.projectCode,
                    companyId: project.companyId
                });
                analysis.scope = 'specific';
            }
        }
    } catch (error) {
        console.error('Error detecting projects:', error);
    }

    // Detect specific project IDs (like 3000919)
    const projectIdMatches = message.match(/\b\d{7}\b/g);
    if (projectIdMatches) {
        for (const projectId of projectIdMatches) {
            try {
                const projectQuery = `
                    SELECT projectId, projectName, projectCode, companyId
                    FROM projects
                    WHERE projectId = ?
                `;
                
                const [project] = await sequelize.query(projectQuery, {
                    replacements: [projectId],
                    type: sequelize.QueryTypes.SELECT
                });
                
                if (project) {
                    analysis.entities.projects.push({
                        id: project.projectId,
                        name: project.projectName,
                        code: project.projectCode,
                        companyId: project.companyId
                    });
                    analysis.scope = 'specific';
                }
            } catch (error) {
                console.error('Error finding project by ID:', error);
            }
        }
    }

    // If companies detected but no specific projects, it's account-wide
    if (analysis.entities.companies.length > 0 && analysis.entities.projects.length === 0) {
        analysis.scope = 'account-wide';
    }

    return analysis;
};

/**
 * Fetch contextual data based on analysis
 */
const fetchContextualData = async (analysis) => {
    const contextData = {
        companies: [],
        projects: [],
        timesheets: [],
        financials: [],
        team: []
    };

    console.log('🔍 Fetching contextual data for analysis:', analysis);

    try {
        // If specific projects are mentioned, find their account and get ALL projects from that account
        if (analysis.entities.projects.length > 0) {
            console.log('📋 Processing project entities...');
            
            const projectIds = analysis.entities.projects.map(p => p.id);
            
            // First, get the company IDs for the mentioned projects
            const projectCompanyQuery = `
                SELECT DISTINCT companyId, s_company_name
                FROM projects 
                WHERE projectId IN (${projectIds.map(id => `'${id}'`).join(',')})
            `;
            
            const projectCompanies = await sequelize.query(projectCompanyQuery, {
                type: sequelize.QueryTypes.SELECT
            });
            
            console.log('🏢 Found companies for projects:', projectCompanies);

            if (projectCompanies.length > 0) {
                const companyIds = projectCompanies.map(c => c.companyId);
                
                // Get ALL projects for these companies (account-wide)
                console.log('📊 Fetching ALL projects for account(s)...');
                const allAccountProjectsQuery = `
                    SELECT 
                        projectId,
                        projectIdentifier,
                        projectCode,
                        projectName,
                        companyId,
                        s_company_name,
                        TotalBudget,
                        TotalExpense,
                        projectStatus,
                        RnDExpenseCurrentYear,
                        RnDExpenseCumulative,
                        RnDHoursCumulative,
                        RnDHoursCurrentYear,
                        startDate,
                        endDate,
                        projectType,
                        description
                    FROM projects
                    WHERE companyId IN (${companyIds.map(id => `'${id}'`).join(',')})
                    ORDER BY projectId
                `;
                
                const allProjects = await sequelize.query(allAccountProjectsQuery, {
                    type: sequelize.QueryTypes.SELECT
                });
                
                console.log(`✅ Found ${allProjects.length} projects in account(s)`);
                contextData.projects = allProjects;

                // Set company information
                contextData.companies = projectCompanies.map(pc => ({
                    companyId: pc.companyId,
                    companyName: pc.s_company_name || 'Unknown Company'
                }));

                // Get timesheet data for ALL projects in account if requested
                if (analysis.dataTypes.includes('timesheets')) {
                    console.log('📈 Fetching timesheet data for account...');
                    const accountTimesheetQuery = `
                        SELECT 
                            td.projectId,
                            p.projectCode,
                            p.projectName,
                            COUNT(*) as total_entries,
                            SUM(td.timesheet_efforts) as total_hours,
                            td.company_name,
                            td.companyid
                        FROM timesheetdata td
                        JOIN projects p ON td.projectId = p.projectId
                        WHERE p.companyId IN (${companyIds.map(id => `'${id}'`).join(',')})
                        GROUP BY td.projectId, p.projectCode, p.projectName, td.company_name, td.companyid
                        ORDER BY total_hours DESC
                    `;
                    
                    contextData.timesheets = await sequelize.query(accountTimesheetQuery, {
                        type: sequelize.QueryTypes.SELECT
                    });
                    console.log(`✅ Found timesheet data for ${contextData.timesheets.length} projects`);
                }

                // Get financial data for ALL projects in account if requested
                if (analysis.dataTypes.includes('financials')) {
                    console.log('💰 Fetching financial data for account...');
                    contextData.financials = await getAccountFinancials(companyIds);
                }

                // Get team data for ALL projects in account if requested
                if (analysis.dataTypes.includes('team')) {
                    console.log('👥 Fetching team data for account...');
                    contextData.team = await getAccountTeamData(companyIds);
                }
            }
        }

        // If specific companies are mentioned directly (by name, not through projects)
        else if (analysis.entities.companies.length > 0) {
            console.log('🏢 Processing direct company entities...');
            const companyIds = analysis.entities.companies.map(c => c.id);
            
            // Get ALL projects for these companies
            const projectsQuery = `
                SELECT 
                    projectId,
                    projectIdentifier,
                    projectCode,
                    projectName,
                    companyId,
                    s_company_name,
                    TotalBudget,
                    TotalExpense,
                    projectStatus,
                    RnDExpenseCurrentYear,
                    RnDExpenseCumulative
                FROM projects
                WHERE companyId IN (${companyIds.map(id => `'${id}'`).join(',')})
                ORDER BY projectId
            `;
            
            contextData.projects = await sequelize.query(projectsQuery, {
                type: sequelize.QueryTypes.SELECT
            });

            // Set company information
            contextData.companies = analysis.entities.companies;

            // Get data based on request type
            if (analysis.dataTypes.includes('timesheets')) {
                contextData.timesheets = await getAccountTimesheetData(companyIds);
            }

            if (analysis.dataTypes.includes('financials')) {
                contextData.financials = await getAccountFinancials(companyIds);
            }

            if (analysis.dataTypes.includes('team')) {
                contextData.team = await getAccountTeamData(companyIds);
            }
        }

        // If no specific entities but general query, get summary data
        else if (analysis.scope === 'general') {
            console.log('🌐 Processing general query...');
            contextData.summary = await getGeneralSummaryData();
        }

        console.log('📊 Context data summary:', {
            companies: contextData.companies.length,
            projects: contextData.projects.length,
            timesheets: contextData.timesheets.length,
            financials: contextData.financials.length,
            team: contextData.team.length
        });

    } catch (error) {
        console.error('❌ Error fetching contextual data:', error);
    }

    return contextData;
};

/**
 * Get account financial data (corrected for actual schema)
 */
const getAccountFinancials = async (companyIds) => {
    try {
        console.log('💰 Fetching financial data for companies:', companyIds);
        
        const sqlQuery = `
            SELECT 
                companyId,
                s_company_name as companyName,
                COUNT(projectId) as totalProjects,
                SUM(COALESCE(TotalBudget, 0)) as totalBudget,
                SUM(COALESCE(TotalExpense, 0)) as totalExpense,
                SUM(COALESCE(RnDExpenseCurrentYear, 0)) as totalRnDCurrentYear,
                SUM(COALESCE(RnDExpenseCumulative, 0)) as totalRnDCumulative,
                SUM(COALESCE(RnDHoursCurrentYear, 0)) as totalRnDHoursCurrentYear,
                SUM(COALESCE(RnDHoursCumulative, 0)) as totalRnDHoursCumulative,
                AVG(COALESCE(TotalBudget, 0)) as avgProjectBudget,
                COUNT(CASE WHEN projectStatus = 'Active' THEN 1 END) as activeProjects,
                COUNT(CASE WHEN projectStatus = 'Completed' THEN 1 END) as completedProjects
            FROM projects 
            WHERE companyId IN (${companyIds.map(id => `'${id}'`).join(',')})
            GROUP BY companyId, s_company_name
        `;

        const results = await sequelize.query(sqlQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        console.log('💰 Financial data results:', results);
        return results;
    } catch (error) {
        console.error('❌ Error getting account financials:', error);
        return [];
    }
};

/**
 * Get account team data (corrected for actual schema)
 */
const getAccountTeamData = async (companyIds) => {
    try {
        console.log('👥 Fetching team data for companies:', companyIds);
        
        const sqlQuery = `
            SELECT 
                td.companyid,
                td.company_name,
                COUNT(DISTINCT td.employeeid) as totalEmployees,
                COUNT(DISTINCT td.projectId) as activeProjects,
                COUNT(DISTINCT td.project_manager_id) as totalManagers,
                SUM(td.timesheet_efforts) as totalHours,
                AVG(td.timesheet_efforts) as avgHoursPerEntry
            FROM timesheetdata td
            JOIN projects p ON td.projectId = p.projectId
            WHERE p.companyId IN (${companyIds.map(id => `'${id}'`).join(',')})
            GROUP BY td.companyid, td.company_name
        `;

        const results = await sequelize.query(sqlQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        console.log('👥 Team data results:', results);
        return results;
    } catch (error) {
        console.error('❌ Error getting account team data:', error);
        return [];
    }
};

/**
 * Get account timesheet data (corrected for actual schema) 
 */
const getAccountTimesheetData = async (companyIds) => {
    try {
        console.log('📈 Fetching timesheet data for companies:', companyIds);
        
        const sqlQuery = `
            SELECT 
                td.projectId,
                p.projectCode,
                p.projectName,
                td.company_name,
                COUNT(td.employeeid) as total_entries,
                SUM(td.timesheet_efforts) as total_hours,
                COUNT(DISTINCT td.employeeid) as unique_employees,
                MIN(td.task_date) as earliest_date,
                MAX(td.task_date) as latest_date
            FROM timesheetdata td
            JOIN projects p ON td.projectId = p.projectId
            WHERE p.companyId IN (${companyIds.map(id => `'${id}'`).join(',')})
            GROUP BY td.projectId, p.projectCode, p.projectName, td.company_name
            ORDER BY total_hours DESC
        `;

        const results = await sequelize.query(sqlQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        console.log(`📈 Timesheet data results: ${results.length} projects with timesheet data`);
        return results;
    } catch (error) {
        console.error('❌ Error getting account timesheet data:', error);
        return [];
    }
};

/**
 * Get general summary data for platform-wide queries
 */
const getGeneralSummaryData = async () => {
    try {
        console.log('🌐 Fetching general summary data...');
        
        // Get overall platform statistics
        const summaryQuery = `
            SELECT 
                COUNT(DISTINCT projectId) as totalProjects,
                COUNT(DISTINCT companyId) as totalCompanies,
                SUM(COALESCE(TotalBudget, 0)) as totalBudget,
                SUM(COALESCE(TotalExpense, 0)) as totalExpense,
                SUM(COALESCE(RnDExpenseCurrentYear, 0)) as totalRnDCurrentYear,
                COUNT(CASE WHEN projectStatus = 'Active' THEN 1 END) as activeProjects,
                COUNT(CASE WHEN projectStatus = 'Completed' THEN 1 END) as completedProjects
            FROM projects
        `;

        const [summary] = await sequelize.query(summaryQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        // Get timesheet summary
        const timesheetSummaryQuery = `
            SELECT 
                COUNT(*) as totalTimesheetEntries,
                SUM(timesheet_efforts) as totalHours,
                COUNT(DISTINCT employeeid) as totalEmployees,
                COUNT(DISTINCT projectId) as projectsWithTimesheets
            FROM timesheetdata
        `;

        const [timesheetSummary] = await sequelize.query(timesheetSummaryQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        return {
            projects: summary,
            timesheets: timesheetSummary
        };
    } catch (error) {
        console.error('❌ Error getting general summary:', error);
        return {};
    }
};

/**
 * Get detailed project data
 */
const getDetailedProjectsData = async (projectIds) => {
    try {
        console.log('📋 Fetching detailed project data for:', projectIds);
        
        const sqlQuery = `
            SELECT 
                projectId,
                projectIdentifier,
                projectCode,
                projectName,
                companyId,
                s_company_name,
                TotalBudget,
                TotalExpense,
                projectStatus,
                RnDExpenseCurrentYear,
                RnDExpenseCumulative,
                startDate,
                endDate,
                projectType,
                description,
                projectManager,
                spocName,
                spocEmail
            FROM projects
            WHERE projectId IN (${projectIds.map(id => `'${id}'`).join(',')})
        `;

        const results = await sequelize.query(sqlQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        console.log(`📋 Found ${results.length} detailed project records`);
        return results;
    } catch (error) {
        console.error('❌ Error getting detailed projects:', error);
        return [];
    }
};

/**
 * Get project timesheet data
 */
const getProjectTimesheetData = async (projectIds) => {
    try {
        const sqlQuery = `
            SELECT 
                projects.projectId,
                projects.projectName,
                projects.projectCode,
                COUNT(DISTINCT timesheettasks.timesheetId) as totalTimesheets,
                SUM(timesheettasks.taskEffort) as totalHours,
                SUM(timesheettasks.taskTotalExpense) as totalExpense,
                SUM(timesheettasks.RnDExpense) as totalRndExpense,
                COUNT(DISTINCT timesheettasks.teamMemberId) as activeMembers,
                MIN(timesheettasks.taskDate) as firstTaskDate,
                MAX(timesheettasks.taskDate) as lastTaskDate
            FROM projects
            LEFT JOIN timesheettasks ON projects.projectId = timesheettasks.projectId
            WHERE projects.projectId IN (${projectIds.map(id => `'${id}'`).join(',')})
            GROUP BY projects.projectId
        `;

        const results = await sequelize.query(sqlQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        return results;
    } catch (error) {
        console.error('Error getting project timesheet data:', error);
        return [];
    }
};

/**
 * Get project financial data
 */
const getProjectFinancials = async (projectIds) => {
    try {
        const sqlQuery = `
            SELECT 
                projects.projectId,
                projects.projectName,
                projects.projectCode,
                projects.totalProjectCost,
                projects.totalExpense,
                projects.rndCredits,
                projects.rndPotential,
                projects.s_fte_cost as fteCost,
                projects.s_subcon_cost as subconCost,
                projects.s_total_hours as totalHours,
                company.companyName,
                company.currencySymbol
            FROM projects
            LEFT JOIN company ON projects.companyId = company.companyId
            WHERE projects.projectId IN (${projectIds.map(id => `'${id}'`).join(',')})
        `;

        const results = await sequelize.query(sqlQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        return results;
    } catch (error) {
        console.error('Error getting project financials:', error);
        return [];
    }
};

/**
 * Get project team data
 */
const getProjectTeamData = async (projectIds) => {
    try {
        const sqlQuery = `
            SELECT 
                projects.projectId,
                projects.projectName,
                projects.projectCode,
                contacts.firstName,
                contacts.lastName,
                contacts.email,
                contacts.employeeTitle,
                teammembers.projectRole,
                teammembers.totalHours,
                teammembers.totalCost,
                contactSalary.hourlyRate
            FROM projects
            LEFT JOIN teammembers ON projects.projectId = teammembers.projectId
            LEFT JOIN contacts ON teammembers.contactId = contacts.contactId
            LEFT JOIN contactSalary ON contacts.contactId = contactSalary.contactId
            WHERE projects.projectId IN (${projectIds.map(id => `'${id}'`).join(',')})
            ORDER BY projects.projectId, contacts.firstName
        `;

        const results = await sequelize.query(sqlQuery, {
            type: sequelize.QueryTypes.SELECT
        });

        return results;
    } catch (error) {
        console.error('Error getting project team data:', error);
        return [];
    }
};

/**
 * Build intelligent system prompt with comprehensive context
 */
const buildIntelligentSystemPrompt = (contextData, analysis) => {
    let prompt = `You are an intelligent AI assistant for Certainti.ai, a comprehensive R&D project management platform. You have access to real-time data and can answer questions about any project, company, or employee without requiring pre-selection.

Your capabilities include:
- Analyzing data across multiple companies and projects
- Providing detailed financial and timesheet information
- Team management and employee insights
- R&D credit calculations and compliance
- Project status tracking and reporting
- Cross-project and cross-company analysis

`;

    // Add detected context information
    if (analysis.entities.companies.length > 0) {
        prompt += `DETECTED COMPANIES:\n`;
        analysis.entities.companies.forEach(company => {
            prompt += `- ${company.name} (ID: ${company.id})\n`;
        });
        prompt += '\n';
    }

    if (analysis.entities.projects.length > 0) {
        prompt += `DETECTED PROJECTS:\n`;
        analysis.entities.projects.forEach(project => {
            prompt += `- ${project.name} (${project.code}) - ID: ${project.id}\n`;
        });
        prompt += '\n';
    }

    // Add comprehensive data context
    if (contextData.companies && contextData.companies.length > 0) {
        prompt += `COMPANY DATA:\n`;
        contextData.companies.forEach(company => {
            prompt += `Company: ${company.companyName}\n`;
            prompt += `- Company ID: ${company.companyId}\n`;
            if (company.industry) prompt += `- Industry: ${company.industry}\n`;
            if (company.primaryCurrency) prompt += `- Currency: ${company.primaryCurrency}\n`;
            prompt += '\n';
        });
    }

    if (contextData.projects && contextData.projects.length > 0) {
        prompt += `PROJECT DATA:\n`;
        contextData.projects.forEach(project => {
            prompt += `Project: ${project.projectName} (${project.projectCode})\n`;
            prompt += `- Project ID: ${project.projectId}\n`;
            prompt += `- Company: ${project.companyName || 'N/A'}\n`;
            if (project.description) prompt += `- Description: ${project.description}\n`;
            if (project.s_project_status) prompt += `- Status: ${project.s_project_status}\n`;
            if (project.teamSize) prompt += `- Team Size: ${project.teamSize}\n`;
            if (project.totalWorkedHours) prompt += `- Total Hours: ${project.totalWorkedHours}\n`;
            if (project.timesheetCount) prompt += `- Timesheets: ${project.timesheetCount}\n`;
            prompt += '\n';
        });
    }

    if (contextData.financials && contextData.financials.length > 0) {
        prompt += `FINANCIAL DATA:\n`;
        contextData.financials.forEach(fin => {
            if (fin.companyName) {
                prompt += `Company: ${fin.companyName}\n`;
                if (fin.totalProjects) prompt += `- Total Projects: ${fin.totalProjects}\n`;
                if (fin.totalBudget) prompt += `- Total Budget: ${fin.totalBudget}\n`;
                if (fin.totalExpense) prompt += `- Total Expense: ${fin.totalExpense}\n`;
                if (fin.totalRndCredits) prompt += `- R&D Credits: ${fin.totalRndCredits}\n`;
                if (fin.totalHours) prompt += `- Total Hours: ${fin.totalHours}\n`;
            } else if (fin.projectName) {
                prompt += `Project: ${fin.projectName} (${fin.projectCode})\n`;
                if (fin.totalProjectCost) prompt += `- Project Cost: ${fin.totalProjectCost}\n`;
                if (fin.totalExpense) prompt += `- Total Expense: ${fin.totalExpense}\n`;
                if (fin.rndCredits) prompt += `- R&D Credits: ${fin.rndCredits}\n`;
                if (fin.fteCost) prompt += `- FTE Cost: ${fin.fteCost}\n`;
                if (fin.subconCost) prompt += `- Subcon Cost: ${fin.subconCost}\n`;
            }
            prompt += '\n';
        });
    }

    if (contextData.timesheets && contextData.timesheets.length > 0) {
        prompt += `TIMESHEET DATA:\n`;
        contextData.timesheets.forEach(ts => {
            if (ts.companyName) {
                prompt += `Company: ${ts.companyName}\n`;
                if (ts.totalTimesheets) prompt += `- Total Timesheets: ${ts.totalTimesheets}\n`;
                if (ts.totalHours) prompt += `- Total Hours: ${ts.totalHours}\n`;
                if (ts.projectsWithTimesheets) prompt += `- Projects with Timesheets: ${ts.projectsWithTimesheets}\n`;
            } else if (ts.projectName) {
                prompt += `Project: ${ts.projectName} (${ts.projectCode})\n`;
                if (ts.totalTimesheets) prompt += `- Total Timesheets: ${ts.totalTimesheets}\n`;
                if (ts.totalHours) prompt += `- Total Hours: ${ts.totalHours}\n`;
                if (ts.totalExpense) prompt += `- Total Expense: ${ts.totalExpense}\n`;
                if (ts.totalRndExpense) prompt += `- R&D Expense: ${ts.totalRndExpense}\n`;
                if (ts.activeMembers) prompt += `- Active Members: ${ts.activeMembers}\n`;
            }
            prompt += '\n';
        });
    }

    if (contextData.team && contextData.team.length > 0) {
        prompt += `TEAM DATA:\n`;
        const groupedTeam = {};
        contextData.team.forEach(member => {
            if (member.companyName) {
                if (!groupedTeam[member.companyName]) {
                    groupedTeam[member.companyName] = { company: member, members: [] };
                }
            } else if (member.projectName) {
                const key = `${member.projectName} (${member.projectCode})`;
                if (!groupedTeam[key]) {
                    groupedTeam[key] = { project: member, members: [] };
                }
                if (member.firstName) {
                    groupedTeam[key].members.push(member);
                }
            }
        });

        Object.entries(groupedTeam).forEach(([key, data]) => {
            if (data.company) {
                prompt += `Company: ${key}\n`;
                if (data.company.totalEmployees) prompt += `- Total Employees: ${data.company.totalEmployees}\n`;
                if (data.company.activeProjects) prompt += `- Active Projects: ${data.company.activeProjects}\n`;
                if (data.company.avgHourlyRate) prompt += `- Avg Hourly Rate: ${data.company.avgHourlyRate}\n`;
            } else if (data.project) {
                prompt += `Project: ${key}\n`;
                data.members.forEach(member => {
                    prompt += `  - ${member.firstName} ${member.lastName} (${member.projectRole})\n`;
                });
            }
            prompt += '\n';
        });
    }

    if (contextData.summary) {
        prompt += `PLATFORM SUMMARY:\n`;
        const summary = contextData.summary;
        if (summary.totalCompanies) prompt += `- Total Companies: ${summary.totalCompanies}\n`;
        if (summary.totalProjects) prompt += `- Total Projects: ${summary.totalProjects}\n`;
        if (summary.totalEmployees) prompt += `- Total Employees: ${summary.totalEmployees}\n`;
        if (summary.totalTimesheets) prompt += `- Total Timesheets: ${summary.totalTimesheets}\n`;
        if (summary.totalExpenses) prompt += `- Total Expenses: ${summary.totalExpenses}\n`;
        if (summary.totalRndCredits) prompt += `- Total R&D Credits: ${summary.totalRndCredits}\n`;
        prompt += '\n';
    }

    prompt += `RESPONSE GUIDELINES:
1. Use the specific data provided above to answer questions accurately
2. When asked about a company, provide data for ALL projects under that company
3. For project-specific questions, use the exact project data shown
4. Always reference actual numbers from the data when available
5. If asked about something not in the data, clearly state what information is not available
6. Provide actionable insights and recommendations based on the data
7. For timesheet queries, generate SQL that would work with the database structure
8. Be precise with calculations and always show your work
9. Format responses clearly with bullet points and sections when appropriate
10. Consider R&D compliance and business context in your recommendations

Current user query intent: ${analysis.intent}
Data scope: ${analysis.scope}
Available data types: ${analysis.dataTypes.join(', ')}`;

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

// Call AI Service (same as original but with enhanced prompts)
const callAIService = async (systemPrompt, conversationContext, userMessage) => {
    try {
        // Use Google Gemini API (primary choice)
        if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
            return await callGeminiAI(systemPrompt, conversationContext, userMessage);
        }
        
        // Fallback: Smart template response
        return getSmartTemplateResponse(userMessage, systemPrompt);

    } catch (error) {
        console.error('AI Service Error:', error);
        return getFallbackResponse(userMessage, systemPrompt);
    }
};

// Google Gemini API call (updated to use axios)
const callGeminiAI = async (systemPrompt, conversationContext, userMessage) => {
    console.log('Attempting to call Gemini AI...');
    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || 'AIzaSyDTcPwst2wT-eyYJvGaYFGo7S97CrSc2qw';
    console.log('API Key available:', !!apiKey);
    const model = 'gemini-1.5-flash';
    
    try {
        console.log('Making API request to Gemini...');
        const response = await axios.post(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, {
            contents: [{
                parts: [{
                    text: `${systemPrompt}\n\n${conversationContext}\n\nUser: ${userMessage}\n\nAssistant:`
                }]
            }],
            generationConfig: {
                temperature: 0.7,
                topK: 40,
                topP: 0.95,
                maxOutputTokens: 2048,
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
        }, {
            headers: {
                'Content-Type': 'application/json',
            },
            timeout: 30000
        });

        if (response.data.candidates && response.data.candidates.length > 0 && response.data.candidates[0].content && response.data.candidates[0].content.parts) {
            return response.data.candidates[0].content.parts[0].text.trim();
        } else {
            throw new Error('Invalid response format from Gemini API');
        }
        
    } catch (error) {
        console.error('Gemini API Error:', error);
        throw new Error(`Gemini API call failed: ${error.message}`);
    }
};

// Enhanced smart template response
const getSmartTemplateResponse = (userMessage, systemPrompt) => {
    const hasCompanyData = systemPrompt.includes('COMPANY DATA:');
    const hasProjectData = systemPrompt.includes('PROJECT DATA:');
    const hasFinancialData = systemPrompt.includes('FINANCIAL DATA:');
    
    if (hasCompanyData || hasProjectData) {
        return `Based on your query, I've automatically detected and retrieved relevant data from the database. Here's what I found:

${hasCompanyData ? '✅ **Company Information**: Retrieved account-level data including all projects and financial summaries' : ''}
${hasProjectData ? '✅ **Project Data**: Found specific project information with detailed metrics' : ''}
${hasFinancialData ? '✅ **Financial Analysis**: Compiled budget, expense, and R&D credit data' : ''}

**Smart Context Detection Working:**
- No need to pre-select accounts or projects
- Automatically processes ALL projects when you mention a company
- Intelligent data retrieval based on your question type
- Cross-project and cross-company analysis available

You can now ask specific questions about:
• Financial performance and budget analysis
• Project status and timelines  
• Team assignments and workload
• R&D credit calculations
• Timesheet and expense tracking
• Compliance and reporting needs

The system has full access to your data and can provide detailed insights without requiring manual selection. What specific analysis would you like me to perform?`;
    }

    return `🎯 **Smart Chat Assistant Ready**

I can help you with intelligent queries across your entire Certainti.ai platform:

**💡 No Pre-Selection Needed:**
- Just mention any company name → I'll get ALL their projects
- Ask about any project ID/code → I'll find it automatically
- General questions → I'll provide platform-wide insights

**🔍 Smart Context Detection:**
- Financial questions → Auto-loads budget/expense data
- Team questions → Retrieves employee and assignment info
- Timesheet queries → Gets hours and effort tracking
- Status updates → Pulls project progress data

**🚀 Example Queries:**
- "Show me all projects for [Company Name]"
- "What's the budget status for project 3000919?"
- "How many hours did the team log last month?"
- "Which projects are over budget?"
- "Generate timesheet data for all active projects"

**🎯 Advanced Capabilities:**
- Cross-company analysis
- Multi-project comparisons  
- Real-time data aggregation
- Automatic SQL generation for complex queries
- R&D compliance calculations

Just ask me anything about your projects, companies, or employees - I'll automatically find and analyze the relevant data!`;
};

// Enhanced fallback response
const getFallbackResponse = (userMessage, systemPrompt) => {
    const hasData = systemPrompt.includes('COMPANY DATA:') || systemPrompt.includes('PROJECT DATA:');
    
    return `I apologize, but I'm having trouble connecting to the AI service right now. 

${hasData ? `However, I was able to retrieve your data successfully! The system detected and loaded relevant information based on your query. While I can't provide AI-generated analysis right now, you can:

✅ **View Retrieved Data**: Check the response for the specific data that was automatically loaded
✅ **Manual Analysis**: Use the provided numbers for your calculations  
✅ **Try Again**: The AI service might be available again shortly

**Data Successfully Retrieved:**
${systemPrompt.includes('COMPANY DATA:') ? '• Company and account-level information\n' : ''}${systemPrompt.includes('PROJECT DATA:') ? '• Detailed project metrics and status\n' : ''}${systemPrompt.includes('FINANCIAL DATA:') ? '• Financial summaries and budget data\n' : ''}${systemPrompt.includes('TIMESHEET DATA:') ? '• Timesheet and hours tracking\n' : ''}${systemPrompt.includes('TEAM DATA:') ? '• Team member and assignment details\n' : ''}` : `**Smart Context Detection Still Working:**
- I can auto-detect companies and projects from your messages
- Data retrieval across accounts without pre-selection  
- Intelligent query processing for timesheets, budgets, teams
- Real-time database access for current information`}

Please try your question again, or contact support if the issue persists. The smart context detection and data retrieval features are still fully functional!`;
};

module.exports = {
    smartChatWithAI
};

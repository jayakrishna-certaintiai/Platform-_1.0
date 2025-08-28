const { GoogleGenerativeAI } = require('@google/generative-ai');
const sequelize = require('../setups/db/index');

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI('AIzaSyDTcPwst2wT-eyYJvGaYFGo7S97CrSc2qw');
const model = genAI.getGenerativeModel({ model: 'gemini-pro' });

// Simple chat function for testing
async function chatWithAI(req, res) {
    try {
        const { message } = req.body;
        
        if (!message) {
            return res.status(400).json({
                success: false,
                error: 'Message is required'
            });
        }

        // Simple prompt without complex data
        const prompt = `You are CertainTi AI Assistant. User message: ${message}`;
        
        // Generate AI response
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const aiResponse = response.text();

        res.json({
            success: true,
            response: aiResponse,
            metadata: {
                timestamp: new Date().toISOString(),
                mode: 'simple'
            }
        });

    } catch (error) {
        console.error('❌ Chat Error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to process chat request',
            details: error.message
        });
    }
}

// Test database connection
async function testDatabase(req, res) {
    try {
        // Test simple query
        const [results] = await sequelize.query('SELECT 1 as test_value');
        
        res.json({
            success: true,
            database: 'connected',
            testQuery: results[0]
        });
    } catch (error) {
        console.error('❌ Database Error:', error);
        res.status(500).json({
            success: false,
            error: 'Database connection failed',
            details: error.message
        });
    }
}

module.exports = {
    chatWithAI,
    testDatabase
};

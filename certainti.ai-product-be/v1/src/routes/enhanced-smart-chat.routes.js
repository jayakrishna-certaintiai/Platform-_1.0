const express = require('express');
const router = express.Router();

// Temporarily use the regular smart chat controller to test functionality
const { smartChatWithAI } = require('../controllers/smart-chat.controller');

/**
 * Enhanced Smart Chat Routes
 * Temporarily using regular smart chat for testing
 */

// Enhanced chat endpoint
router.post('/enhanced-chat', smartChatWithAI);

// Legacy endpoint
router.post('/smart-chat', smartChatWithAI);

module.exports = router;

const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const router = express.Router();

const Conversation = require('../models/Conversation');
const FAQ = require('../models/FAQ');
const { processMessage } = require('../services/aiService');
const logger = require('../config/logger');

// ─── Validation middleware ────────────────────────────────────────────────────
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });
  next();
};

// ─── POST /api/chat/session ── Start a new session ───────────────────────────
router.post('/session', async (req, res) => {
  try {
    const clinicId = process.env.CLINIC_ID || 'clinic_001';
    const sessionId = uuidv4();

    const conversation = await Conversation.create({
      sessionId,
      clinicId,
      patientId: req.body.patientId || null,
      meta: { userAgent: req.headers['user-agent'] },
      messages: [{
        role: 'assistant',
        content: `Hello! I'm the ${process.env.CLINIC_NAME || 'HealthFirst'} virtual assistant. How can I help you today? You can ask me about appointments, billing, services, medications, and more.`,
        answerSource: 'system',
      }],
    });

    res.status(201).json({
      sessionId: conversation.sessionId,
      greeting: conversation.messages[0].content,
      clinicName: process.env.CLINIC_NAME || 'HealthFirst Clinic',
    });
  } catch (err) {
    logger.error('Session creation error:', err);
    res.status(500).json({ error: 'Failed to create session' });
  }
});

// ─── POST /api/chat/message ── Send a message ────────────────────────────────
router.post('/message', [
  body('sessionId').isUUID().withMessage('Valid sessionId required'),
  body('message').trim().isLength({ min: 1, max: 1000 }).withMessage('Message must be 1-1000 chars'),
], validate, async (req, res) => {
  const { sessionId, message } = req.body;
  const clinicId = process.env.CLINIC_ID || 'clinic_001';

  try {
    const conversation = await Conversation.findOne({ sessionId, status: 'active' });
    if (!conversation) {
      return res.status(404).json({ error: 'Session not found or expired' });
    }

    // Add user message
    conversation.messages.push({ role: 'user', content: message });

    // Process with AI service
    const result = await processMessage(
      message,
      clinicId,
      conversation.messages.slice(-10)
    );

    // Add assistant reply
    const assistantMsg = {
      role: 'assistant',
      content: result.answer,
      matchedFaqId: result.faqId || undefined,
      confidenceScore: result.confidence,
      answerSource: result.source,
    };
    conversation.messages.push(assistantMsg);

    // Track unanswered questions for learning
    if (result.isUnanswered) {
      conversation.unansweredQuestions.push({ question: message, askedAt: new Date() });
    }

    await conversation.save();

    res.json({
      messageId: assistantMsg._id,
      answer: result.answer,
      source: result.source,
      confidence: result.confidence,
      category: result.category,
      relatedFaqs: result.relatedFaqs,
      sessionId,
    });
  } catch (err) {
    logger.error('Message processing error:', err);
    res.status(500).json({ error: 'Failed to process message. Please try again.' });
  }
});

// ─── POST /api/chat/feedback ── Rate an answer ───────────────────────────────
router.post('/feedback', [
  body('sessionId').isUUID(),
  body('messageId').notEmpty(),
  body('rating').isIn(['helpful', 'not_helpful']),
], validate, async (req, res) => {
  const { sessionId, messageId, rating } = req.body;

  try {
    const conversation = await Conversation.findOne({ sessionId });
    if (!conversation) return res.status(404).json({ error: 'Session not found' });

    const message = conversation.messages.id(messageId);
    if (!message) return res.status(404).json({ error: 'Message not found' });

    message.feedback = { rating, submittedAt: new Date() };

    // Update FAQ metrics for learning
    if (message.matchedFaqId) {
      const increment = rating === 'helpful'
        ? { 'metrics.timesHelpful': 1 }
        : { 'metrics.timesNotHelpful': 1 };
      await FAQ.findByIdAndUpdate(message.matchedFaqId, { $inc: increment });
    }

    await conversation.save();
    res.json({ success: true, message: 'Feedback recorded. Thank you!' });
  } catch (err) {
    logger.error('Feedback error:', err);
    res.status(500).json({ error: 'Failed to record feedback' });
  }
});

// ─── GET /api/chat/history/:sessionId ── Fetch conversation ──────────────────
router.get('/history/:sessionId', [
  param('sessionId').isUUID(),
], validate, async (req, res) => {
  try {
    const conversation = await Conversation.findOne({ sessionId: req.params.sessionId })
      .populate('messages.matchedFaqId', 'question category')
      .lean();

    if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

    res.json({
      sessionId: conversation.sessionId,
      messages: conversation.messages.map(m => ({
        id: m._id,
        role: m.role,
        content: m.content,
        timestamp: m.timestamp,
        source: m.answerSource,
        feedback: m.feedback,
      })),
      meta: conversation.meta,
      status: conversation.status,
    });
  } catch (err) {
    logger.error('History fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

// ─── POST /api/chat/escalate ── Escalate to human ────────────────────────────
router.post('/escalate', [
  body('sessionId').isUUID(),
  body('reason').optional().isString(),
], validate, async (req, res) => {
  try {
    const conversation = await Conversation.findOneAndUpdate(
      { sessionId: req.body.sessionId },
      {
        status: 'escalated',
        'meta.escalatedToHuman': true,
        $push: {
          messages: {
            role: 'assistant',
            content: 'A staff member has been notified and will be with you shortly. Our office hours are Mon–Fri 8am–6pm. For emergencies, please call 911.',
            answerSource: 'system',
          },
        },
      },
      { new: true }
    );

    if (!conversation) return res.status(404).json({ error: 'Session not found' });
    res.json({ success: true, message: 'Escalated to human agent' });
  } catch (err) {
    logger.error('Escalation error:', err);
    res.status(500).json({ error: 'Failed to escalate' });
  }
});

module.exports = router;

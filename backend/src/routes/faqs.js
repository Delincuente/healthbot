const express = require('express');
const { body, query, param, validationResult } = require('express-validator');
const router = express.Router();

const FAQ = require('../models/FAQ');
const Conversation = require('../models/Conversation');
const { invalidateFaqCache } = require('../services/aiService');
const logger = require('../config/logger');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });
  next();
};

const CLINIC_ID = () => process.env.CLINIC_ID || 'clinic_001';

// ─── GET /api/faqs ── List all FAQs (with filter/search) ─────────────────────
router.get('/', [
  query('category').optional().isString(),
  query('search').optional().isString(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('isActive').optional().isBoolean(),
], validate, async (req, res) => {
  try {
    const { category, search, page = 1, limit = 20, isActive } = req.query;
    const filter = { clinicId: CLINIC_ID() };

    if (category) filter.category = category;
    if (isActive !== undefined) filter.isActive = isActive === 'true';
    else filter.isActive = true;

    if (search) {
      filter.$text = { $search: search };
    }

    const total = await FAQ.countDocuments(filter);
    const faqs = await FAQ.find(filter)
      .sort({ 'metrics.timesShown': -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .lean({ virtuals: true });

    res.json({
      faqs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    logger.error('FAQ list error:', err);
    res.status(500).json({ error: 'Failed to fetch FAQs' });
  }
});

// ─── POST /api/faqs ── Create a new FAQ ──────────────────────────────────────
router.post('/', [
  body('question').trim().isLength({ min: 5, max: 500 }),
  body('answer').trim().isLength({ min: 10, max: 2000 }),
  body('category').optional().isIn([
    'appointments','billing','insurance','medications',
    'services','facilities','emergency','general','covid','telehealth',
  ]),
  body('tags').optional().isArray(),
  body('alternateQuestions').optional().isArray(),
], validate, async (req, res) => {
  try {
    const faq = await FAQ.create({
      ...req.body,
      clinicId: CLINIC_ID(),
      createdBy: req.headers['x-admin-id'] || 'admin',
    });

    invalidateFaqCache(CLINIC_ID());
    logger.info(`FAQ created: ${faq._id}`);
    res.status(201).json(faq);
  } catch (err) {
    logger.error('FAQ create error:', err);
    res.status(500).json({ error: 'Failed to create FAQ' });
  }
});

// ─── PUT /api/faqs/:id ── Update a FAQ ───────────────────────────────────────
router.put('/:id', [
  param('id').isMongoId(),
  body('question').optional().trim().isLength({ min: 5, max: 500 }),
  body('answer').optional().trim().isLength({ min: 10, max: 2000 }),
  body('tags').optional().isArray(),
  body('alternateQuestions').optional().isArray(),
], validate, async (req, res) => {
  try {
    const faq = await FAQ.findOneAndUpdate(
      { _id: req.params.id, clinicId: CLINIC_ID() },
      { ...req.body, isVerified: true },
      { new: true, runValidators: true }
    );

    if (!faq) return res.status(404).json({ error: 'FAQ not found' });

    invalidateFaqCache(CLINIC_ID());
    res.json(faq);
  } catch (err) {
    logger.error('FAQ update error:', err);
    res.status(500).json({ error: 'Failed to update FAQ' });
  }
});

// ─── DELETE /api/faqs/:id ── Soft-delete a FAQ ───────────────────────────────
router.delete('/:id', [param('id').isMongoId()], validate, async (req, res) => {
  try {
    const faq = await FAQ.findOneAndUpdate(
      { _id: req.params.id, clinicId: CLINIC_ID() },
      { isActive: false },
      { new: true }
    );

    if (!faq) return res.status(404).json({ error: 'FAQ not found' });

    invalidateFaqCache(CLINIC_ID());
    res.json({ success: true, message: 'FAQ deactivated' });
  } catch (err) {
    logger.error('FAQ delete error:', err);
    res.status(500).json({ error: 'Failed to delete FAQ' });
  }
});

// ─── GET /api/faqs/unanswered ── Questions bot couldn't answer ───────────────
router.get('/unanswered', async (req, res) => {
  try {
    const clinicId = CLINIC_ID();
    const conversations = await Conversation.find(
      { clinicId, 'unansweredQuestions.0': { $exists: true } },
      { unansweredQuestions: 1 }
    ).lean();

    // Aggregate and count duplicates
    const questionMap = {};
    conversations.forEach(conv => {
      conv.unansweredQuestions.forEach(uq => {
        const key = uq.question.toLowerCase().trim();
        if (!questionMap[key]) questionMap[key] = { question: uq.question, count: 0, lastAsked: uq.askedAt };
        questionMap[key].count++;
        if (uq.askedAt > questionMap[key].lastAsked) questionMap[key].lastAsked = uq.askedAt;
      });
    });

    const sorted = Object.values(questionMap).sort((a, b) => b.count - a.count);
    res.json({ unanswered: sorted, total: sorted.length });
  } catch (err) {
    logger.error('Unanswered fetch error:', err);
    res.status(500).json({ error: 'Failed to fetch unanswered questions' });
  }
});

// ─── POST /api/faqs/bulk-import ── Seed multiple FAQs at once ────────────────
router.post('/bulk-import', [
  body('faqs').isArray({ min: 1, max: 200 }),
  body('faqs.*.question').trim().isLength({ min: 5 }),
  body('faqs.*.answer').trim().isLength({ min: 10 }),
], validate, async (req, res) => {
  try {
    const docs = req.body.faqs.map(f => ({ ...f, clinicId: CLINIC_ID(), createdBy: 'bulk-import' }));
    const result = await FAQ.insertMany(docs, { ordered: false });
    invalidateFaqCache(CLINIC_ID());
    res.status(201).json({ created: result.length, message: `${result.length} FAQs imported` });
  } catch (err) {
    logger.error('Bulk import error:', err);
    res.status(500).json({ error: 'Bulk import failed', detail: err.message });
  }
});

// ─── GET /api/faqs/stats ── FAQ performance stats ────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const stats = await FAQ.aggregate([
      { $match: { clinicId: CLINIC_ID(), isActive: true } },
      {
        $group: {
          _id: '$category',
          count: { $sum: 1 },
          totalShown: { $sum: '$metrics.timesShown' },
          totalHelpful: { $sum: '$metrics.timesHelpful' },
          totalNotHelpful: { $sum: '$metrics.timesNotHelpful' },
        },
      },
      { $sort: { totalShown: -1 } },
    ]);

    const topFaqs = await FAQ.find({ clinicId: CLINIC_ID(), isActive: true })
      .sort({ 'metrics.timesShown': -1 })
      .limit(5)
      .select('question metrics category')
      .lean({ virtuals: true });

    res.json({ byCategory: stats, topFaqs });
  } catch (err) {
    logger.error('Stats error:', err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

module.exports = router;

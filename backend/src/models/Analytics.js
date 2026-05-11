const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
  clinicId: { type: String, required: true, index: true },
  date: { type: Date, required: true },
  period: { type: String, enum: ['daily', 'weekly', 'monthly'], default: 'daily' },
  metrics: {
    totalConversations: { type: Number, default: 0 },
    totalMessages: { type: Number, default: 0 },
    faqHitRate: { type: Number, default: 0 },        // % answered from FAQ
    avgConfidence: { type: Number, default: 0 },
    helpfulRatings: { type: Number, default: 0 },
    notHelpfulRatings: { type: Number, default: 0 },
    escalations: { type: Number, default: 0 },
    unansweredCount: { type: Number, default: 0 },
    topCategories: [{ category: String, count: Number }],
    topUnanswered: [{ question: String, count: Number }],
  },
}, { timestamps: true });

analyticsSchema.index({ clinicId: 1, date: -1, period: 1 });

module.exports = mongoose.model('Analytics', analyticsSchema);

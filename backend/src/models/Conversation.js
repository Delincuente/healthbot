const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

const messageSchema = new mongoose.Schema({
  role: { type: String, enum: ['user', 'assistant', 'system'], required: true },
  content: { type: String, required: true, maxlength: 5000 },
  timestamp: { type: Date, default: Date.now },
  // Which FAQ matched (if any)
  matchedFaqId: { type: mongoose.Schema.Types.ObjectId, ref: 'FAQ' },
  confidenceScore: { type: Number, min: 0, max: 1 },
  // Was it answered from FAQ or AI fallback?
  answerSource: { type: String, enum: ['faq_exact', 'faq_fuzzy', 'ai_generated', 'fallback'] },
  // Patient feedback on this message
  feedback: {
    rating: { type: String, enum: ['helpful', 'not_helpful', null], default: null },
    submittedAt: { type: Date },
  },
}, { _id: true });

const conversationSchema = new mongoose.Schema({
  sessionId: {
    type: String,
    default: uuidv4,
    unique: true,
    index: true,
  },
  clinicId: {
    type: String,
    required: true,
    index: true,
    default: () => process.env.CLINIC_ID || 'clinic_001',
  },
  patientId: { type: String, default: null }, // optional - if patient is logged in
  messages: [messageSchema],
  // Session-level metadata
  meta: {
    userAgent: String,
    startedAt: { type: Date, default: Date.now },
    lastActivityAt: { type: Date, default: Date.now },
    totalMessages: { type: Number, default: 0 },
    resolvedWithFaq: { type: Boolean, default: false },
    escalatedToHuman: { type: Boolean, default: false },
  },
  // Unanswered questions - fuel for continuous learning
  unansweredQuestions: [{
    question: String,
    askedAt: Date,
    resolved: { type: Boolean, default: false },
  }],
  status: {
    type: String,
    enum: ['active', 'closed', 'escalated'],
    default: 'active',
  },
}, {
  timestamps: true,
});

// Update lastActivityAt on save
conversationSchema.pre('save', function (next) {
  if (this.isModified('messages')) {
    this.meta.lastActivityAt = new Date();
    this.meta.totalMessages = this.messages.length;
  }
  next();
});

// TTL index: auto-close inactive sessions after 2 hours
conversationSchema.index(
  { 'meta.lastActivityAt': 1 },
  { expireAfterSeconds: 7200, partialFilterExpression: { status: 'active' } }
);

module.exports = mongoose.model('Conversation', conversationSchema);

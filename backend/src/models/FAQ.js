const mongoose = require('mongoose');

const faqSchema = new mongoose.Schema({
  clinicId: {
    type: String,
    required: true,
    index: true,
    default: () => process.env.CLINIC_ID || 'clinic_001',
  },
  question: {
    type: String,
    required: [true, 'Question is required'],
    trim: true,
    minlength: 5,
    maxlength: 500,
  },
  answer: {
    type: String,
    required: [true, 'Answer is required'],
    trim: true,
    minlength: 10,
    maxlength: 2000,
  },
  category: {
    type: String,
    enum: [
      'appointments',
      'billing',
      'insurance',
      'medications',
      'services',
      'facilities',
      'emergency',
      'general',
      'covid',
      'telehealth',
    ],
    default: 'general',
    index: true,
  },
  tags: [{ type: String, lowercase: true, trim: true }],
  // NLP vectors for similarity matching
  questionTokens: [{ type: String }],
  // Engagement metrics for learning
  metrics: {
    timesShown: { type: Number, default: 0 },
    timesHelpful: { type: Number, default: 0 },
    timesNotHelpful: { type: Number, default: 0 },
    avgConfidenceScore: { type: Number, default: 0 },
  },
  isActive: { type: Boolean, default: true, index: true },
  isVerified: { type: Boolean, default: false },
  // Learning: track alternate phrasings patients use
  alternateQuestions: [{ type: String, trim: true }],
  lastUsedAt: { type: Date },
  createdBy: { type: String, default: 'system' },
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
});

// Virtual: helpfulness score
faqSchema.virtual('helpfulnessScore').get(function () {
  const total = this.metrics.timesHelpful + this.metrics.timesNotHelpful;
  if (total === 0) return null;
  return Math.round((this.metrics.timesHelpful / total) * 100);
});

// Indexes
faqSchema.index({ clinicId: 1, category: 1, isActive: 1 });
faqSchema.index({ question: 'text', answer: 'text', tags: 'text' });

// Pre-save: tokenize question for NLP matching
faqSchema.pre('save', function (next) {
  if (this.isModified('question')) {
    const natural = require('natural');
    const tokenizer = new natural.WordTokenizer();
    const stemmer = natural.PorterStemmer;
    const tokens = tokenizer.tokenize(this.question.toLowerCase());
    this.questionTokens = tokens.map(t => stemmer.stem(t));
  }
  next();
});

module.exports = mongoose.model('FAQ', faqSchema);

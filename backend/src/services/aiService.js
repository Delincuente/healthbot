const natural = require('natural');
const NodeCache = require('node-cache');
const FAQ = require('../models/FAQ');
const logger = require('../config/logger');

const cache = new NodeCache({ stdTTL: parseInt(process.env.CACHE_TTL_SECONDS) || 300 });

const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;
const TfIdf = natural.TfIdf;

// ─────────────────────────────────────────────────────────────────────────────
// Text preprocessing helpers
// ─────────────────────────────────────────────────────────────────────────────

function preprocessText(text) {
  const tokens = tokenizer.tokenize(text.toLowerCase());
  return tokens.map(t => stemmer.stem(t));
}

function computeJaccardSimilarity(setA, setB) {
  const a = new Set(setA);
  const b = new Set(setB);
  const intersection = new Set([...a].filter(x => b.has(x)));
  const union = new Set([...a, ...b]);
  return union.size === 0 ? 0 : intersection.size / union.size;
}

// ─────────────────────────────────────────────────────────────────────────────
// Primary: TF-IDF based similarity search against FAQ corpus
// ─────────────────────────────────────────────────────────────────────────────

async function findBestFaqMatch(userQuestion, clinicId, topK = 3) {
  const cacheKey = `faqs_${clinicId}`;
  let faqs = cache.get(cacheKey);

  if (!faqs) {
    faqs = await FAQ.find({ clinicId, isActive: true }).lean();
    cache.set(cacheKey, faqs);
    logger.debug(`Loaded ${faqs.length} FAQs from DB for clinic ${clinicId}`);
  }

  if (!faqs.length) return [];

  const queryTokens = preprocessText(userQuestion);

  // Build TF-IDF corpus
  const tfidf = new TfIdf();
  faqs.forEach(faq => {
    const docText = [
      faq.question,
      ...(faq.alternateQuestions || []),
      ...(faq.tags || []),
    ].join(' ');
    tfidf.addDocument(docText.toLowerCase());
  });

  // Score each FAQ
  const scores = faqs.map((faq, idx) => {
    // TF-IDF score
    let tfidfScore = 0;
    queryTokens.forEach(term => {
      tfidfScore += tfidf.tfidf(term, idx);
    });

    // Jaccard similarity on stemmed tokens
    const jaccardScore = computeJaccardSimilarity(queryTokens, faq.questionTokens || []);

    // String distance (Jaro-Winkler) on original question
    const jaroScore = natural.JaroWinklerDistance(
      userQuestion.toLowerCase(),
      faq.question.toLowerCase()
    );

    // Helpfulness weight boost (reward well-rated FAQs)
    const helpfulBoost = faq.metrics.timesHelpful > 5
      ? (faq.metrics.timesHelpful / (faq.metrics.timesHelpful + faq.metrics.timesNotHelpful + 1)) * 0.1
      : 0;

    const combined = (tfidfScore * 0.4) + (jaccardScore * 0.35) + (jaroScore * 0.2) + helpfulBoost;

    return { faq, score: combined };
  });

  // Sort and return top K
  return scores
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .filter(r => r.score > 0.05)
    .map(r => ({
      ...r.faq,
      _confidenceScore: Math.min(r.score, 1),
    }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Claude AI fallback with clinic context
// ─────────────────────────────────────────────────────────────────────────────

async function generateAIResponse(userQuestion, faqContext, conversationHistory = []) {
  const clinicName = process.env.CLINIC_NAME || 'Our Clinic';

  // Build context from top FAQ matches
  const contextBlock = faqContext.length > 0
    ? `RELEVANT CLINIC KNOWLEDGE:\n${faqContext.map((f, i) =>
        `[${i + 1}] Q: ${f.question}\n    A: ${f.answer}`
      ).join('\n\n')}`
    : 'No specific FAQ matches found.';

  const systemPrompt = `You are a helpful, empathetic patient support assistant for ${clinicName}.

${contextBlock}

GUIDELINES:
- Answer patient questions using the clinic knowledge above when relevant
- Be warm, professional, and reassuring — patients may be anxious
- Keep answers concise (2-4 sentences max) unless complex medical context is needed
- NEVER give specific medical diagnoses or prescribe treatments
- For emergencies, ALWAYS direct to call 911 or visit the ER
- If unsure, say so clearly and offer to connect them with staff
- Format responses for chat (no markdown headers, use plain text)
- If the question is outside clinic scope, acknowledge it and redirect`;

  const messages = [
    ...conversationHistory.slice(-6).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
    { role: 'user', content: userQuestion },
  ];

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 500,
      system: systemPrompt,
      messages,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Anthropic API error: ${response.status} - ${err}`);
  }

  const data = await response.json();
  return data.content[0]?.text || "I'm sorry, I couldn't process your question. Please contact our front desk for assistance.";
}

// ─────────────────────────────────────────────────────────────────────────────
// Main chat handler - orchestrates FAQ lookup + AI fallback
// ─────────────────────────────────────────────────────────────────────────────

async function processMessage(userQuestion, clinicId, conversationHistory = []) {
  const CONFIDENCE_THRESHOLD_HIGH = 0.55;
  const CONFIDENCE_THRESHOLD_LOW = 0.20;

  // Step 1: Search FAQ corpus
  const matches = await findBestFaqMatch(userQuestion, clinicId);
  const bestMatch = matches[0];

  logger.debug(`FAQ matches for "${userQuestion}": ${matches.length}, top score: ${bestMatch?._confidenceScore?.toFixed(3)}`);

  // Step 2: High-confidence direct answer
  if (bestMatch && bestMatch._confidenceScore >= CONFIDENCE_THRESHOLD_HIGH) {
    await FAQ.findByIdAndUpdate(bestMatch._id, {
      $inc: { 'metrics.timesShown': 1 },
      lastUsedAt: new Date(),
    });

    return {
      answer: bestMatch.answer,
      source: 'faq_exact',
      faqId: bestMatch._id,
      confidence: bestMatch._confidenceScore,
      category: bestMatch.category,
      relatedFaqs: matches.slice(1, 3).map(f => ({ id: f._id, question: f.question })),
    };
  }

  // Step 3: Medium-confidence + AI enhancement
  if (bestMatch && bestMatch._confidenceScore >= CONFIDENCE_THRESHOLD_LOW) {
    await FAQ.findByIdAndUpdate(bestMatch._id, {
      $inc: { 'metrics.timesShown': 1 },
      lastUsedAt: new Date(),
    });

    const aiAnswer = await generateAIResponse(userQuestion, matches, conversationHistory);

    return {
      answer: aiAnswer,
      source: 'faq_fuzzy',
      faqId: bestMatch._id,
      confidence: bestMatch._confidenceScore,
      category: bestMatch.category,
      relatedFaqs: matches.slice(1, 3).map(f => ({ id: f._id, question: f.question })),
    };
  }

  // Step 4: No match - pure AI with empty context (will acknowledge uncertainty)
  const aiAnswer = await generateAIResponse(userQuestion, [], conversationHistory);

  return {
    answer: aiAnswer,
    source: 'ai_generated',
    faqId: null,
    confidence: 0,
    category: 'general',
    relatedFaqs: [],
    isUnanswered: true, // flag for learning pipeline
  };
}

// Invalidate cache when FAQs are updated
function invalidateFaqCache(clinicId) {
  cache.del(`faqs_${clinicId}`);
  logger.debug(`FAQ cache invalidated for clinic ${clinicId}`);
}

module.exports = { processMessage, findBestFaqMatch, invalidateFaqCache };

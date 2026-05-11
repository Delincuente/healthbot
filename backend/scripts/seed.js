require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/healthbot';
const CLINIC_ID = process.env.CLINIC_ID || 'clinic_001';

const faqData = [
  // ── Appointments ─────────────────────────────────────────────────────────
  {
    question: 'How do I schedule an appointment?',
    answer: 'You can book an appointment through our online portal at healthfirst.com/book, call our front desk at (555) 123-4567, or use the patient app. Same-day appointments are often available for urgent concerns.',
    category: 'appointments',
    tags: ['book', 'schedule', 'appointment'],
    alternateQuestions: ['How do I book a visit?', 'Can I make an appointment online?', 'I need to see a doctor'],
  },
  {
    question: 'How do I cancel or reschedule an appointment?',
    answer: 'Please cancel or reschedule at least 24 hours in advance to avoid a $25 late-cancellation fee. You can do this via the patient portal, our app, or by calling (555) 123-4567.',
    category: 'appointments',
    tags: ['cancel', 'reschedule', 'appointment'],
    alternateQuestions: ['Can I change my appointment?', 'I need to cancel my visit'],
  },
  {
    question: 'What are your office hours?',
    answer: 'Our main clinic is open Monday–Friday 8am–6pm and Saturday 9am–2pm. We are closed on Sundays and federal holidays. Telehealth appointments are available outside these hours.',
    category: 'appointments',
    tags: ['hours', 'open', 'schedule'],
    alternateQuestions: ['When are you open?', 'Are you open on weekends?'],
  },
  {
    question: 'How long will I wait for an appointment?',
    answer: 'Routine physicals are typically available within 5–7 business days. For urgent care concerns, we can usually see you same day or next day. New patient appointments may take 1–2 weeks.',
    category: 'appointments',
    tags: ['wait time', 'availability'],
  },
  // ── Billing ───────────────────────────────────────────────────────────────
  {
    question: 'How do I pay my bill?',
    answer: 'You can pay online at healthfirst.com/pay, via the patient app, by phone at (555) 123-4568, or in person at our front desk. We accept credit/debit cards, FSA/HSA, cash, and checks. Payment plans are available.',
    category: 'billing',
    tags: ['pay', 'bill', 'payment'],
    alternateQuestions: ['Where can I pay my balance?', 'I received a bill'],
  },
  {
    question: 'Do you offer payment plans?',
    answer: 'Yes! We offer interest-free payment plans for balances over $200. Contact our billing department at billing@healthfirst.com or (555) 123-4568 to set one up.',
    category: 'billing',
    tags: ['payment plan', 'installment', 'financial'],
  },
  {
    question: 'Why did I receive a bill after insurance paid?',
    answer: 'This is your patient responsibility — the portion your insurance did not cover, such as deductibles, copays, or coinsurance. Your Explanation of Benefits (EOB) from your insurer explains the breakdown.',
    category: 'billing',
    tags: ['insurance', 'eob', 'deductible'],
  },
  // ── Insurance ─────────────────────────────────────────────────────────────
  {
    question: 'What insurance plans do you accept?',
    answer: 'We accept most major insurance plans including Blue Cross Blue Shield, Aetna, Cigna, UnitedHealth, Humana, and Medicare/Medicaid. Please call (555) 123-4567 to verify your specific plan is in-network.',
    category: 'insurance',
    tags: ['insurance', 'accepted', 'in-network'],
    alternateQuestions: ['Do you take my insurance?', 'Are you in my network?'],
  },
  {
    question: 'How do I submit an insurance claim?',
    answer: 'We handle claim submission directly to your insurance on your behalf. Simply bring your current insurance card to every appointment. If a claim is denied, contact our billing team and we will assist with the appeal.',
    category: 'insurance',
    tags: ['claim', 'insurance', 'submit'],
  },
  // ── Medications ───────────────────────────────────────────────────────────
  {
    question: 'How do I request a prescription refill?',
    answer: 'Request refills through the patient portal, your pharmacy (they can request directly from us), or by calling (555) 123-4567. Please allow 2 business days for processing. Controlled substances require an in-person visit.',
    category: 'medications',
    tags: ['refill', 'prescription', 'medication'],
    alternateQuestions: ['I need a refill', 'Can I get my prescription renewed?'],
  },
  {
    question: 'Can I get my prescriptions sent to any pharmacy?',
    answer: 'Yes, we can send prescriptions electronically to any pharmacy in our network. Let us know your preferred pharmacy when requesting a prescription.',
    category: 'medications',
    tags: ['pharmacy', 'prescription', 'send'],
  },
  // ── Services ─────────────────────────────────────────────────────────────
  {
    question: 'Do you offer telehealth appointments?',
    answer: 'Yes! We offer secure video visits for many conditions. Telehealth is ideal for follow-ups, minor illnesses, mental health check-ins, and medication management. Book through our portal or app.',
    category: 'telehealth',
    tags: ['telehealth', 'video', 'virtual', 'remote'],
    alternateQuestions: ['Can I see a doctor online?', 'Do you do video appointments?'],
  },
  {
    question: 'What services do you offer?',
    answer: 'We provide primary care, preventive screenings, chronic disease management, women\'s health, pediatrics, mental health services, lab work, imaging referrals, and telehealth. Contact us to learn about specialty referrals.',
    category: 'services',
    tags: ['services', 'specialties', 'what do you do'],
  },
  // ── Emergency ─────────────────────────────────────────────────────────────
  {
    question: 'What should I do in a medical emergency?',
    answer: 'Call 911 immediately or go to your nearest emergency room. Our clinic is not an emergency facility. For urgent but non-life-threatening issues, call us at (555) 123-4567 and we will triage appropriately.',
    category: 'emergency',
    tags: ['emergency', '911', 'urgent'],
    alternateQuestions: ['Is this an emergency?', 'What if I need urgent care?'],
  },
  // ── General ──────────────────────────────────────────────────────────────
  {
    question: 'How do I access my medical records?',
    answer: 'Your records are available in the patient portal at healthfirst.com/portal. To request physical copies or release records to another provider, complete a medical records release form at our front desk or via email.',
    category: 'general',
    tags: ['records', 'medical records', 'portal'],
    alternateQuestions: ['Can I see my test results?', 'How do I get my health records?'],
  },
  {
    question: 'Do you have a patient portal?',
    answer: 'Yes! Our patient portal lets you view lab results, request appointments and refills, message your care team, pay bills, and update your information. Register at healthfirst.com/portal or ask our front desk for help.',
    category: 'general',
    tags: ['portal', 'online', 'account'],
  },
  {
    question: 'How do I prepare for my first appointment?',
    answer: 'Please bring: a valid photo ID, your insurance card, a list of current medications and allergies, relevant medical records or imaging from previous providers, and arrive 15 minutes early to complete intake paperwork.',
    category: 'general',
    tags: ['new patient', 'first visit', 'prepare'],
    alternateQuestions: ['What should I bring to my appointment?', 'I am a new patient'],
  },
  {
    question: 'How do I contact the clinic after hours?',
    answer: 'For after-hours medical questions, call (555) 123-4567 and select option 2 to reach our on-call nurse line. For life-threatening emergencies, call 911. For non-urgent matters, leave a message and we\'ll return your call the next business day.',
    category: 'general',
    tags: ['after hours', 'call', 'nurse line'],
  },
];

async function seed() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    const FAQ = require('../src/models/FAQ');

    // Clear existing FAQs for this clinic
    await FAQ.deleteMany({ clinicId: CLINIC_ID });
    console.log('🗑  Cleared existing FAQs');

    // Insert all FAQs
    const docs = faqData.map(f => ({ ...f, clinicId: CLINIC_ID, isVerified: true }));
    const inserted = await FAQ.insertMany(docs);

    console.log(`✅ Seeded ${inserted.length} FAQs for clinic: ${CLINIC_ID}`);

    // Show category breakdown
    const byCategory = inserted.reduce((acc, f) => {
      acc[f.category] = (acc[f.category] || 0) + 1;
      return acc;
    }, {});
    console.table(byCategory);

    await mongoose.disconnect();
    console.log('✅ Done. Database connection closed.');
  } catch (err) {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  }
}

seed();

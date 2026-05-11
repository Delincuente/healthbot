import { useState, useEffect, useRef } from 'react';
import { useChat } from './hooks/useChat';
import { api } from './utils/api';
import {
  Send, RefreshCw, ThumbsUp, ThumbsDown, Phone, ChevronRight,
  Activity, MessageSquare, Database, TrendingUp, Plus, Trash2,
  Edit3, X, Check, AlertCircle, Wifi, WifiOff, BarChart2, BookOpen
} from 'lucide-react';

// ─── Source badge config ──────────────────────────────────────────────────────
const SOURCE_CONFIG = {
  faq_exact:   { label: 'Verified Answer', color: '#10b981', dot: '#10b981' },
  faq_fuzzy:   { label: 'Related Answer',  color: '#f59e0b', dot: '#f59e0b' },
  ai_generated:{ label: 'AI Assisted',     color: '#6366f1', dot: '#6366f1' },
  system:      { label: '',                color: 'transparent', dot: 'transparent' },
  error:       { label: 'Error',           color: '#ef4444', dot: '#ef4444' },
};

const QUICK_QUESTIONS = [
  'How do I book an appointment?',
  'What insurance do you accept?',
  'How do I request a prescription refill?',
  'Do you offer telehealth?',
  'How do I pay my bill?',
];

const CATEGORIES = ['appointments','billing','insurance','medications','services','facilities','emergency','general','covid','telehealth'];

// ─── Typing indicator ─────────────────────────────────────────────────────────
function TypingDots() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '12px 16px' }}>
      {[0,1,2].map(i => (
        <span key={i} style={{
          width: 7, height: 7, borderRadius: '50%', background: '#94a3b8',
          animation: 'bounce 1.2s ease-in-out infinite',
          animationDelay: `${i * 0.2}s`,
        }} />
      ))}
    </div>
  );
}

// ─── Single chat message ──────────────────────────────────────────────────────
function Message({ msg, onFeedback }) {
  const isUser = msg.role === 'user';
  const src = SOURCE_CONFIG[msg.source] || SOURCE_CONFIG.system;

  return (
    <div style={{
      display: 'flex', flexDirection: isUser ? 'row-reverse' : 'row',
      gap: 10, alignItems: 'flex-end', marginBottom: 16,
    }}>
      {/* Avatar */}
      {!isUser && (
        <div style={{
          width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
          background: 'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 14, fontWeight: 700, color: '#fff',
        }}>H</div>
      )}

      <div style={{ maxWidth: '72%', display: 'flex', flexDirection: 'column', gap: 4, alignItems: isUser ? 'flex-end' : 'flex-start' }}>
        {/* Bubble */}
        <div style={{
          padding: '11px 15px',
          borderRadius: isUser ? '18px 18px 4px 18px' : '4px 18px 18px 18px',
          background: isUser
            ? 'linear-gradient(135deg, #0ea5e9, #6366f1)'
            : '#1e293b',
          color: '#f1f5f9',
          fontSize: 14.5, lineHeight: 1.55,
          boxShadow: '0 2px 12px rgba(0,0,0,0.25)',
        }}>
          {msg.content}
        </div>

        {/* Source badge + feedback */}
        {!isUser && msg.source && msg.source !== 'system' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 4 }}>
            {src.label && (
              <span style={{
                display: 'flex', alignItems: 'center', gap: 4,
                fontSize: 11, color: '#64748b',
              }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: src.dot }} />
                {src.label}
              </span>
            )}
            {msg.id && msg.id !== 'greeting' && !msg.feedback && (
              <div style={{ display: 'flex', gap: 4 }}>
                <button onClick={() => onFeedback(msg.id, 'helpful')} style={fbBtn('#10b981')} title="Helpful">
                  <ThumbsUp size={11} />
                </button>
                <button onClick={() => onFeedback(msg.id, 'not_helpful')} style={fbBtn('#ef4444')} title="Not helpful">
                  <ThumbsDown size={11} />
                </button>
              </div>
            )}
            {msg.feedback && (
              <span style={{ fontSize: 11, color: msg.feedback === 'helpful' ? '#10b981' : '#ef4444' }}>
                {msg.feedback === 'helpful' ? '👍 Thanks!' : '👎 Noted'}
              </span>
            )}
          </div>
        )}

        {/* Related FAQs */}
        {msg.relatedFaqs?.length > 0 && (
          <div style={{ marginTop: 4 }}>
            <p style={{ fontSize: 11, color: '#64748b', margin: '0 0 4px 0' }}>Related:</p>
            {msg.relatedFaqs.map((f, i) => (
              <div key={i} style={{ fontSize: 12, color: '#94a3b8', padding: '2px 0' }}>
                • {f.question}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const fbBtn = (hoverColor) => ({
  background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 6, padding: '3px 5px', cursor: 'pointer', color: '#64748b',
  display: 'flex', alignItems: 'center', transition: 'all .15s',
});

// ─── Admin Panel ──────────────────────────────────────────────────────────────
function AdminPanel() {
  const [tab, setTab] = useState('faqs');
  const [faqs, setFaqs] = useState([]);
  const [stats, setStats] = useState(null);
  const [unanswered, setUnanswered] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ question: '', answer: '', category: 'general', tags: '' });
  const [editId, setEditId] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => { loadFaqs(); loadStats(); loadUnanswered(); }, []);

  async function loadFaqs() {
    setLoading(true);
    try { const d = await api.getFaqs({ limit: 50 }); setFaqs(d.faqs); }
    catch {}
    setLoading(false);
  }
  async function loadStats() {
    try { setStats(await api.getFaqStats()); } catch {}
  }
  async function loadUnanswered() {
    try { const d = await api.getUnanswered(); setUnanswered(d.unanswered); } catch {}
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = { ...form, tags: form.tags.split(',').map(t => t.trim()).filter(Boolean) };
    try {
      if (editId) { await api.updateFaq(editId, payload); setStatus('Updated!'); }
      else { await api.createFaq(payload); setStatus('Created!'); }
      setForm({ question: '', answer: '', category: 'general', tags: '' });
      setEditId(null);
      loadFaqs(); loadStats();
    } catch { setStatus('Error saving FAQ'); }
    setTimeout(() => setStatus(''), 3000);
  }

  async function handleDelete(id) {
    if (!confirm('Deactivate this FAQ?')) return;
    await api.deleteFaq(id);
    loadFaqs();
  }

  function startEdit(faq) {
    setEditId(faq._id);
    setForm({ question: faq.question, answer: faq.answer, category: faq.category, tags: (faq.tags || []).join(', ') });
    setTab('add');
  }

  const inputStyle = {
    width: '100%', background: '#0f172a', border: '1px solid #1e293b',
    borderRadius: 8, padding: '10px 12px', color: '#f1f5f9',
    fontSize: 13, outline: 'none', boxSizing: 'border-box',
  };

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Admin tabs */}
      <div style={{ display: 'flex', gap: 2, padding: '0 16px', borderBottom: '1px solid #1e293b', flexShrink: 0 }}>
        {[
          { id: 'faqs', icon: <BookOpen size={13}/>, label: 'Knowledge Base' },
          { id: 'add', icon: <Plus size={13}/>, label: editId ? 'Edit FAQ' : 'Add FAQ' },
          { id: 'analytics', icon: <BarChart2 size={13}/>, label: 'Analytics' },
          { id: 'unanswered', icon: <AlertCircle size={13}/>, label: `Gaps (${unanswered.length})` },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            display: 'flex', alignItems: 'center', gap: 6,
            padding: '12px 14px', background: 'none', border: 'none',
            color: tab === t.id ? '#0ea5e9' : '#64748b', cursor: 'pointer',
            fontSize: 12, fontWeight: tab === t.id ? 600 : 400,
            borderBottom: tab === t.id ? '2px solid #0ea5e9' : '2px solid transparent',
            whiteSpace: 'nowrap',
          }}>{t.icon} {t.label}</button>
        ))}
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {/* FAQs list */}
        {tab === 'faqs' && (
          <div>
            {loading ? <p style={{ color: '#64748b', fontSize: 13 }}>Loading...</p> : (
              faqs.map(faq => (
                <div key={faq._id} style={{
                  background: '#0f172a', borderRadius: 10, padding: 14,
                  marginBottom: 8, border: '1px solid #1e293b',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600, color: '#f1f5f9' }}>{faq.question}</p>
                      <p style={{ margin: '0 0 8px', fontSize: 12, color: '#94a3b8', lineHeight: 1.5 }}>{faq.answer.slice(0,120)}...</p>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 11, padding: '2px 8px', background: '#1e293b', borderRadius: 12, color: '#64748b' }}>{faq.category}</span>
                        <span style={{ fontSize: 11, color: '#10b981' }}>👁 {faq.metrics?.timesShown || 0}</span>
                        <span style={{ fontSize: 11, color: '#10b981' }}>👍 {faq.metrics?.timesHelpful || 0}</span>
                        {faq.helpfulnessScore != null && (
                          <span style={{ fontSize: 11, color: '#f59e0b' }}>{faq.helpfulnessScore}% helpful</span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button onClick={() => startEdit(faq)} style={{ ...iconBtn, color: '#0ea5e9' }}><Edit3 size={13}/></button>
                      <button onClick={() => handleDelete(faq._id)} style={{ ...iconBtn, color: '#ef4444' }}><Trash2 size={13}/></button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Add/Edit FAQ */}
        {tab === 'add' && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h3 style={{ margin: 0, color: '#f1f5f9', fontSize: 15 }}>{editId ? 'Edit FAQ' : 'Add New FAQ'}</h3>
            <div>
              <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>Question *</label>
              <input style={inputStyle} value={form.question} onChange={e => setForm(p => ({...p, question: e.target.value}))} placeholder="e.g. How do I book an appointment?" required />
            </div>
            <div>
              <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>Answer *</label>
              <textarea rows={4} style={{ ...inputStyle, resize: 'vertical' }} value={form.answer} onChange={e => setForm(p => ({...p, answer: e.target.value}))} placeholder="Provide a clear, helpful answer..." required />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>Category</label>
                <select style={inputStyle} value={form.category} onChange={e => setForm(p => ({...p, category: e.target.value}))}>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: '#64748b', display: 'block', marginBottom: 4 }}>Tags (comma-separated)</label>
                <input style={inputStyle} value={form.tags} onChange={e => setForm(p => ({...p, tags: e.target.value}))} placeholder="e.g. booking, schedule" />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" style={{
                background: 'linear-gradient(135deg, #0ea5e9, #6366f1)', border: 'none',
                borderRadius: 8, padding: '10px 20px', color: '#fff', fontWeight: 600,
                fontSize: 13, cursor: 'pointer',
              }}>{editId ? 'Update FAQ' : 'Add FAQ'}</button>
              {editId && (
                <button type="button" onClick={() => { setEditId(null); setForm({ question: '', answer: '', category: 'general', tags: '' }); setTab('faqs'); }} style={{ ...iconBtn, padding: '10px 16px', color: '#64748b', fontSize: 13 }}>Cancel</button>
              )}
            </div>
            {status && <p style={{ fontSize: 13, color: status.includes('Error') ? '#ef4444' : '#10b981', margin: 0 }}>{status}</p>}
          </form>
        )}

        {/* Analytics */}
        {tab === 'analytics' && stats && (
          <div>
            <h3 style={{ margin: '0 0 14px', color: '#f1f5f9', fontSize: 15 }}>FAQ Performance</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
              {stats.byCategory?.map(cat => (
                <div key={cat._id} style={{ background: '#0f172a', border: '1px solid #1e293b', borderRadius: 10, padding: 12 }}>
                  <p style={{ margin: '0 0 4px', fontSize: 12, color: '#64748b', textTransform: 'capitalize' }}>{cat._id}</p>
                  <p style={{ margin: '0 0 2px', fontSize: 18, fontWeight: 700, color: '#f1f5f9' }}>{cat.totalShown}</p>
                  <p style={{ margin: 0, fontSize: 11, color: '#94a3b8' }}>{cat.count} FAQs · {cat.totalHelpful} helpful</p>
                </div>
              ))}
            </div>
            <h4 style={{ margin: '0 0 10px', color: '#f1f5f9', fontSize: 13 }}>Top FAQs</h4>
            {stats.topFaqs?.map((f, i) => (
              <div key={f._id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0', borderBottom: '1px solid #1e293b' }}>
                <span style={{ fontSize: 12, color: '#64748b', width: 18 }}>{i+1}.</span>
                <span style={{ flex: 1, fontSize: 13, color: '#f1f5f9' }}>{f.question}</span>
                <span style={{ fontSize: 12, color: '#10b981' }}>{f.metrics?.timesShown || 0} views</span>
              </div>
            ))}
          </div>
        )}

        {/* Unanswered gaps */}
        {tab === 'unanswered' && (
          <div>
            <p style={{ fontSize: 13, color: '#94a3b8', margin: '0 0 14px' }}>
              These questions had no confident FAQ match — add them to improve coverage.
            </p>
            {unanswered.length === 0
              ? <p style={{ color: '#64748b', fontSize: 13 }}>🎉 No unanswered questions!</p>
              : unanswered.map((u, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#0f172a', borderRadius: 8, padding: '10px 12px', marginBottom: 6, border: '1px solid #1e293b' }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontSize: 13, color: '#f1f5f9' }}>"{u.question}"</p>
                    <p style={{ margin: '2px 0 0', fontSize: 11, color: '#64748b' }}>Asked {u.count}x</p>
                  </div>
                  <button onClick={() => { setForm(p => ({...p, question: u.question})); setTab('add'); }} style={{ ...iconBtn, color: '#0ea5e9', padding: '6px 10px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Plus size={12}/> Add FAQ
                  </button>
                </div>
              ))
            }
          </div>
        )}
      </div>
    </div>
  );
}

const iconBtn = {
  background: 'rgba(255,255,255,0.05)', border: '1px solid #1e293b',
  borderRadius: 6, padding: '6px 8px', cursor: 'pointer', display: 'flex', alignItems: 'center',
};

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const { sessionId, messages, isLoading, isStarting, error, isEscalated,
          startSession, sendMessage, submitFeedback, escalate, reset } = useChat();
  const [input, setInput] = useState('');
  const [view, setView] = useState('chat'); // 'chat' | 'admin'
  const [showQuickQ, setShowQuickQ] = useState(true);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (!sessionId) startSession();
  }, []);

  function handleSend() {
    if (!input.trim() || isLoading) return;
    setShowQuickQ(false);
    sendMessage(input);
    setInput('');
    inputRef.current?.focus();
  }

  function handleQuick(q) {
    setShowQuickQ(false);
    sendMessage(q);
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: '#070d1a',
      display: 'flex',
      flexDirection: 'column',
      fontFamily: "'DM Sans', 'Segoe UI', system-ui, sans-serif",
      color: '#f1f5f9',
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=Sora:wght@600;700&display=swap');
        * { box-sizing: border-box; }
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0); opacity: 0.4; }
          40% { transform: scale(1); opacity: 1; }
        }
        @keyframes fadeIn { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:translateY(0); } }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 2px; }
        textarea, input, select { font-family: inherit; }
        button:hover { opacity: 0.85; }
      `}</style>

      {/* ── Header ── */}
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 24px',
        background: 'rgba(7,13,26,0.95)',
        borderBottom: '1px solid #0f172a',
        backdropFilter: 'blur(12px)',
        position: 'sticky', top: 0, zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: 'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Activity size={20} color="white" />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 17, fontFamily: "'Sora', sans-serif", fontWeight: 700, letterSpacing: '-0.3px', background: 'linear-gradient(90deg, #e2e8f0, #94a3b8)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              HealthFirst Assistant
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 1 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: sessionId ? '#10b981' : '#f59e0b' }} />
              <span style={{ fontSize: 11, color: '#64748b' }}>{sessionId ? 'Online · Secure' : 'Connecting...'}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {['chat','admin'].map(v => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: '7px 14px', borderRadius: 8,
              background: view === v ? '#1e293b' : 'transparent',
              border: '1px solid', borderColor: view === v ? '#334155' : 'transparent',
              color: view === v ? '#f1f5f9' : '#64748b',
              fontSize: 12, fontWeight: 500, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 5,
            }}>
              {v === 'chat' ? <MessageSquare size={13}/> : <Database size={13}/>}
              {v === 'chat' ? 'Chat' : 'Admin'}
            </button>
          ))}
        </div>
      </header>

      {/* ── Body ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', maxWidth: 1100, width: '100%', margin: '0 auto', alignSelf: 'stretch' }}>

        {/* Chat view */}
        {view === 'chat' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Messages */}
            <div style={{ flex: 1, overflow: 'auto', padding: '24px 24px 0' }}>
              {isStarting && (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
                  <div style={{ color: '#64748b', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                    <RefreshCw size={14} style={{ animation: 'spin 1s linear infinite' }} />
                    Starting session...
                  </div>
                </div>
              )}

              {error && (
                <div style={{ background: '#1a0a0a', border: '1px solid #7f1d1d', borderRadius: 10, padding: 14, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertCircle size={14} color="#ef4444" />
                  <span style={{ fontSize: 13, color: '#fca5a5' }}>{error}</span>
                  <button onClick={startSession} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#0ea5e9', fontSize: 12, cursor: 'pointer' }}>Retry</button>
                </div>
              )}

              {messages.map((msg, i) => (
                <div key={msg.id || i} style={{ animation: 'fadeIn 0.25s ease' }}>
                  <Message msg={msg} onFeedback={submitFeedback} />
                </div>
              ))}

              {/* Typing indicator */}
              {isLoading && (
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, marginBottom: 16 }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #0ea5e9, #6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700, color: '#fff', flexShrink: 0 }}>H</div>
                  <div style={{ background: '#1e293b', borderRadius: '4px 18px 18px 18px' }}>
                    <TypingDots />
                  </div>
                </div>
              )}

              {/* Quick questions */}
              {showQuickQ && messages.length <= 1 && !isLoading && (
                <div style={{ marginBottom: 20 }}>
                  <p style={{ fontSize: 12, color: '#475569', marginBottom: 8 }}>Common questions:</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {QUICK_QUESTIONS.map(q => (
                      <button key={q} onClick={() => handleQuick(q)} style={{
                        background: 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.2)',
                        borderRadius: 10, padding: '9px 14px', textAlign: 'left',
                        color: '#94a3b8', fontSize: 13, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        transition: 'all 0.15s',
                      }}>
                        {q}
                        <ChevronRight size={13} style={{ flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input area */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid #0f172a',
              background: 'rgba(7,13,26,0.8)',
              backdropFilter: 'blur(12px)',
            }}>
              {!isEscalated ? (
                <>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={input}
                      onChange={e => setInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                      placeholder="Ask about appointments, billing, medications..."
                      disabled={!sessionId || isLoading}
                      style={{
                        flex: 1, background: '#0f172a', border: '1px solid #1e293b',
                        borderRadius: 12, padding: '12px 16px', color: '#f1f5f9',
                        fontSize: 14, outline: 'none', resize: 'none',
                        maxHeight: 120, lineHeight: 1.5,
                        transition: 'border-color 0.2s',
                      }}
                      onFocus={e => e.target.style.borderColor = '#0ea5e9'}
                      onBlur={e => e.target.style.borderColor = '#1e293b'}
                    />
                    <button onClick={handleSend} disabled={!input.trim() || isLoading || !sessionId} style={{
                      width: 44, height: 44, borderRadius: 12, flexShrink: 0,
                      background: input.trim() && !isLoading
                        ? 'linear-gradient(135deg, #0ea5e9, #6366f1)'
                        : '#1e293b',
                      border: 'none', cursor: input.trim() && !isLoading ? 'pointer' : 'not-allowed',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'all 0.2s',
                    }}>
                      <Send size={16} color={input.trim() && !isLoading ? '#fff' : '#475569'} />
                    </button>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                    <span style={{ fontSize: 11, color: '#334155' }}>Enter to send · Shift+Enter for new line</span>
                    <button onClick={escalate} style={{ background: 'none', border: 'none', color: '#475569', fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Phone size={11} /> Speak to staff
                    </button>
                  </div>
                </>
              ) : (
                <div style={{ textAlign: 'center', padding: '8px 0', color: '#64748b', fontSize: 13 }}>
                  A staff member will be with you shortly. <button onClick={reset} style={{ background: 'none', border: 'none', color: '#0ea5e9', cursor: 'pointer', fontSize: 13 }}>Start new chat</button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Admin view */}
        {view === 'admin' && (
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <AdminPanel />
          </div>
        )}
      </div>
    </div>
  );
}

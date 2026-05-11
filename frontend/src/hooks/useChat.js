import { useState, useCallback, useRef } from 'react';
import { api } from '../utils/api';

export function useChat() {
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState(null);
  const [isEscalated, setIsEscalated] = useState(false);
  const abortRef = useRef(null);

  const startSession = useCallback(async () => {
    setIsStarting(true);
    setError(null);
    try {
      const data = await api.startSession();
      setSessionId(data.sessionId);
      setMessages([{
        id: 'greeting',
        role: 'assistant',
        content: data.greeting,
        source: 'system',
        timestamp: new Date(),
      }]);
    } catch (err) {
      setError('Could not connect to the assistant. Please try again.');
    } finally {
      setIsStarting(false);
    }
  }, []);

  const sendMessage = useCallback(async (text) => {
    if (!sessionId || isLoading || !text.trim()) return;

    const userMsg = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: text.trim(),
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);
    setError(null);

    try {
      const data = await api.sendMessage(sessionId, text.trim());
      const botMsg = {
        id: data.messageId,
        role: 'assistant',
        content: data.answer,
        source: data.source,
        confidence: data.confidence,
        category: data.category,
        relatedFaqs: data.relatedFaqs || [],
        timestamp: new Date(),
        feedback: null,
      };
      setMessages(prev => [...prev, botMsg]);
    } catch (err) {
      setMessages(prev => [...prev, {
        id: `err_${Date.now()}`,
        role: 'assistant',
        content: 'I\'m having trouble right now. Please try again or call our front desk.',
        source: 'error',
        timestamp: new Date(),
      }]);
    } finally {
      setIsLoading(false);
    }
  }, [sessionId, isLoading]);

  const submitFeedback = useCallback(async (messageId, rating) => {
    if (!sessionId) return;
    try {
      await api.submitFeedback(sessionId, messageId, rating);
      setMessages(prev => prev.map(m =>
        m.id === messageId ? { ...m, feedback: rating } : m
      ));
    } catch { /* silent fail */ }
  }, [sessionId]);

  const escalate = useCallback(async () => {
    if (!sessionId) return;
    try {
      await api.escalate(sessionId);
      setIsEscalated(true);
      setMessages(prev => [...prev, {
        id: `esc_${Date.now()}`,
        role: 'assistant',
        content: 'A staff member has been notified and will be with you shortly. Our office hours are Mon–Fri 8am–6pm. For emergencies, please call 911.',
        source: 'system',
        timestamp: new Date(),
      }]);
    } catch { /* silent */ }
  }, [sessionId]);

  const reset = useCallback(() => {
    setSessionId(null);
    setMessages([]);
    setIsLoading(false);
    setError(null);
    setIsEscalated(false);
  }, []);

  return {
    sessionId, messages, isLoading, isStarting, error, isEscalated,
    startSession, sendMessage, submitFeedback, escalate, reset,
  };
}

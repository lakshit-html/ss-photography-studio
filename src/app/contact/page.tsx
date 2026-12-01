'use client';

import React, { useState } from 'react';
import { Mail, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

export default function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit inquiry.');
      }
      setStatus({
        type: 'success',
        text: data.message || 'Your licensing inquiry has been recorded.',
      });
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch (err: any) {
      setStatus({
        type: 'error',
        text: err.message || 'Failed to send inquiry. Please check your input and try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-32 pb-20 max-w-3xl mx-auto w-full px-6">
        <div className="bg-[#181C26] border border-[#2B3142] rounded-3xl p-8 sm:p-10 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#C9A96E]">
              <Mail className="w-4 h-4" />
              <span>Studio Licensing &amp; Demo</span>
            </div>
            <h1 className="text-3xl font-serif font-bold text-[#F5F1E8]">
              Request a VowLens Studio License
            </h1>
            <p className="text-sm text-[#9CA3AF]">
              VowLens uses manual one-time software licensing without mandatory monthly subscriptions. Send your studio details below.
            </p>
          </div>

          {status && (
            <div
              role="status"
              className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
                status.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              {status.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0" />
              )}
              <span>{status.text}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="block text-xs text-[#9CA3AF] mb-1.5">
                  Your Name / Studio Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs text-[#9CA3AF] mb-1.5">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-phone" className="block text-xs text-[#9CA3AF] mb-1.5">
                Phone / WhatsApp (Optional)
              </label>
              <input
                id="contact-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              />
            </div>

            <div>
              <label htmlFor="contact-msg" className="block text-xs text-[#9CA3AF] mb-1.5">
                Message
              </label>
              <textarea
                id="contact-msg"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your camera workflow and license needs..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Inquiry'}</span>
            </button>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}

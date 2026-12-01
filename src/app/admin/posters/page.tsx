'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  QrCode,
  Download,
  ExternalLink,
  Copy,
  Check,
  Printer,
  RefreshCw,
  PauseCircle,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import VowLensLogo from '@/components/VowLensLogo';

interface EventItem {
  id: string;
  title: string;
  slug: string;
  eventDate: string;
  location?: string | null;
  status: string;
  isPublic: boolean;
  guestAccessPaused: boolean;
  qrCodeDataUrl?: string | null;
  guestUrl?: string;
}

export default function PostersStudioPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [theme, setTheme] = useState<'ivory' | 'midnight'>('ivory');
  const [headline, setHeadline] = useState('Scan to Find Your Wedding Photos');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/events');
      if (res.ok) {
        const list = (await res.json()) as EventItem[];
        setEvents(list);
        if (list.length > 0 && !selectedId) {
          setSelectedId(list[0].id);
        }
      }
    } catch (err) {
      console.error('Failed to load events for posters:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const activeEvent = events.find((e) => e.id === selectedId) || events[0] || null;
  const guestUrl = activeEvent
    ? activeEvent.guestUrl || `${typeof window !== 'undefined' ? window.location.origin : ''}/event/${activeEvent.slug}`
    : '';

  const copyGuestLink = async () => {
    if (!guestUrl) return;
    await navigator.clipboard.writeText(guestUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const togglePause = async () => {
    if (!activeEvent) return;
    setTogglingPause(true);
    try {
      const res = await fetch(`/api/events/${activeEvent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestAccessPaused: !activeEvent.guestAccessPaused }),
      });
      if (res.ok) {
        await loadEvents();
      }
    } finally {
      setTogglingPause(false);
    }
  };

  const qrQuery = new URLSearchParams({
    theme,
    headline,
  }).toString();

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#F5F1E8]">
            QR Codes &amp; Print Posters
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            Generate branded VowLens reception cards and test guest QR links before printing for tables or welcome easels.
          </p>
        </div>

        <button
          onClick={loadEvents}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs font-medium text-[#F5F1E8] hover:border-[#C9A96E]/60 flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 text-[#C9A96E] ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Events</span>
        </button>
      </div>

      {!activeEvent ? (
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-10 text-center space-y-4">
          <QrCode className="w-10 h-10 text-[#C9A96E] mx-auto" />
          <h2 className="text-xl font-serif font-semibold text-[#F5F1E8]">No Events Found</h2>
          <p className="text-sm text-[#9CA3AF]">
            Create a wedding event first to generate a guest QR poster.
          </p>
          <Link
            href="/admin/events"
            className="inline-flex px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs"
          >
            Go to Events
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Controls */}
          <div className="lg:col-span-5 bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-5 print:hidden">
            <div>
              <label htmlFor="poster-event-select" className="block text-xs font-medium text-[#9CA3AF] mb-2">
                Select Wedding Event
              </label>
              <select
                id="poster-event-select"
                value={activeEvent.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              >
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({new Date(ev.eventDate).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="poster-headline" className="block text-xs font-medium text-[#9CA3AF] mb-2">
                Poster Callout Headline
              </label>
              <input
                id="poster-headline"
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                maxLength={70}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#10131C] border border-[#2B3142] text-sm text-[#F5F1E8]"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-[#9CA3AF] mb-2">Card Theme</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTheme('ivory')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    theme === 'ivory'
                      ? 'bg-[#F5F1E8] text-[#10131C] border-[#C9A96E]'
                      : 'bg-[#10131C] text-[#9CA3AF] border-[#2B3142]'
                  }`}
                >
                  Warm Ivory Print
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('midnight')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-medium transition-colors ${
                    theme === 'midnight'
                      ? 'bg-[#C9A96E] text-[#10131C] border-[#C9A96E]'
                      : 'bg-[#10131C] text-[#9CA3AF] border-[#2B3142]'
                  }`}
                >
                  Midnight Navy Display
                </button>
              </div>
            </div>

            {/* Guest Link & Access */}
            <div className="p-4 rounded-xl bg-[#10131C] border border-[#2B3142] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9CA3AF]">Guest Gallery URL</span>
                <span
                  className={
                    activeEvent.guestAccessPaused ? 'text-amber-300 font-medium' : 'text-emerald-400 font-medium'
                  }
                >
                  {activeEvent.guestAccessPaused ? 'Paused' : 'Active'}
                </span>
              </div>
              <p className="text-xs font-mono text-[#F5F1E8] break-all">{guestUrl}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={copyGuestLink}
                  className="px-3 py-2 rounded-lg bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8] flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-[#C9A96E]" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
                <Link
                  href={`/event/${activeEvent.slug}`}
                  target="_blank"
                  className="px-3 py-2 rounded-lg bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8] flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#C9A96E]" />
                  <span>Test Guest Link</span>
                </Link>
                <button
                  type="button"
                  onClick={togglePause}
                  disabled={togglingPause}
                  className="px-3 py-2 rounded-lg bg-[#181C26] border border-[#2B3142] hover:border-amber-400/50 text-xs text-[#F5F1E8] flex items-center gap-1.5"
                >
                  {activeEvent.guestAccessPaused ? (
                    <>
                      <PlayCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Resume Access</span>
                    </>
                  ) : (
                    <>
                      <PauseCircle className="w-3.5 h-3.5 text-amber-300" />
                      <span>Pause Access</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Downloads */}
            <div className="space-y-2.5 pt-2">
              <a
                href={`/api/events/${activeEvent.id}/qr?format=poster&${qrQuery}`}
                className="w-full py-3 px-4 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download Printable Vector Poster (SVG)</span>
              </a>
              <div className="grid grid-cols-3 gap-2">
                <a
                  href={`/api/events/${activeEvent.id}/qr?format=png`}
                  className="py-2.5 px-3 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-center text-[#F5F1E8]"
                >
                  QR PNG
                </a>
                <a
                  href={`/api/events/${activeEvent.id}/qr?format=svg`}
                  className="py-2.5 px-3 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-center text-[#F5F1E8]"
                >
                  QR SVG
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="py-2.5 px-3 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8] flex items-center justify-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5 text-[#C9A96E]" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Branded Poster Preview */}
          <div className="lg:col-span-7 flex justify-center">
            <div
              className={`w-full max-w-md rounded-3xl p-8 sm:p-10 shadow-2xl border-2 text-center space-y-6 transition-colors ${
                theme === 'ivory'
                  ? 'bg-[#F5F1E8] text-[#10131C] border-[#C9A96E]'
                  : 'bg-[#10131C] text-[#F5F1E8] border-[#C9A96E]/60'
              }`}
            >
              <div className="flex justify-center">
                <VowLensLogo theme={theme === 'ivory' ? 'light' : 'dark'} size="md" />
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#C9A96E]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Private Guest Discovery</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif font-bold leading-tight">
                  {activeEvent.title}
                </h2>
                <p className={`text-xs ${theme === 'ivory' ? 'text-[#4B5563]' : 'text-[#9CA3AF]'}`}>
                  {new Date(activeEvent.eventDate).toLocaleDateString('en-US', {
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}{' '}
                  &bull; {activeEvent.location || 'Wedding Celebration'}
                </p>
              </div>

              <div className="inline-block p-4 rounded-2xl bg-white border border-[#C9A96E]/40 shadow-md">
                <img
                  src={`/api/events/${activeEvent.id}/qr?format=png`}
                  alt={`QR Code for ${activeEvent.title}`}
                  className="w-48 h-48 mx-auto"
                />
              </div>

              <div className="space-y-1.5">
                <p className="font-serif font-semibold text-base">{headline}</p>
                <p className={`text-xs ${theme === 'ivory' ? 'text-[#4B5563]' : 'text-[#9CA3AF]'}`}>
                  Open your phone camera, scan this code, take a quick selfie, and unlock your moments instantly.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

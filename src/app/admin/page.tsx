'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Image as ImageIcon,
  HardDrive,
  Sparkles,
  Plus,
  RefreshCw,
  CheckCircle2,
  Cpu,
  Upload,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  KeyRound,
} from 'lucide-react';

export default function StudioDashboardPage() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchStats = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/stats');
      if (!res.ok) throw new Error('Unable to load studio overview.');
      const data = await res.json();
      setStats(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const totalEvents = stats?.events?.total ?? 0;
  const activeEvents = stats?.events?.active ?? 0;
  const totalPhotos = stats?.photos?.total ?? 0;
  const facesIndexed = stats?.photos?.facesIndexed ?? 0;
  const pendingProc = stats?.queues?.pendingProcessing ?? 0;
  const activeProc = stats?.queues?.activeProcessing ?? 0;
  const failedProc = stats?.queues?.failedProcessing ?? 0;
  const pendingUploads = stats?.queues?.pendingUploads ?? 0;

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto w-full space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B3142] pb-6">
        <div>
          <p className="text-xs text-[#C9A96E] font-medium">
            {stats?.studioName || 'VowLens Studio'} • v{stats?.softwareVersion || '1.0.0'}
          </p>
          <h1 className="font-serif text-3xl font-bold text-[#F5F1E8] mt-1">
            Studio Dashboard
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchStats}
            aria-label="Refresh dashboard metrics"
            className="p-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-[#9CA3AF] hover:text-[#F5F1E8] transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <Link
            href="/admin/events"
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs hover:bg-[#D8BC87] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Event</span>
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary Metrics Grid (Real DB Data Only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142] space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Events</span>
            <Calendar className="w-4 h-4 text-[#C9A96E]" />
          </div>
          <p className="text-3xl font-bold text-[#F5F1E8] tabular-nums">{totalEvents}</p>
          <p className="text-xs text-[#9CA3AF]">{activeEvents} active guest galleries</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142] space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Photos Indexed</span>
            <ImageIcon className="w-4 h-4 text-[#C9A96E]" />
          </div>
          <p className="text-3xl font-bold text-[#F5F1E8] tabular-nums">{totalPhotos}</p>
          <p className="text-xs text-[#9CA3AF]">{facesIndexed} face embeddings indexed</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142] space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Queues</span>
            <Cpu className="w-4 h-4 text-[#C9A96E]" />
          </div>
          <p className="text-3xl font-bold text-[#F5F1E8] tabular-nums">
            {pendingProc + activeProc}
          </p>
          <p className="text-xs text-[#9CA3AF]">
            Processing queue • {pendingUploads} Drive uploads • {failedProc} failed
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142] space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Storage Used</span>
            <HardDrive className="w-4 h-4 text-[#C9A96E]" />
          </div>
          <p className="text-3xl font-bold text-[#F5F1E8] tabular-nums">
            {stats?.storage?.usedMB ?? 0} MB
          </p>
          <p className="text-xs text-[#9CA3AF]">
            Drive: {stats?.drive?.connected ? stats.drive.accountEmail || 'Connected' : 'Local storage only'}
          </p>
        </div>
      </div>

      {/* Status Strip: Drive + License + Onboarding */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Link
          href="/admin/storage"
          className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/50 transition-colors flex items-center justify-between"
        >
          <div className="space-y-1">
            <p className="text-xs text-[#9CA3AF]">Google Drive Storage</p>
            <p className="text-sm font-semibold text-[#F5F1E8]">
              {stats?.drive?.connected ? 'Connected' : 'Not Connected'}
            </p>
            <p className="text-xs text-[#9CA3AF]">
              {stats?.drive?.accountEmail || 'Connect your studio Google Drive'}
            </p>
          </div>
          <HardDrive className={`w-5 h-5 ${stats?.drive?.connected ? 'text-[#C9A96E]' : 'text-[#9CA3AF]'}`} />
        </Link>

        <Link
          href="/admin/settings"
          className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/50 transition-colors flex items-center justify-between"
        >
          <div className="space-y-1">
            <p className="text-xs text-[#9CA3AF]">Software License</p>
            <p className="text-sm font-semibold text-[#F5F1E8]">
              {stats?.license?.licenseType || 'Unactivated'} ({stats?.license?.status || 'UNACTIVATED'})
            </p>
            <p className="text-xs text-[#9CA3AF]">Manage one-time or trial license key</p>
          </div>
          <KeyRound className="w-5 h-5 text-[#C9A96E]" />
        </Link>

        <Link
          href="/admin/onboarding"
          className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/50 transition-colors flex items-center justify-between"
        >
          <div className="space-y-1">
            <p className="text-xs text-[#9CA3AF]">Studio Setup</p>
            <p className="text-sm font-semibold text-[#F5F1E8]">
              {stats?.onboardingCompleted ? 'Onboarding Complete' : 'Setup In Progress'}
            </p>
            <p className="text-xs text-[#9CA3AF]">Run or review 8-step setup wizard</p>
          </div>
          <ShieldCheck className="w-5 h-5 text-[#B98591]" />
        </Link>
      </div>

      {/* Recent Events & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Events */}
        <div className="lg:col-span-5 rounded-2xl bg-[#181C26] border border-[#2B3142] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold text-[#F5F1E8]">Recent Events</h2>
            <Link href="/admin/events" className="text-xs text-[#C9A96E] hover:underline flex items-center gap-1">
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {stats?.events?.recent && stats.events.recent.length > 0 ? (
            <div className="space-y-3">
              {stats.events.recent.map((evt: any) => (
                <div
                  key={evt.id}
                  className="p-3.5 rounded-xl bg-[#10131C] border border-[#2B3142] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F5F1E8] truncate">{evt.title}</p>
                    <p className="text-xs text-[#9CA3AF]">
                      {evt.eventType} • {new Date(evt.eventDate).toLocaleDateString()} • {evt.photoCount} photos
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-[#181C26] border border-[#2B3142] text-[11px] font-medium text-[#C9A96E] shrink-0">
                    {evt.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center space-y-3 border border-dashed border-[#2B3142] rounded-xl">
              <Calendar className="w-7 h-7 text-[#9CA3AF] mx-auto" />
              <p className="text-xs text-[#9CA3AF]">No events created yet.</p>
              <Link
                href="/admin/events"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C9A96E] text-[#10131C] text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Event</span>
              </Link>
            </div>
          )}

          <div className="pt-2 grid grid-cols-2 gap-3">
            <Link
              href="/admin/photos"
              className="p-3 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/50 text-xs font-medium text-[#F5F1E8] flex items-center gap-2"
            >
              <Upload className="w-4 h-4 text-[#C9A96E]" />
              <span>Import Photos</span>
            </Link>
            <Link
              href="/admin/processing"
              className="p-3 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/50 text-xs font-medium text-[#F5F1E8] flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4 text-[#C9A96E]" />
              <span>Processing Queue</span>
            </Link>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-7 rounded-2xl bg-[#181C26] border border-[#2B3142] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold text-[#F5F1E8]">Recent Ingestion Activity</h2>
            <Link href="/admin/diagnostics" className="text-xs text-[#9CA3AF] hover:text-[#F5F1E8]">
              Diagnostics →
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2B3142] text-[#9CA3AF]">
                  <th className="py-2.5 px-2 font-medium">File</th>
                  <th className="py-2.5 px-2 font-medium">Event</th>
                  <th className="py-2.5 px-2 font-medium">Source</th>
                  <th className="py-2.5 px-2 font-medium">Status</th>
                  <th className="py-2.5 px-2 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B3142]/60">
                {stats?.recentIngestions && stats.recentIngestions.length > 0 ? (
                  stats.recentIngestions.map((log: any) => (
                    <tr key={log.id} className="text-[#F5F1E8]">
                      <td className="py-2.5 px-2 font-mono truncate max-w-[160px]">{log.filename}</td>
                      <td className="py-2.5 px-2 text-[#9CA3AF] truncate max-w-[140px]">
                        {log.event?.title || 'Event'}
                      </td>
                      <td className="py-2.5 px-2 text-[#9CA3AF]">{log.sourceDevice}</td>
                      <td className="py-2.5 px-2">
                        {log.status === 'SUCCESS' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Indexed</span>
                          </span>
                        ) : log.status === 'DUPLICATE' ? (
                          <span className="text-[#C9A96E]">Duplicate</span>
                        ) : (
                          <span className="text-red-300">Failed</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-[#9CA3AF]">
                        {new Date(log.createdAt).toLocaleTimeString()}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-[#9CA3AF]">
                      No activity recorded yet. Import photos or start camera watching to begin.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

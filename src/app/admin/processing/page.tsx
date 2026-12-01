'use client';

import React, { useEffect, useState } from 'react';
import {
  Cpu,
  Play,
  Pause,
  RotateCcw,
  Trash2,
  XCircle,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react';

export default function ProcessingDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = async () => {
    try {
      const res = await fetch('/api/processing');
      if (!res.ok) throw new Error('Unable to load processing queue');
      setData(await res.json());
      setError(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJobs();
    const timer = setInterval(loadJobs, 3000);
    return () => clearInterval(timer);
  }, []);

  const sendAction = async (action: string, jobId?: string) => {
    await fetch('/api/processing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, jobId }),
    });
    loadJobs();
  };

  const counts = data?.counts || { PENDING: 0, PROCESSING: 0, COMPLETED: 0, FAILED: 0 };
  const jobs = data?.jobs || [];
  const queuePaused = !!data?.queuePaused;

  return (
    <div className="p-6 sm:p-10 max-w-7xl mx-auto w-full space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2B3142] pb-6">
        <div>
          <p className="text-xs text-[#C9A96E] font-medium">Local AI & Upload Queue</p>
          <h1 className="font-serif text-3xl font-bold text-[#F5F1E8] mt-1">Processing Dashboard</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => sendAction(queuePaused ? 'RESUME_QUEUE' : 'PAUSE_QUEUE')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C9A96E] text-[#10131C] font-semibold text-xs"
          >
            {queuePaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            <span>{queuePaused ? 'Resume Queue' : 'Pause Queue'}</span>
          </button>

          <button
            onClick={() => sendAction('CLEAR_COMPLETED')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs text-[#F5F1E8]"
          >
            <Trash2 className="w-4 h-4 text-[#9CA3AF]" />
            <span>Clear Completed</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
          {error}
        </div>
      )}

      {/* Status Counters */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142]">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Pending</span>
            <Clock className="w-4 h-4 text-[#C9A96E]" />
          </div>
          <p className="text-2xl font-bold text-[#F5F1E8] mt-2 tabular-nums">{counts.PENDING}</p>
        </div>
        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142]">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Active</span>
            <Cpu className="w-4 h-4 text-[#C9A96E]" />
          </div>
          <p className="text-2xl font-bold text-[#C9A96E] mt-2 tabular-nums">{counts.PROCESSING}</p>
        </div>
        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142]">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Completed</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-300 mt-2 tabular-nums">{counts.COMPLETED}</p>
        </div>
        <div className="p-5 rounded-2xl bg-[#181C26] border border-[#2B3142]">
          <div className="flex justify-between text-xs text-[#9CA3AF]">
            <span>Failed</span>
            <AlertCircle className="w-4 h-4 text-red-400" />
          </div>
          <p className="text-2xl font-bold text-red-300 mt-2 tabular-nums">{counts.FAILED}</p>
        </div>
      </div>

      {/* Job Table */}
      <div className="rounded-2xl bg-[#181C26] border border-[#2B3142] overflow-hidden">
        {loading && jobs.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#9CA3AF] flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Loading processing queue...</span>
          </div>
        ) : jobs.length === 0 ? (
          <div className="p-12 text-center text-xs text-[#9CA3AF]">
            Processing queue is clear. Imported folders and watched camera files appear here with live stage progress.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#2B3142] text-[#9CA3AF] bg-[#10131C]/50">
                  <th className="py-3 px-4 font-medium">Filename</th>
                  <th className="py-3 px-4 font-medium">Stage</th>
                  <th className="py-3 px-4 font-medium">Progress</th>
                  <th className="py-3 px-4 font-medium">Status / Error</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B3142]/70">
                {jobs.map((job: any) => (
                  <tr key={job.id}>
                    <td className="py-3 px-4 font-mono text-[#F5F1E8]">{job.filename}</td>
                    <td className="py-3 px-4 text-[#9CA3AF]">{job.stage}</td>
                    <td className="py-3 px-4 w-36">
                      <div className="w-full bg-[#10131C] rounded-full h-1.5">
                        <div className="bg-[#C9A96E] h-1.5 rounded-full" style={{ width: `${job.progressPct || 0}%` }} />
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          job.status === 'COMPLETED'
                            ? 'text-emerald-300'
                            : job.status === 'FAILED'
                              ? 'text-red-300'
                              : 'text-[#C9A96E]'
                        }
                      >
                        {job.status}
                      </span>
                      {job.errorMessage && (
                        <p className="text-[11px] text-red-300 mt-0.5">{job.errorMessage}</p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {job.status === 'FAILED' && (
                        <button
                          onClick={() => sendAction('RETRY_JOB', job.id)}
                          aria-label={`Retry ${job.filename}`}
                          className="p-1.5 rounded bg-[#10131C] text-[#C9A96E] hover:text-[#F5F1E8]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {(job.status === 'PENDING' || job.status === 'PAUSED') && (
                        <button
                          onClick={() => sendAction('CANCEL_JOB', job.id)}
                          aria-label={`Cancel ${job.filename}`}
                          className="p-1.5 rounded bg-[#10131C] text-red-300"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

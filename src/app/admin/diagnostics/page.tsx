'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  Cpu,
  Cloud,
  Database,
  Download,
  RefreshCw,
  ShieldAlert,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

export default function DiagnosticsPage() {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exportedPath, setExportedPath] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/diagnostics');
      if (res.ok) {
        setReport(await res.json());
      }
    } catch (err) {
      console.error('Diagnostics load failed:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiagnostics();
  }, [loadDiagnostics]);

  const handleExportReport = async () => {
    if (!report) return;
    const jsonText = JSON.stringify(report, null, 2);

    if (window.vowlensDesktop?.exportDiagnostics) {
      const savedPath = await window.vowlensDesktop.exportDiagnostics(jsonText);
      if (savedPath) {
        setExportedPath(savedPath);
        return;
      }
    }

    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vowlens-diagnostics-${report.studioId || 'studio'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#F5F1E8]">
            Diagnostics &amp; Application Logs
          </h1>
          <p className="text-sm text-[#9CA3AF] mt-1">
            System health checks, ONNX Runtime status, Google Drive connectivity, and redacted studio audit trail.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={loadDiagnostics}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-[#181C26] border border-[#2B3142] text-xs font-medium text-[#F5F1E8] hover:border-[#C9A96E]/60 flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 text-[#C9A96E] ${loading ? 'animate-spin' : ''}`} />
            <span>Re-run Checks</span>
          </button>
          <button
            onClick={handleExportReport}
            disabled={!report}
            className="px-4 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export JSON Report</span>
          </button>
        </div>
      </div>

      {exportedPath && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          Diagnostic bundle saved to <code className="font-mono">{exportedPath}</code>
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
                <span>Local AI Engine</span>
                <Cpu className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold">
                {report.aiEngine?.yuNetLoaded || report.aiEngine?.sfaceLoaded ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">Models Ready</span>
                  </>
                ) : report.aiEngine?.error ? (
                  <>
                    <XCircle className="w-4 h-4 text-red-400" />
                    <span className="text-red-300">Error</span>
                  </>
                ) : (
                  <span className="text-[#F5F1E8]">ONNX Standby</span>
                )}
              </div>
              <p className="text-[11px] text-[#9CA3AF] truncate">
                {report.aiEngine?.error || report.aiEngine?.executionProvider || 'CPU Execution'}
              </p>
            </div>

            <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
                <span>Google Drive Sync</span>
                <Cloud className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <p
                className={`text-sm font-semibold ${
                  report.googleDrive?.connected ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {report.googleDrive?.connected ? 'Connected' : 'Local Fallback'}
              </p>
              <p className="text-[11px] text-[#9CA3AF] truncate">
                {report.googleDrive?.accountEmail || report.googleDrive?.error || 'Not linked'}
              </p>
            </div>

            <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
                <span>Studio Records</span>
                <Database className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <p className="text-sm font-semibold text-[#F5F1E8] tabular-nums">
                {report.databaseCounts?.events ?? 0} Events &bull; {report.databaseCounts?.photos ?? 0} Photos
              </p>
              <p className="text-[11px] text-[#9CA3AF] tabular-nums">
                {report.databaseCounts?.faceEmbeddings ?? 0} indexed 128D face descriptors
              </p>
            </div>

            <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
                <span>Memory Footprint</span>
                <Activity className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <p className="text-sm font-semibold text-[#F5F1E8] tabular-nums">
                {report.environment?.processRssMB} MB RSS
              </p>
              <p className="text-[11px] text-[#9CA3AF]">
                Heap: {report.environment?.processHeapUsedMB} MB &bull; {report.environment?.nodeVersion}
              </p>
            </div>
          </div>

          {/* Paths */}
          <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <p className="text-[#9CA3AF] mb-1">Studio Data Root</p>
              <p className="font-mono text-[#F5F1E8] break-all">{report.environment?.dataDir}</p>
            </div>
            <div>
              <p className="text-[#9CA3AF] mb-1">Diagnostics Logs Directory</p>
              <p className="font-mono text-[#F5F1E8] break-all">{report.environment?.logsDir}</p>
            </div>
            <div>
              <p className="text-[#9CA3AF] mb-1">Verified Backups Directory</p>
              <p className="font-mono text-[#F5F1E8] break-all">{report.environment?.backupsDir}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Redacted Application Logs */}
            <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-serif font-semibold text-[#F5F1E8]">Recent Application Logs</h2>
                <span className="text-[11px] text-[#9CA3AF]">Tokens/Secrets automatically redacted</span>
              </div>
              <div className="bg-[#10131C] border border-[#2B3142] rounded-xl p-3.5 max-h-80 overflow-y-auto font-mono text-[11px] text-[#D1D5DB] space-y-1">
                {(report.recentLogs?.length ? report.recentLogs : ['No diagnostic log entries recorded yet.']).map(
                  (line: string, i: number) => (
                    <div key={i} className="break-all leading-relaxed">
                      {line}
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Studio Audit Trail */}
            <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#C9A96E]" />
                <h2 className="text-base font-serif font-semibold text-[#F5F1E8]">Studio Security Audit Trail</h2>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {(report.recentAuditEvents?.length ? report.recentAuditEvents : []).map((ev: any) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl bg-[#10131C] border border-[#2B3142] text-xs flex items-start justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-[#F5F1E8]">{ev.action}</p>
                      <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                        {ev.actorEmail || 'system'} {ev.details ? `— ${ev.details}` : ''}
                      </p>
                    </div>
                    <span className="text-[10px] text-[#9CA3AF] shrink-0">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
                {!report.recentAuditEvents?.length && (
                  <p className="text-xs text-[#9CA3AF] py-4 text-center">No audit events recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

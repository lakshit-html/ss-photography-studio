'use client';

import React from 'react';
import Link from 'next/link';
import {
  HelpCircle,
  Cpu,
  Cloud,
  ShieldCheck,
  RefreshCw,
  FolderCheck,
  AlertTriangle,
  BookOpen,
} from 'lucide-react';

export default function HelpAndUpdatesPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-[#F5F1E8]">
          Updates, Documentation &amp; Support
        </h1>
        <p className="text-sm text-[#9CA3AF] mt-1">
          VowLens Studio v1.0.0 operating guide, update safety policy, and infrastructure transparency.
        </p>
      </div>

      {/* Version & Hardware Card */}
      <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1.5">
          <p className="text-xs text-[#9CA3AF] uppercase tracking-wider">Installed Software</p>
          <p className="text-xl font-serif font-bold text-[#F5F1E8]">VowLens Studio v1.0.0</p>
          <p className="text-xs text-[#C9A96E]">Windows Desktop + Guest Discovery Edition</p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-[#9CA3AF] uppercase tracking-wider">Target Workstation Profile</p>
          <p className="text-sm font-medium text-[#F5F1E8]">Windows 10 / 11 (x64)</p>
          <p className="text-xs text-[#9CA3AF]">Intel Core i3+ &bull; 8 GB RAM+ &bull; CPU ONNX Inference (No GPU required)</p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs text-[#9CA3AF] uppercase tracking-wider">Diagnostics &amp; Recovery</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              href="/admin/diagnostics"
              className="px-3.5 py-2 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8]"
            >
              Open Diagnostics
            </Link>
            <Link
              href="/admin/settings"
              className="px-3.5 py-2 rounded-xl bg-[#10131C] border border-[#2B3142] hover:border-[#C9A96E]/60 text-xs text-[#F5F1E8]"
            >
              License &amp; Backups
            </Link>
          </div>
        </div>
      </div>

      {/* Honest Cost / Quota / Connectivity Disclosures */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#C9A96E]">
            <Cloud className="w-5 h-5" />
            <h2 className="text-base font-serif font-semibold text-[#F5F1E8]">
              Google Drive &amp; Cloud Hosting Quotas
            </h2>
          </div>
          <ul className="space-y-2 text-xs text-[#9CA3AF] leading-relaxed list-disc pl-4">
            <li>
              <strong className="text-[#F5F1E8]">Google Drive Storage:</strong> Every studio connects its own Google account using <code className="text-[#F5F1E8]">drive.file</code> scope. Free consumer accounts include 15 GB total across Gmail, Photos, and Drive; large multi-wedding archives require Google Workspace or additional Drive storage paid by the studio.
            </li>
            <li>
              <strong className="text-[#F5F1E8]">OAuth Verification Limits:</strong> Unverified OAuth apps in Google Cloud &ldquo;Testing&rdquo; mode limit logins to explicitly listed test users (up to 100). Publishing an OAuth client with <code className="text-[#F5F1E8]">drive.file</code> requires Google verification for broad public onboarding.
            </li>
            <li>
              <strong className="text-[#F5F1E8]">Guest Online Reachability:</strong> If guest QR pages run purely on the studio Windows PC over Venue Wi-Fi, phones must be on the same Wi-Fi LAN. For public internet access at venues, pair VowLens with HTTPS tunneling (e.g., Cloudflare Tunnel) or host the metadata/guest endpoint separately.
            </li>
          </ul>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#C9A96E]">
            <RefreshCw className="w-5 h-5" />
            <h2 className="text-base font-serif font-semibold text-[#F5F1E8]">
              Manual &amp; Safe Application Updates
            </h2>
          </div>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            VowLens separates the signed Windows binary from your studio data directory (<code className="text-[#F5F1E8]">%APPDATA%\VowLens Studio</code>). Installing a newer <strong className="text-[#F5F1E8]">VowLens Setup</strong> installer never deletes your events, SQLite database, original photos, embeddings, or encrypted OAuth tokens.
          </p>
          <ol className="space-y-1.5 text-xs text-[#9CA3AF] list-decimal pl-4">
            <li>Create a verified snapshot under <strong className="text-[#F5F1E8]">Settings &rarr; Backups</strong> before upgrading major versions.</li>
            <li>Pause any active Camera Folder Watch and wait for queued Drive uploads to finish.</li>
            <li>Run the newer <code className="text-[#F5F1E8]">VowLens Setup</code> installer to upgrade binaries in place.</li>
          </ol>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#C9A96E]">
            <ShieldCheck className="w-5 h-5" />
            <h2 className="text-base font-serif font-semibold text-[#F5F1E8]">
              Biometric Privacy &amp; Guest Removal
            </h2>
          </div>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            Guest selfies uploaded during discovery are processed strictly in volatile server RAM for embedding extraction and discarded immediately after matching — they are never saved to disk, gallery logs, or Google Drive.
          </p>
          <p className="text-xs text-[#9CA3AF] leading-relaxed">
            If a couple requests gallery removal or guest privacy, use <strong className="text-[#F5F1E8]">Events &rarr; Pause Access / Archive / Delete Event</strong> or delete individual photos under <strong className="text-[#F5F1E8]">Photos</strong>, which removes local previews and cascade-deletes linked face descriptors.
          </p>
        </div>

        <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-3">
          <div className="flex items-center gap-2.5 text-[#C9A96E]">
            <AlertTriangle className="w-5 h-5" />
            <h2 className="text-base font-serif font-semibold text-[#F5F1E8]">
              Quick Troubleshooting Checklist
            </h2>
          </div>
          <ul className="space-y-2 text-xs text-[#9CA3AF] list-disc pl-4">
            <li>
              <strong className="text-[#F5F1E8]">Guest phones cannot open QR link:</strong> Verify Venue Wi-Fi IP or Tunnel URL under <Link href="/admin/storage" className="text-[#C9A96E] hover:underline">Storage &amp; Drive</Link>, and confirm Windows Firewall allows incoming TCP on the app port.
            </li>
            <li>
              <strong className="text-[#F5F1E8]">Selfie returns zero matches:</strong> Ensure the event actually has indexed faces (<Link href="/admin/events" className="text-[#C9A96E] hover:underline">Events</Link>), confirm good lighting, or test threshold calibration in Settings.
            </li>
            <li>
              <strong className="text-[#F5F1E8]">Need vendor support?</strong> Export your redacted JSON bundle from <Link href="/admin/diagnostics" className="text-[#C9A96E] hover:underline">Diagnostics</Link> before sharing logs.
            </li>
          </ul>
        </div>
      </div>

      <div className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#9CA3AF]">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#C9A96E]" />
          <span>Repository documentation guides are included under <code className="text-[#F5F1E8]">docs/</code> (Installation, Google Drive, Licensing, Privacy, Security, Troubleshooting).</span>
        </div>
        <div className="flex items-center gap-3">
          <FolderCheck className="w-4 h-4 text-emerald-400" />
          <Cpu className="w-4 h-4 text-[#C9A96E]" />
          <HelpCircle className="w-4 h-4 text-[#C9A96E]" />
        </div>
      </div>
    </div>
  );
}

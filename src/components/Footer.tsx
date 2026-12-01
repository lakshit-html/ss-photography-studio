import React from 'react';
import Link from 'next/link';
import { HardDrive, ShieldCheck, Cpu, QrCode } from 'lucide-react';
import VowLensLogo from './VowLensLogo';

export default function Footer() {
  return (
    <footer className="bg-[#10131C] text-[#9CA3AF] border-t border-[#2B3142] pt-16 pb-10 mt-auto">
      <div className="max-w-7xl mx-auto px-6 lg:px-10 grid grid-cols-1 md:grid-cols-4 gap-10 mb-12">
        <div className="space-y-4">
          <Link href="/" className="inline-block">
            <VowLensLogo theme="dark" size="sm" subtitle="Every moment. Every guest. Found." />
          </Link>
          <p className="text-xs leading-relaxed text-[#9CA3AF]">
            Desktop wedding photography workflow and private guest facial-search software.
            Local AI indexing on Windows PCs paired with each studio&apos;s own Google Drive.
          </p>
        </div>

        <div>
          <h3 className="font-serif text-sm text-[#F5F1E8] font-semibold mb-4">Platform</h3>
          <ul className="space-y-2.5 text-xs">
            <li>
              <Link href="/services" className="hover:text-[#F5F1E8] transition-colors">
                Desktop & Guest Workflow
              </Link>
            </li>
            <li>
              <Link href="/portfolio" className="hover:text-[#F5F1E8] transition-colors">
                Gallery Experience
              </Link>
            </li>
            <li>
              <Link href="/about" className="hover:text-[#F5F1E8] transition-colors">
                Privacy & Architecture
              </Link>
            </li>
            <li>
              <Link href="/contact" className="hover:text-[#F5F1E8] transition-colors">
                Licensing Inquiry
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-serif text-sm text-[#F5F1E8] font-semibold mb-4">Core Architecture</h3>
          <ul className="space-y-2.5 text-xs">
            <li className="flex items-center gap-2">
              <Cpu className="w-3.5 h-3.5 text-[#C9A96E] shrink-0" />
              <span>Local YuNet + SFace 128D CPU AI</span>
            </li>
            <li className="flex items-center gap-2">
              <HardDrive className="w-3.5 h-3.5 text-[#C9A96E] shrink-0" />
              <span>Studio-Owned Google Drive Sync</span>
            </li>
            <li className="flex items-center gap-2">
              <QrCode className="w-3.5 h-3.5 text-[#C9A96E] shrink-0" />
              <span>Event-Scoped QR Selfie Search</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#C9A96E] shrink-0" />
              <span>Multi-Studio Data Isolation</span>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-serif text-sm text-[#F5F1E8] font-semibold mb-4">Studio Access</h3>
          <div className="space-y-2.5 text-xs">
            <p className="text-[#9CA3AF]">
              Designed for Windows 10/11 studios (8 GB RAM+, Intel Core i3+) with one-time licensing.
            </p>
            <div className="pt-1 flex flex-wrap gap-2">
              <Link
                href="/admin/login"
                className="px-3.5 py-2 rounded-lg bg-[#181C26] border border-[#2B3142] text-[#F5F1E8] hover:border-[#C9A96E]/60 transition-colors"
              >
                Studio Console
              </Link>
              <Link
                href="/admin/register"
                className="px-3.5 py-2 rounded-lg bg-[#C9A96E] text-[#10131C] font-semibold hover:bg-[#D8BC87] transition-colors"
              >
                Create Studio
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 lg:px-10 pt-6 border-t border-[#2B3142]/70 flex flex-col sm:flex-row items-center justify-between text-[11px] text-[#9CA3AF]">
        <p>© {new Date().getFullYear()} VowLens Studio Software. All Rights Reserved.</p>
        <p className="mt-2 sm:mt-0">Local AI Face Recognition • Studio-Owned Google Drive</p>
      </div>
    </footer>
  );
}

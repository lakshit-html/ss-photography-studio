import React from 'react';
import Link from 'next/link';
import { QrCode, Smartphone, ShieldCheck, Download, Sparkles } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

export default function ShowcasePage() {
  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-32 pb-20 max-w-6xl mx-auto w-full px-6 lg:px-10 space-y-14">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A96E]">
            Guest &amp; Studio Experience
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif font-bold text-[#F5F1E8]">
            Designed for Elegance on Every Screen
          </h1>
          <p className="text-sm sm:text-base text-[#9CA3AF] leading-relaxed">
            From reception table QR posters to instant mobile selfie discovery and studio desktop monitoring, every touchpoint carries cohesive luxury typography and responsive clarity.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-[#181C26] border border-[#2B3142] rounded-3xl p-8 space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-[#C9A96E]/10 border border-[#C9A96E]/30 flex items-center justify-center text-[#C9A96E]">
              <Smartphone className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-serif font-semibold text-[#F5F1E8]">Mobile Guest Discovery</h2>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">
              Guests scan the wedding QR code with their Android or iPhone camera—no app download or login needed. After confirming the privacy notice, a quick selfie surfaces only the photographs they appear in.
            </p>
            <ul className="space-y-2 text-xs text-[#D1D5DB] pt-2">
              <li className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#C9A96E]" />
                <span>Selfies analyzed in memory and never stored</span>
              </li>
              <li className="flex items-center gap-2">
                <Download className="w-4 h-4 text-[#C9A96E]" />
                <span>Single-tap photo saves or batch ZIP album downloads</span>
              </li>
            </ul>
          </div>

          <div className="bg-[#181C26] border border-[#2B3142] rounded-3xl p-8 space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-[#C9A96E]/10 border border-[#C9A96E]/30 flex items-center justify-center text-[#C9A96E]">
              <QrCode className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-serif font-semibold text-[#F5F1E8]">Studio Print Posters &amp; Branding</h2>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">
              Generate high-resolution Warm Ivory or Midnight Navy vector posters stamped with your photography studio&apos;s own name and logo, plus customizable photo watermarks.
            </p>
            <div className="pt-3">
              <Link
                href="/admin/register"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-xs"
              >
                <Sparkles className="w-4 h-4" />
                <span>Try Studio Console</span>
              </Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}

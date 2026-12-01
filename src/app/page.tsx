import React from 'react';
import Link from 'next/link';
import {
  Camera,
  Cpu,
  HardDrive,
  QrCode,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  Laptop,
  Smartphone,
} from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-28">
        {/* Hero */}
        <section className="max-w-7xl mx-auto px-6 lg:px-10 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#181C26] border border-[#2B3142] text-xs font-medium text-[#C9A96E]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Windows Desktop Studio + Private Guest Discovery</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif font-bold tracking-tight leading-[1.08] text-[#F5F1E8]">
              Every moment.
              <br />
              <span className="text-[#C9A96E]">Every guest.</span> Found.
            </h1>

            <p className="text-base sm:text-lg text-[#9CA3AF] max-w-2xl leading-relaxed">
              VowLens empowers wedding photographers and studios to import camera shots, index faces locally on their Windows PC, archive originals to their own Google Drive, and deliver instant QR selfie galleries without paying recurring per-photo cloud fees.
            </p>

            <div className="flex flex-wrap gap-3.5 pt-2">
              <Link
                href="/admin/register"
                className="px-6 py-3.5 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-sm flex items-center gap-2 transition-colors"
              >
                <span>Launch VowLens Studio</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/admin/login"
                className="px-6 py-3.5 rounded-xl bg-[#181C26] border border-[#2B3142] hover:border-[#C9A96E]/60 text-[#F5F1E8] font-medium text-sm transition-colors"
              >
                Studio Sign In
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[#181C26] border border-[#2B3142] rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#2B3142] pb-4">
                <span className="text-xs font-medium text-[#C9A96E] uppercase tracking-widest">
                  Hybrid Studio Architecture
                </span>
                <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  CPU ONNX Ready
                </span>
              </div>

              <div className="space-y-4">
                {[
                  {
                    icon: Laptop,
                    title: '1. Local Windows Processing',
                    desc: 'YuNet face detection + SFace 128D embeddings run on Core i3+ / 8 GB RAM Windows PCs without GPUs.',
                  },
                  {
                    icon: HardDrive,
                    title: '2. Studio-Owned Google Drive',
                    desc: 'Resumable 2 MiB chunked sync directly into your own Drive folders using minimal drive.file access.',
                  },
                  {
                    icon: Smartphone,
                    title: '3. Zero-App Guest QR Search',
                    desc: 'Wedding guests scan a branded reception QR card, take a selfie, and download their memories.',
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.title}
                      className="p-4 rounded-2xl bg-[#10131C] border border-[#2B3142] flex items-start gap-3.5"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#C9A96E]/10 border border-[#C9A96E]/30 flex items-center justify-center text-[#C9A96E] shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="text-sm font-serif font-semibold text-[#F5F1E8]">{step.title}</h2>
                        <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">{step.desc}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Core Pillars */}
        <section className="border-t border-[#2B3142] bg-[#181C26]/40 py-20">
          <div className="max-w-7xl mx-auto px-6 lg:px-10 space-y-12">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-3xl font-serif font-bold text-[#F5F1E8]">
                Built for Real Wedding Studios
              </h2>
              <p className="text-sm text-[#9CA3AF]">
                One-time software licensing, studio data isolation, and predictable free-tier transparency.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: Camera,
                  title: 'Camera & Tether Watch',
                  body: 'Drop SD card exports or tethered Nikon/Canon shoots into a watched folder. Duplicate SHA-256 detection prevents double indexing.',
                },
                {
                  icon: Cpu,
                  title: 'Calibrated CPU AI',
                  body: 'Bounded ONNX workers protect 8 GB RAM laptops during busy reception coverage while delivering accurate selfie matching.',
                },
                {
                  icon: QrCode,
                  title: 'Print-Ready QR Posters',
                  body: 'Generate Warm Ivory or Midnight Navy vector posters and live-toggle guest access or watermark-only downloads anytime.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Biometric Privacy First',
                  body: 'Guest selfies are processed strictly in RAM and never saved to disk. Event access defaults to Search-Only privacy mode.',
                },
                {
                  icon: HardDrive,
                  title: 'Verified Studio Backups',
                  body: 'Create SHA-256 verified metadata snapshots before reindexing or software upgrades, keeping originals untouched.',
                },
                {
                  icon: Sparkles,
                  title: 'Offline-Ready Ed25519 License',
                  body: 'Activate once with a vendor-issued signed key. No mandatory monthly SaaS bill or central storage lock-in.',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-3"
                  >
                    <Icon className="w-5 h-5 text-[#C9A96E]" />
                    <h3 className="text-base font-serif font-semibold text-[#F5F1E8]">{card.title}</h3>
                    <p className="text-xs text-[#9CA3AF] leading-relaxed">{card.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

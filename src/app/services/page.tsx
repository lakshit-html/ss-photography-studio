import React from 'react';
import Link from 'next/link';
import { Camera, Cpu, Cloud, QrCode, ArrowRight } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

export default function WorkflowPage() {
  const steps = [
    {
      num: '01',
      icon: Camera,
      title: 'Camera & Folder Ingestion',
      desc: 'Connect tethered shooting software (Nikon NX Tether, digiCamControl, Lightroom) or import SD card folders directly into VowLens Studio.',
    },
    {
      num: '02',
      icon: Cpu,
      title: 'Local CPU Face Indexing',
      desc: 'Sharp normalizes orientation while YuNet detects faces and SFace extracts 128-dimensional descriptors locally on your Windows PC.',
    },
    {
      num: '03',
      icon: Cloud,
      title: 'Studio Google Drive Archival',
      desc: 'Originals and guest previews upload cleanly in 2 MiB resumable chunks directly to your studio Google Drive account.',
    },
    {
      num: '04',
      icon: QrCode,
      title: 'Instant Reception QR Delivery',
      desc: 'Print event QR posters so guests can scan, match a selfie in seconds, and download permitted memories.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-32 pb-20 max-w-6xl mx-auto w-full px-6 lg:px-10 space-y-12">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A96E]">
            Studio Workflow
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif font-bold text-[#F5F1E8]">
            From Camera Card to Guest Selfie in Four Steps
          </h1>
          <p className="text-sm sm:text-base text-[#9CA3AF]">
            Built around real wedding timelines—fast enough for live reception walls and reliable for post-wedding delivery.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.num}
                className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-7 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[#C9A96E]">{s.num}</span>
                  <Icon className="w-5 h-5 text-[#C9A96E]" />
                </div>
                <h2 className="text-xl font-serif font-semibold text-[#F5F1E8]">{s.title}</h2>
                <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed">{s.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="pt-2">
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C9A96E] hover:bg-[#D8BC87] text-[#10131C] font-semibold text-sm"
          >
            <span>Request Studio License Info</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}

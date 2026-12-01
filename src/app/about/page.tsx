import React from 'react';
import { ShieldCheck, Cpu, HardDrive, Lock } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';

export default function ArchitecturePage() {
  return (
    <div className="min-h-screen bg-[#10131C] text-[#F5F1E8] flex flex-col">
      <Navbar />

      <main className="flex-1 pt-32 pb-20 max-w-5xl mx-auto w-full px-6 lg:px-10 space-y-12">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#C9A96E]">
            Architecture &amp; Transparency
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif font-bold text-[#F5F1E8]">
            Studio-Owned Storage. Local AI. Honest Limits.
          </h1>
          <p className="text-sm sm:text-base text-[#9CA3AF] leading-relaxed">
            VowLens is engineered so independent photography studios keep control of client wedding archives without vendor cloud markups.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            {
              icon: Cpu,
              title: 'Hardware-Friendly CPU Inference',
              desc: 'Tested for Windows 10/11 laptops with Intel Core i3 processors and 8 GB RAM. Concurrency is bounded to prevent thermal throttling or out-of-memory crashes.',
            },
            {
              icon: HardDrive,
              title: 'Google Drive Storage & Quotas',
              desc: 'Each studio connects its own Google account via OAuth drive.file scope. Free 15 GB consumer accounts are suitable for trials; commercial weddings require sufficient Drive capacity provided by the studio.',
            },
            {
              icon: Lock,
              title: 'Zero Biometric Selfie Retention',
              desc: 'Guest selfies are evaluated in RAM against the active event descriptors and discarded immediately. Original wedding photos stay private behind authenticated studio/guest session tokens.',
            },
            {
              icon: ShieldCheck,
              title: 'Multi-Studio Isolation',
              desc: 'Every event, photograph, face descriptor, Google Drive token, and audit trail is strictly scoped to its owning studio ID.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-[#181C26] border border-[#2B3142] rounded-2xl p-6 space-y-2.5"
              >
                <Icon className="w-5 h-5 text-[#C9A96E]" />
                <h2 className="text-lg font-serif font-semibold text-[#F5F1E8]">{item.title}</h2>
                <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </main>

      <Footer />
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import VowLensLogo from './VowLensLogo';

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navLinks = [
    { label: 'Overview', href: '/' },
    { label: 'Workflow', href: '/services' },
    { label: 'Showcase', href: '/portfolio' },
    { label: 'Architecture', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ];

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-[#10131C]/95 backdrop-blur-md border-b border-[#2B3142] py-3.5 shadow-lg'
          : 'bg-gradient-to-b from-[#10131C]/90 via-[#10131C]/50 to-transparent py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 lg:px-10 flex items-center justify-between">
        <Link href="/" className="focus-visible:outline-none">
          <VowLensLogo theme="dark" size="sm" subtitle="Every moment. Every guest. Found." />
        </Link>

        <nav className="hidden md:flex items-center space-x-8" aria-label="Primary navigation">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`text-xs font-medium tracking-wider transition-colors py-1 relative ${
                  isActive ? 'text-[#C9A96E]' : 'text-[#9CA3AF] hover:text-[#F5F1E8]'
                }`}
              >
                {link.label}
                {isActive && (
                  <span className="absolute bottom-0 left-0 w-full h-[1.5px] bg-[#C9A96E]" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center space-x-3">
          <Link
            href="/admin/login"
            className="text-xs font-medium px-4 py-2 rounded-lg text-[#F5F1E8] border border-[#2B3142] hover:border-[#C9A96E]/60 transition-colors"
          >
            Studio Sign In
          </Link>
          <Link
            href="/admin/register"
            className="text-xs font-semibold px-5 py-2.5 rounded-lg bg-[#C9A96E] text-[#10131C] hover:bg-[#D8BC87] transition-colors shadow-sm"
          >
            Launch Studio
          </Link>
        </div>

        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2 rounded-lg text-[#F5F1E8] hover:bg-[#181C26]"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden bg-[#181C26] text-[#F5F1E8] border-b border-[#2B3142] px-6 py-6 flex flex-col space-y-4 shadow-2xl">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="text-sm font-medium text-[#F5F1E8] hover:text-[#C9A96E] py-1"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-4 border-t border-[#2B3142] flex flex-col gap-3">
            <Link
              href="/admin/login"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full py-3 rounded-lg border border-[#2B3142] text-center text-xs font-semibold text-[#F5F1E8]"
            >
              Studio Sign In
            </Link>
            <Link
              href="/admin/register"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full py-3 rounded-lg bg-[#C9A96E] text-center text-xs font-semibold text-[#10131C]"
            >
              Launch Studio
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

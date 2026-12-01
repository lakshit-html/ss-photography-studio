import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VowLens — Every moment. Every guest. Found.',
  description:
    'Professional wedding photography management, studio-owned Google Drive archive, and private AI facial-search guest gallery software.',
  icons: {
    icon: '/favicon.ico',
    apple: '/brand/vowlens-icon-256.png',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased min-h-screen flex flex-col bg-[#10131C] text-[#F5F1E8] selection:bg-[#C9A96E]/30 selection:text-[#F5F1E8]">
        {children}
      </body>
    </html>
  );
}

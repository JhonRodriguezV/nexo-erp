import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  applicationName: 'NEXO ERP',
  title: 'NEXO ERP | Del diseño a la entrega',
  description: 'Control integral de proyectos, investigaciones, emisiones de ingeniería y fabricación de prototipado.',
  openGraph: {
    title: 'NEXO ERP | Del diseño a la entrega',
    description: 'Controla investigaciones, responsables, tiempos y fabricación de prototipado con verificación coordinada.',
    type: 'website',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'NEXO ERP — Del diseño a la entrega, todo bajo control.' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NEXO ERP | Del diseño a la entrega',
    description: 'Controla investigaciones, responsables, tiempos y fabricación de prototipado con verificación coordinada.',
    images: ['/og.png'],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}

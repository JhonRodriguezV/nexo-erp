import type { Metadata } from 'next';
import { GeistMono } from 'geist/font/mono';
import { GeistSans } from 'geist/font/sans';
import './globals.css';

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
        className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}

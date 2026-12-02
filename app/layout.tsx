import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const lilita = localFont({ src: './fonts/LilitaOne-Regular.ttf', variable: '--font-lilita', display: 'swap', weight: '400' });
const fredoka = localFont({ src: './fonts/Fredoka-VF.ttf', variable: '--font-fredoka', display: 'swap', weight: '300 700' });
const unbounded = localFont({ src: './fonts/Unbounded-VF.ttf', variable: '--font-unbounded', display: 'swap', weight: '200 900', preload: false });
const figtree = localFont({ src: './fonts/Figtree-VF.ttf', variable: '--font-figtree', display: 'swap', weight: '300 900', preload: false });

const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://tinytraditions.netlify.app';

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: 'Tiny Traditions LIVE · Party games that host themselves', template: '%s · tiny traditions LIVE' },
  description: 'Print it. Scan it. The TV does the rest. Animated, host-on-the-TV versions of Tiny Traditions party games, with phones as controllers. No app, no sign-up.',
  applicationName: 'tiny traditions LIVE',
  appleWebApp: { capable: true, title: 'tiny traditions', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon.svg', apple: '/brand/shop_icon_500x500.png' },
  openGraph: { title: 'Tiny Traditions LIVE', description: 'Party games that host themselves.', images: ['/brand/logo_lockup.png'], type: 'website' },
};

export const viewport: Viewport = {
  themeColor: '#151C45',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${lilita.variable} ${fredoka.variable} ${unbounded.variable} ${figtree.variable}`}>
      <body>{children}</body>
    </html>
  );
}

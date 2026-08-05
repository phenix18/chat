import './globals.css';

export const metadata = {
  title: 'SecureShare — Partage de fichiers protégé par PIN',
  description: 'Envoie des fichiers (Word, PDF, image, audio, vidéo) protégés par un code PIN à un destinataire approuvé.',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'SecureShare' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#1c1c1e',
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}

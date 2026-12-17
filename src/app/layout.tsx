import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Freight Desk · G.S. Transport',
  description: 'Money Receipt cum Freight Bill & dispatch register for G.S. Transport, Sivakasi.'
};

export const viewport: Viewport = {
  themeColor: '#132e3e'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN">
      <head>
        <link rel="stylesheet" href="/css/style.css" />
        <link rel="stylesheet" href="/css/invoice.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}

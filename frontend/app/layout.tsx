import "./globals.css";

export const metadata = {
  title: "DataPilot — Natural language → SQL",
  description:
    "Ask questions in plain English, get auditable SQL plus results, powered by a self-correcting agent loop.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

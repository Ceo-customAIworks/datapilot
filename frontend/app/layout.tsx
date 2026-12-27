import "./globals.css";

export const metadata = {
  title: "DataPilot — Natural language → SQL",
  description:
    "Ask questions in plain English, get auditable SQL plus results, powered by a self-correcting agent loop.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}

import "./globals.css";

export const metadata = {
  title: "Hotel Nusantara",
  description: "Aplikasi pemesanan dan pengelolaan kamar hotel",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>
        <div className="appContainer">{children}</div>
      </body>
    </html>
  );
}

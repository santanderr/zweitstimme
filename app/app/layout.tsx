import "lenis/dist/lenis.css";
import "./fonts/Switzer/switzer.css";
import "./unified/styles.css";

import type { Metadata } from "next";
import { Navbar } from "./components/navbar";
import SmoothScroll from "./components/SmoothScrollProvider";

export const metadata: Metadata = {
  title: "Zweitstimme",
  description: "Bundestagswahlen und Parteien in Deutschland",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" data-theme="light">
      <body>
        <SmoothScroll>
          <Navbar />
          {children}
        </SmoothScroll>
      </body>
    </html>
  );
}

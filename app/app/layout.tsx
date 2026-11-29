import "@mantine/core/styles.css";
import "./fonts/Switzer/switzer.css";
import "./unified/styles.css";

import {
  ColorSchemeScript,
  createTheme,
  MantineProvider,
  mantineHtmlProps,
  type MantineColorsTuple,
} from "@mantine/core";
import type { Metadata } from "next";
import { Navbar } from "./components/navbar";

// Mantine 10-shade tuple from a semantic triplet: fg at 0, subtle background 1-4, solid 5-9.
const tints = (bg: string, fg: string, solid: string): MantineColorsTuple => [
  fg, bg, bg, bg, bg, solid, solid, solid, solid, solid,
];

const theme = createTheme({
  fontFamily: "var(--font-family)",
  primaryColor: "brand",
  // Mantine needs literal colours to compute contrast; 0-8 mirror the green
  // scale, 9 is the neutral dark used by light-variant buttons.
  autoContrast: true,
  // Matches --primary per scheme: green-700 in light, green-400 in dark.
  primaryShade: { light: 7, dark: 4 },
  colors: {
    brand: [
      "#eefaf3",
      "#d6f3e2",
      "#aee7c8",
      "#7ddaab",
      "#45cf8b",
      "#2fb874",
      "#259a60",
      "#1e7b4d",
      "#175d3b",
      "#111111",
    ],
    dark: [
      "var(--ink)",
      "var(--control-fg)",
      "var(--muted)",
      "var(--muted)",
      "var(--line)",
      "var(--control)",
      "var(--surface)",
      "var(--surface)",
      "var(--page)",
      "var(--page)",
    ],
    red: tints("var(--danger-bg)", "var(--danger-fg)", "var(--danger)"),
    yellow: tints("var(--warning-bg)", "var(--warning-fg)", "var(--warning)"),
    green: tints("var(--success-bg)", "var(--success-fg)", "var(--success)"),
    teal: tints("var(--success-bg)", "var(--success-fg)", "var(--success)"),
  },
  fontSizes: {
    xs: "var(--type-xs)",
    sm: "var(--type-sm)",
    md: "var(--type-md)",
    lg: "var(--type-lg)",
    xl: "var(--type-xl)",
  },
  fontWeights: {
    regular: "var(--weight-regular)",
    medium: "var(--weight-medium)",
    bold: "var(--weight-bold)",
  },
  spacing: {
    xs: "var(--space-2)",
    sm: "var(--space-3)",
    md: "var(--space-4)",
    lg: "var(--space-6)",
    xl: "var(--space-8)",
  },
  defaultRadius: 0,
  headings: {
    sizes: {
      h1: { fontSize: "var(--type-4xl)", lineHeight: "1.1" },
      h2: { fontSize: "var(--type-3xl)", lineHeight: "1.15" },
      h3: { fontSize: "var(--type-2xl)", lineHeight: "1.2" },
      h4: { fontSize: "var(--type-xl)", lineHeight: "1.3" },
      h5: { fontSize: "var(--type-lg)", lineHeight: "1.4" },
      h6: { fontSize: "var(--type-md)", lineHeight: "1.5" },
    },
  },
});

export const metadata: Metadata = {
  title: "Zweitstimme",
  description: "Bundestagswahlen und Parteien in Deutschland",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript defaultColorScheme="dark" />
      </head>
      <body>
        <MantineProvider theme={theme} defaultColorScheme="dark">
          <Navbar />
          {children}
        </MantineProvider>
      </body>
    </html>
  );
}

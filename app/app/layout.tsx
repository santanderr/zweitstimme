import "@mantine/core/styles.css";
import "./fonts/Public Sans/public-sans.css";
import "./unified/styles.css";

import {
  ColorSchemeScript,
  createTheme,
  MantineProvider,
  mantineHtmlProps,
  type MantineColorsTuple,
} from "@mantine/core";
import type { Metadata } from "next";

// Mantine 10-shade tuple from a semantic triplet: fg at 0, subtle background 1-4, solid 5-9.
const tints = (bg: string, fg: string, solid: string): MantineColorsTuple => [
  fg, bg, bg, bg, bg, solid, solid, solid, solid, solid,
];

const theme = createTheme({
  fontFamily: "var(--font-family)",
  primaryColor: "blue",
  primaryShade: 5,
  colors: {
    blue: [
      "var(--blue-50)",
      "var(--blue-100)",
      "var(--blue-200)",
      "var(--blue-300)",
      "var(--blue-400)",
      "var(--blue-500)",
      "var(--blue-600)",
      "var(--blue-700)",
      "var(--blue-800)",
      "var(--blue-950)",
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
  radius: {
    full: "var(--radius-full)",
  },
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
  components: {
    Button: { defaultProps: { radius: "full" } },
  },
});

export const metadata: Metadata = {
  title: "Deutschland: mapped.",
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
          {children}
        </MantineProvider>
      </body>
    </html>
  );
}

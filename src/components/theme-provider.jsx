"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import "@/lib/polyfills";

export function ThemeProvider({ children }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
    >
      {children}
    </NextThemesProvider>
  );
}


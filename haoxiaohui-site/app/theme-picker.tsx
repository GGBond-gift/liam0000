"use client";

import { useEffect, useState } from "react";

const themeOptions = [
  { value: "system", label: "跟随系统" },
  { value: "light", label: "明亮模式" },
  { value: "dark", label: "暗色模式" },
] as const;

type ThemeChoice = (typeof themeOptions)[number]["value"];

function resolveTheme(choice: ThemeChoice) {
  if (choice === "light" || choice === "dark") {
    return choice;
  }

  if (typeof window === "undefined") {
    return "light";
  }

  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function ThemePicker() {
  const [selectedTheme, setSelectedTheme] = useState<ThemeChoice>(() => {
    if (typeof window === "undefined" || typeof localStorage === "undefined") {
      return "system";
    }

    const storedTheme = localStorage.getItem("hxh-theme");
    if (storedTheme === "light" || storedTheme === "dark" || storedTheme === "system") {
      return storedTheme;
    }

    return "system";
  });

  useEffect(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("hxh-theme", selectedTheme);
    }

    document.documentElement.setAttribute("data-theme", resolveTheme(selectedTheme));
  }, [selectedTheme]);

  function chooseTheme(theme: ThemeChoice) {
    setSelectedTheme(theme);
  }

  return (
    <div className="themePicker" data-storage-key="hxh-theme">
      {themeOptions.map((option) => (
        <button
          aria-pressed={selectedTheme === option.value}
          key={option.value}
          onClick={() => chooseTheme(option.value)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

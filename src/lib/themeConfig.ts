export interface ThemeConfig {
  name: string;
  isLight: boolean;
  rootBg: string;
  secondaryBg: string;
  textColor: string;
  secondaryTextColor: string;
  textColorCode: string;
  secondaryTextColorCode: string;
  cardBg: string;
  cardBgCode: string;
  secondaryBgCode: string;
  cardBorder: string;
  cardBorderCode: string;
  accentColor: string; // Studio Indigo
  secondaryAccentColor: string; // same as the primary accent
  accentText: string;
  accentBg: string;
  inputBg: string;
  inputBorder: string;
  buttonBg: string;
  buttonText: string;
  secondaryButtonBg: string;
  secondaryButtonText: string;
  badgeBg: string;
  iconColor: string;
}

// Studio Indigo: one accent. The night shade is a little lighter so it stays visible on dark cards,
// while white button text keeps a 4.5:1 contrast on both.
export const getThemeConfig = (themeName?: string): ThemeConfig => {
  const isLight = themeName === "Day" || themeName === "Day Mode";
  const primaryColor = isLight ? "#4F46E5" : "#6062EC";
  const secondaryColor = primaryColor;

  if (isLight) {
    return {
      name: "Day Mode",
      isLight: true,
      rootBg: "bg-[#F7F8FA]",
      secondaryBg: "bg-[#F0F1F5]",
      textColor: "text-[#111827]",
      secondaryTextColor: "text-[#4B5563]",
      textColorCode: "#111827",
      secondaryTextColorCode: "#4B5563",
      cardBg: "#FFFFFF",
      cardBgCode: "#FFFFFF",
      secondaryBgCode: "#F0F1F5",
      cardBorder: "border-[#E2E5EB]",
      cardBorderCode: "#E2E5EB",
      accentColor: primaryColor,
      secondaryAccentColor: secondaryColor,
      accentText: "text-[#111827]",
      accentBg: `bg-[${primaryColor}] text-white`,
      inputBg: "#F0F1F5",
      inputBorder: "border-[#E2E5EB]",
      buttonBg: `bg-[${primaryColor}] text-white`,
      buttonText: "text-white",
      secondaryButtonBg: `bg-[#F0F1F5] text-[#111827] border border-[${secondaryColor}]/40`,
      secondaryButtonText: "text-[#111827]",
      badgeBg: "bg-[#F0F1F5] text-[#4B5563] border border-[#E2E5EB]",
      iconColor: primaryColor,
    };
  }

  return {
    name: "Night Mode",
    isLight: false,
    rootBg: "bg-[#0F1117]",
    secondaryBg: "bg-[#0B0D12]",
    textColor: "text-[#E6E8EE]",
    secondaryTextColor: "text-[#9AA3B2]",
    textColorCode: "#E6E8EE",
    secondaryTextColorCode: "#9AA3B2",
    cardBg: "#181B23",
    cardBgCode: "#181B23",
    secondaryBgCode: "#0B0D12",
    cardBorder: "border-transparent",
    cardBorderCode: "transparent",
    accentColor: primaryColor,
    secondaryAccentColor: secondaryColor,
    accentText: "text-white",
    accentBg: `bg-[${primaryColor}] text-white`,
    inputBg: "#11131A",
    inputBorder: "border-transparent",
    buttonBg: `bg-[${primaryColor}] text-white`,
    buttonText: "text-white",
    secondaryButtonBg: "bg-[#11131A] text-white border-transparent",
    secondaryButtonText: "text-white",
    badgeBg: "bg-[#11131A] text-[#9AA3B2] border-transparent",
    iconColor: primaryColor,
  };
};

export const NIGHT_THEME = getThemeConfig("Night");
export const DAY_THEME = getThemeConfig("Day");

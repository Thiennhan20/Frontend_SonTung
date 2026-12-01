export interface ThemePalette {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceBorder: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  navy: string;
  navyDark: string;
  navySoft: string;
  onNavy: string;
  onNavyMuted: string;
  onNavyOverlay: string;
  onSoftNavy: string;
  accent: string;
  slate: string;
  slateSoft: string;
  success: string;
  successText: string;
  successSoft: string;
  onSoftSuccess: string;
  warning: string;
  warningSoft: string;
  onSoftWarning: string;
  danger: string;
  dangerText: string;
  dangerSoft: string;
  onSoftDanger: string;
  info: string;
  infoSoft: string;
  tabBarBg: string;
  tabBarBorder: string;
  shadowColor: string;
}

export const PALETTES: Record<'light' | 'dark', ThemePalette> = {
  light: {
    background: '#F4F7FA',
    surface: '#FFFFFF',
    surfaceElevated: '#EAF0F6',
    surfaceBorder: '#D5E0EB',
    text: '#0E2238',
    textSecondary: '#536774', // Exact slate hue of .images/logo-2.png
    textMuted: '#647687',
    navy: '#0F3D6E',
    navyDark: '#0A2B4F',
    navySoft: '#E3EDF7',
    onNavy: '#FFFFFF',
    onNavyMuted: 'rgba(255, 255, 255, 0.84)',
    onNavyOverlay: 'rgba(255, 255, 255, 0.20)',
    onSoftNavy: '#0F3D6E',
    accent: '#0F3D6E',
    slate: '#536774',
    slateSoft: '#E8EEF3',
    success: '#15803D',
    successText: '#15803D',
    successSoft: '#DCFCE7',
    onSoftSuccess: '#15803D',
    warning: '#B45309',
    warningSoft: '#FEF3C7',
    onSoftWarning: '#B45309',
    danger: '#B91C1C',
    dangerText: '#B91C1C',
    dangerSoft: '#FEE2E2',
    onSoftDanger: '#B91C1C',
    info: '#0369A1',
    infoSoft: '#E0F2FE',
    tabBarBg: '#FFFFFF',
    tabBarBorder: '#D5E0EB',
    shadowColor: 'rgba(15, 61, 110, 0.08)',
  },
  dark: {
    background: '#222B3A', // Calm desaturated slate background
    surface: '#2B3749',
    surfaceElevated: '#364459',
    surfaceBorder: '#4F607A',
    text: '#F8FAFC',
    textSecondary: '#DCE6F2',
    textMuted: '#B4C6DA',
    navy: '#A2D8F5', // Soft pastel Sky Blue on calm dark slate
    navyDark: '#72C2EB',
    navySoft: '#304868',
    onNavy: '#0E2238', // Deep Navy ink over Sky Blue (10.48:1 contrast)
    onNavyMuted: 'rgba(14, 34, 56, 0.78)',
    onNavyOverlay: 'rgba(14, 34, 56, 0.14)',
    onSoftNavy: '#FFFFFF', // Crisp pure white on soft blue containers in dark mode
    accent: '#A2D8F5', // Soft sky-blue for borders, icons & unboxed accent labels
    slate: '#65778F',
    slateSoft: '#344156',
    success: '#15803D',
    successText: '#4ADE80',
    successSoft: '#264D3E',
    onSoftSuccess: '#FFFFFF',
    warning: '#FBBF24',
    warningSoft: '#523F24',
    onSoftWarning: '#FFFFFF',
    danger: '#DC2626',
    dangerText: '#FF8A8A',
    dangerSoft: '#5C313B',
    onSoftDanger: '#FFFFFF',
    info: '#A2D8F5',
    infoSoft: '#2D4B69',
    tabBarBg: '#263040',
    tabBarBorder: '#42526B',
    shadowColor: 'rgba(0, 0, 0, 0.24)',
  },
};

export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;


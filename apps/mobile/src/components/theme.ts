import { Platform, type ViewStyle } from 'react-native';

export const colors = {
  // Surfaces (Crisp White & Porcelain)
  canvas: '#F4F7FC',
  surface: '#FFFFFF',
  surfaceMuted: '#EFF4FB',
  surfaceTint: '#E6EEF9',

  // Brand Blues (Royal & Deep Navy — matched to logo)
  navy950: '#071020',
  navy900: '#0C172B',
  navy800: '#13274A',
  royal700: '#143A7B',
  royal600: '#1D4FA0',
  royal500: '#2A63BF',
  royal100: '#E3ECF9',
  royalBorder: '#C7D6EC',

  // Brand Golds (Brushed & Burnished Gold)
  gold600: '#9A6F14', // >= 4.5:1 on white
  gold500: '#C89B3C', // Accent trim / icons / dividers
  gold400: '#E5BC5B', // High contrast on navy900
  gold300: '#F2D58A',
  gold100: '#FBF3DE',
  goldBorder: '#E2C378',

  // Typography Ink
  inkPrimary: '#0A1D3F',
  inkSecondary: '#354A6B',
  inkMuted: '#5A6F8E',
  inkOnDark: '#FFFFFF',
  inkOnDarkMuted: '#C4D4EE',

  // Borders (WCAG 1.4.11 >= 3:1 for inputs)
  borderSubtle: '#DCE5F2',
  borderInput: '#7B92B2',
  borderFocus: '#143A7B',

  // Semantic Status (paired with icons/dots + labels)
  successBg: '#E6F4EE',
  successText: '#13613F',
  successDot: '#1B8758',
  successBorder: '#B3DFCA',

  warningBg: '#FBF3DE',
  warningText: '#7D5708',
  warningDot: '#C89B3C',
  warningBorder: '#E6C87E',

  dangerBg: '#FCECEE',
  dangerText: '#9E1C2F',
  dangerDot: '#C92A42',
  dangerBorder: '#F2BCC4',

  neutralBg: '#EDF1F7',
  neutralText: '#4A5C78',
  neutralDot: '#7A8CA8',
  neutralBorder: '#CBD5E3',
} as const;

export const shadows: Record<'card' | 'elevated', ViewStyle> = {
  card:
    Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0A1D3F',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.07,
        shadowRadius: 16,
      },
      android: {
        elevation: 3,
      },
      default: {
        shadowColor: '#0A1D3F',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.07,
        shadowRadius: 16,
      },
    }) ?? {},
  elevated:
    Platform.select<ViewStyle>({
      ios: {
        shadowColor: '#0A1D3F',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.14,
        shadowRadius: 24,
      },
      android: {
        elevation: 6,
      },
      default: {
        shadowColor: '#0A1D3F',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.14,
        shadowRadius: 24,
      },
    }) ?? {},
};

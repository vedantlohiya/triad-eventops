import {
  createContext,
  createElement,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'triad_eventops_theme_v1';

export function loadThemeMode(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage read issues
  }
  return 'light';
}

export function applyThemeClass(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', mode === 'dark');
}

export interface ChartThemeColors {
  isDark: boolean;
  gridStroke: string;
  axisStroke: string;
  tickFill: string;
  labelFill: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  cursorFill: string;
  sliceStroke: string;
  contingencyColor: string;
  categoryColors: string[];
  draft1Bar: string;
  finalBar: string;
  capBar: string;
  allocatedBar: string;
}

export function getChartTheme(isDark: boolean): ChartThemeColors {
  return isDark
    ? {
        isDark: true,
        gridStroke: '#1F2937',
        axisStroke: '#334155',
        tickFill: '#94A3B8',
        labelFill: '#CBD5E1',
        tooltipBg: '#0F172A',
        tooltipBorder: '#334155',
        tooltipText: '#F8FAFC',
        cursorFill: 'rgba(148, 163, 184, 0.08)',
        sliceStroke: '#111827',
        contingencyColor: '#64748B',
        categoryColors: ['#3B82F6', '#14B8A6', '#6366F1', '#F59E0B', '#8B5CF6', '#38BDF8', '#EC4899'],
        draft1Bar: '#475569',
        finalBar: '#3B82F6',
        capBar: '#334155',
        allocatedBar: '#3B82F6',
      }
    : {
        isDark: false,
        gridStroke: '#E5E7EB',
        axisStroke: '#E5E7EB',
        tickFill: '#6B7280',
        labelFill: '#374151',
        tooltipBg: '#FFFFFF',
        tooltipBorder: '#E5E7EB',
        tooltipText: '#111827',
        cursorFill: '#F9FAFB',
        sliceStroke: '#FFFFFF',
        contingencyColor: '#64748B',
        categoryColors: ['#2563EB', '#0D9488', '#4F46E5', '#D97706', '#7C3AED', '#0284C7', '#DB2777'],
        draft1Bar: '#94A3B8',
        finalBar: '#2563EB',
        capBar: '#CBD5E1',
        allocatedBar: '#2563EB',
      };
}

interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  chartTheme: ChartThemeColors;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  isDark: false,
  setTheme: () => undefined,
  toggleTheme: () => undefined,
  chartTheme: getChartTheme(false),
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const initial = loadThemeMode();
    applyThemeClass(initial);
    return initial;
  });

  useEffect(() => {
    applyThemeClass(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write issues
    }
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    setThemeState(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
      chartTheme: getChartTheme(theme === 'dark'),
    }),
    [theme, setTheme, toggleTheme]
  );

  return createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

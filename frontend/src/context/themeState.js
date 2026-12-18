import { createContext, useContext } from 'react'

export const ThemeContext = createContext(null)

// Read the active theme and its toggle action.
export function useTheme() {
  return useContext(ThemeContext)
}
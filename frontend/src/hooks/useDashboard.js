import { createContext, useContext } from 'react'

/** Staff info from /api/dashboard/me/: role, visible sections, allowed actions and content types. */
export const DashboardContext = createContext(null)
export const useDashboard = () => useContext(DashboardContext)

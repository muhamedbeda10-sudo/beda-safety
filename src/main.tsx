import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { AuthProvider } from './auth/AuthProvider'
import { keepSecondPress } from './lib/secondPress'
import { applyTheme, currentTheme } from './lib/theme'
import 'hadi-ui/fonts.css'
import './index.css'

// index.html already set the class before paint; this covers the case where
// that inline script was blocked, and keeps the meta colour in step
applyTheme(currentTheme())
keepSecondPress()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)

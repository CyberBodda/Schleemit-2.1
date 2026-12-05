import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, useLocation, type InitialEntry } from 'react-router'
import { AuthProvider } from '../auth/AuthProvider.tsx'
import { DimensionProvider } from '../dimension/DimensionProvider.tsx'

// Shows the current address on screen, so a test can check "we ended up on /login"
function LocationDisplay() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname}</div>
}

// Render a component inside everything the real app wraps it in: a fresh query cache,
// a router that starts at `route`, and the login provider.
export function renderApp(ui: ReactElement, { route = '/' }: { route?: InitialEntry } = {}) {
  // retry: false, or a test that expects a failure would wait through the retry first
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AuthProvider>
          <DimensionProvider>
            {ui}
            <LocationDisplay />
          </DimensionProvider>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

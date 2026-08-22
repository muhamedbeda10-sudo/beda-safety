import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { RequireAuth, RequireRole } from './auth/guards'
import { Spinner } from './components/ui'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { MorePage } from './pages/MorePage'
import { InspectionFormPage } from './pages/InspectionFormPage'
import { EquipmentListPage } from './pages/EquipmentListPage'
import { EquipmentDetailPage } from './pages/EquipmentDetailPage'
import { QrLabelPage } from './pages/QrLabelPage'
import { DailyReportPage } from './pages/DailyReportPage'
import { UsersPage } from './pages/admin/UsersPage'
import { HolidaysPage } from './pages/admin/HolidaysPage'

// the QR-scanner library is heavy — load it only when scanning
const ScanPage = lazy(() =>
  import('./pages/ScanPage').then((m) => ({ default: m.ScanPage })),
)

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/*"
          element={
            <RequireAuth>
              <AppShell>
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route
                    path="/more"
                    element={
                      <RequireRole roles={['admin']}>
                        <MorePage />
                      </RequireRole>
                    }
                  />

                  <Route
                    path="/scan"
                    element={
                      <RequireRole roles={['inspector', 'supervisor', 'admin']}>
                        <Suspense fallback={<Spinner />}>
                          <ScanPage />
                        </Suspense>
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/inspect/:equipmentId"
                    element={
                      <RequireRole roles={['inspector', 'supervisor', 'admin']}>
                        <InspectionFormPage />
                      </RequireRole>
                    }
                  />
                  <Route path="/equipment" element={<EquipmentListPage />} />
                  <Route path="/equipment/:id" element={<EquipmentDetailPage />} />
                  <Route
                    path="/equipment/:id/label"
                    element={
                      <RequireRole roles={['supervisor', 'admin']}>
                        <QrLabelPage />
                      </RequireRole>
                    }
                  />

                  <Route
                    path="/report"
                    element={
                      <RequireRole roles={['supervisor', 'admin']}>
                        <DailyReportPage />
                      </RequireRole>
                    }
                  />

                  <Route
                    path="/admin/users"
                    element={
                      <RequireRole roles={['admin']}>
                        <UsersPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/admin/holidays"
                    element={
                      <RequireRole roles={['admin']}>
                        <HolidaysPage />
                      </RequireRole>
                    }
                  />

                  <Route path="*" element={<DashboardPage />} />
                </Routes>
              </AppShell>
            </RequireAuth>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}

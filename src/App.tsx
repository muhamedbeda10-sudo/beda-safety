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
import { UpdatesPage } from './pages/admin/UpdatesPage'
import { RiskListPage } from './pages/risk/RiskListPage'
import { RiskAssessmentPage } from './pages/risk/RiskAssessmentPage'
import { RiskPrintPage } from './pages/risk/RiskPrintPage'
import { StoreShell } from './pages/ppe/StoreShell'
import { StockPage } from './pages/ppe/StockPage'
import { PpeItemsPage } from './pages/ppe/PpeItemsPage'
import { RequestsPage } from './pages/ppe/RequestsPage'
import { RequestFormPage } from './pages/ppe/RequestFormPage'
import { IssueSlipPage } from './pages/ppe/IssueSlipPage'
import { ReturnsPage } from './pages/ppe/ReturnsPage'
import { EmployeesPage } from './pages/ppe/EmployeesPage'
import { StoreReportPage } from './pages/ppe/StoreReportPage'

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

                  {/* risk assessments — everyone reads them, supervisors own them */}
                  <Route
                    path="/risk"
                    element={
                      <RequireRole roles={['inspector', 'supervisor', 'storekeeper', 'admin']}>
                        <RiskListPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/risk/:id"
                    element={
                      <RequireRole roles={['inspector', 'supervisor', 'storekeeper', 'admin']}>
                        <RiskAssessmentPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/risk/:id/print"
                    element={
                      <RequireRole roles={['inspector', 'supervisor', 'storekeeper', 'admin']}>
                        <RiskPrintPage />
                      </RequireRole>
                    }
                  />

                  {/* the store — administrators only */}
                  <Route
                    path="/store"
                    element={
                      <RequireRole roles={['admin']}>
                        <StoreShell>
                          <StockPage />
                        </StoreShell>
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/store/items"
                    element={
                      <RequireRole roles={['admin']}>
                        <StoreShell>
                          <PpeItemsPage />
                        </StoreShell>
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/store/employees"
                    element={
                      <RequireRole roles={['admin']}>
                        <StoreShell>
                          <EmployeesPage />
                        </StoreShell>
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/store/report"
                    element={
                      <RequireRole roles={['admin']}>
                        <StoreShell>
                          <StoreReportPage />
                        </StoreShell>
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/store/requests"
                    element={
                      <RequireRole roles={['admin']}>
                        <StoreShell>
                          <RequestsPage />
                        </StoreShell>
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/store/returns"
                    element={
                      <RequireRole roles={['admin']}>
                        <StoreShell>
                          <ReturnsPage />
                        </StoreShell>
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/store/requests/:id/form"
                    element={
                      <RequireRole roles={['admin']}>
                        <RequestFormPage />
                      </RequireRole>
                    }
                  />
                  <Route
                    path="/store/issues/:id/slip"
                    element={
                      <RequireRole roles={['admin']}>
                        <IssueSlipPage />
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
                    path="/admin/updates"
                    element={
                      <RequireRole roles={['admin']}>
                        <UpdatesPage />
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

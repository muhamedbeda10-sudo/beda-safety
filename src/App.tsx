import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { RequireAuth, RequireAdmin, RequirePermission } from './auth/guards'
import { Spinner } from './components/ui'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { MorePage } from './pages/MorePage'
import { GatePage } from './pages/GatePage'
import { InspectionFormPage } from './pages/InspectionFormPage'
import { EquipmentListPage } from './pages/EquipmentListPage'
import { EquipmentDetailPage } from './pages/EquipmentDetailPage'
import { QrLabelPage } from './pages/QrLabelPage'
import { QrSheetPage } from './pages/QrSheetPage'
import { DailyReportPage } from './pages/DailyReportPage'
import { BosWeeklyPage } from './pages/BosWeeklyPage'
import { UsersPage } from './pages/admin/UsersPage'
import { HolidaysPage } from './pages/admin/HolidaysPage'
import { UpdatesPage } from './pages/admin/UpdatesPage'
import { RiskListPage } from './pages/risk/RiskListPage'
import { RiskAssessmentPage } from './pages/risk/RiskAssessmentPage'
import { RiskPrintPage } from './pages/risk/RiskPrintPage'
import { ObservationListPage } from './pages/observations/ObservationListPage'
import { ObservationFormPage } from './pages/observations/ObservationFormPage'
import { ObservationReportPage } from './pages/observations/ObservationReportPage'
import { WasteShell } from './pages/waste/WasteShell'
import { PickupListPage } from './pages/waste/PickupListPage'
import { PickupFormPage } from './pages/waste/PickupFormPage'
import { WasteMonthlyPage } from './pages/waste/WasteMonthlyPage'
import { WasteCompaniesPage } from './pages/waste/WasteCompaniesPage'
import { WastePapersPage } from './pages/waste/WastePapersPage'
import { PermitListPage } from './pages/permits/PermitListPage'
import { PermitFormPage } from './pages/permits/PermitFormPage'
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

/** The inspection side is open to the people who walk it and the people who
 *  only read the reports, because the report is built from the same rows. */
const SEE_INSPECTIONS = ['inspections.view', 'reports.view'] as const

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
                      // each entry in it asks for its own permission
                      <MorePage />
                    }
                  />

                  <Route
                    path="/scan"
                    element={
                      <RequirePermission any={['inspections.submit']}>
                        <Suspense fallback={<Spinner />}>
                          <ScanPage />
                        </Suspense>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/gate/:code"
                    element={
                      <RequirePermission any={[...SEE_INSPECTIONS, 'inspections.submit', 'observations.view']}>
                        <GatePage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/inspect/:equipmentId"
                    element={
                      <RequirePermission any={['inspections.submit']}>
                        <InspectionFormPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/equipment"
                    element={
                      <RequirePermission any={[...SEE_INSPECTIONS]}>
                        <EquipmentListPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/equipment/:id"
                    element={
                      <RequirePermission any={[...SEE_INSPECTIONS]}>
                        <EquipmentDetailPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/equipment/labels"
                    element={
                      <RequirePermission any={['equipment.print_labels']}>
                        <QrSheetPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/equipment/:id/bos"
                    element={
                      <RequirePermission any={[...SEE_INSPECTIONS]}>
                        <BosWeeklyPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/equipment/:id/label"
                    element={
                      <RequirePermission any={['equipment.print_labels']}>
                        <QrLabelPage />
                      </RequirePermission>
                    }
                  />

                  <Route
                    path="/report"
                    element={
                      <RequirePermission any={['reports.view']}>
                        <DailyReportPage />
                      </RequirePermission>
                    }
                  />

                  {/* risk assessments */}
                  <Route
                    path="/risk"
                    element={
                      <RequirePermission any={['risk.view']}>
                        <RiskListPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/risk/:id"
                    element={
                      <RequirePermission any={['risk.view']}>
                        <RiskAssessmentPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/risk/:id/print"
                    element={
                      <RequirePermission any={['risk.view']}>
                        <RiskPrintPage />
                      </RequirePermission>
                    }
                  />

                  {/* HSE observations */}
                  <Route
                    path="/observations"
                    element={
                      <RequirePermission any={['observations.view']}>
                        <ObservationListPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/observations/new"
                    element={
                      <RequirePermission any={['observations.edit']}>
                        <ObservationFormPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/observations/:id"
                    element={
                      <RequirePermission any={['observations.view']}>
                        <ObservationReportPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/observations/:id/edit"
                    element={
                      <RequirePermission any={['observations.edit']}>
                        <ObservationFormPage key="edit" />
                      </RequirePermission>
                    }
                  />

                  {/* permit-to-work log */}
                  <Route
                    path="/permits"
                    element={
                      <RequirePermission any={['permits.view']}>
                        <PermitListPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/permits/new"
                    element={
                      <RequirePermission any={['permits.edit']}>
                        <PermitFormPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/permits/:id"
                    element={
                      <RequirePermission any={['permits.view']}>
                        <PermitFormPage key="view" />
                      </RequirePermission>
                    }
                  />

                  {/* waste that left the factories */}
                  <Route
                    path="/waste"
                    element={
                      <RequirePermission any={['waste.view']}>
                        <WasteShell>
                          <PickupListPage />
                        </WasteShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/waste/monthly"
                    element={
                      <RequirePermission any={['waste.view']}>
                        <WasteShell>
                          <WasteMonthlyPage />
                        </WasteShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/waste/companies"
                    element={
                      <RequirePermission any={['waste.view']}>
                        <WasteShell>
                          <WasteCompaniesPage />
                        </WasteShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/waste/papers"
                    element={
                      <RequirePermission any={['waste.docs']}>
                        <WasteShell>
                          <WastePapersPage />
                        </WasteShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/waste/new"
                    element={
                      <RequirePermission any={['waste.edit']}>
                        <PickupFormPage key="new" />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/waste/:id"
                    element={
                      <RequirePermission any={['waste.view']}>
                        <PickupFormPage key="view" />
                      </RequirePermission>
                    }
                  />

                  {/* the store */}
                  <Route
                    path="/store"
                    element={
                      <RequirePermission any={['store.view']}>
                        <StoreShell>
                          <StockPage />
                        </StoreShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/store/items"
                    element={
                      <RequirePermission any={['store.catalogue']}>
                        <StoreShell>
                          <PpeItemsPage />
                        </StoreShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/store/employees"
                    element={
                      <RequirePermission any={['store.employees']}>
                        <StoreShell>
                          <EmployeesPage />
                        </StoreShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/store/report"
                    element={
                      <RequirePermission any={['store.view']}>
                        <StoreShell>
                          <StoreReportPage />
                        </StoreShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/store/requests"
                    element={
                      <RequirePermission any={['store.view']}>
                        <StoreShell>
                          <RequestsPage />
                        </StoreShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/store/returns"
                    element={
                      <RequirePermission any={['store.returns']}>
                        <StoreShell>
                          <ReturnsPage />
                        </StoreShell>
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/store/requests/:id/form"
                    element={
                      <RequirePermission any={['store.view']}>
                        <RequestFormPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/store/issues/:id/slip"
                    element={
                      <RequirePermission any={['store.view']}>
                        <IssueSlipPage />
                      </RequirePermission>
                    }
                  />

                  {/* people and permissions — administrators only, never a grant */}
                  <Route
                    path="/admin/users"
                    element={
                      <RequireAdmin>
                        <UsersPage />
                      </RequireAdmin>
                    }
                  />
                  <Route
                    path="/admin/updates"
                    element={
                      <RequirePermission any={['updates.manage']}>
                        <UpdatesPage />
                      </RequirePermission>
                    }
                  />
                  <Route
                    path="/admin/holidays"
                    element={
                      <RequirePermission any={['holidays.manage']}>
                        <HolidaysPage />
                      </RequirePermission>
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

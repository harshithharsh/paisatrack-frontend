import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthGate } from '@/components/AuthGate';
import { DisplaySync } from '@/components/DisplaySync';
import { Layout } from '@/components/Layout';
import { BudgetPage } from '@/pages/BudgetPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { GoalsPage } from '@/pages/GoalsPage';
import { HoldingsPage } from '@/pages/HoldingsPage';
import { InvestmentsPage } from '@/pages/InvestmentsPage';
import { LiabilitiesPage } from '@/pages/LiabilitiesPage';
import { SettingsPage } from '@/pages/SettingsPage';

/** /connections?… → /settings?… (the Data connections tab is the default), keeping any sign-in result in the URL. */
function ConnectionsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/settings${search}`} replace />;
}

export default function App() {
  return (
    <AuthGate>
    <Layout>
      <DisplaySync />
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/investments" element={<InvestmentsPage />} />
        <Route path="/holdings" element={<HoldingsPage />} />
        <Route path="/liabilities" element={<LiabilitiesPage />} />
        <Route path="/budget" element={<BudgetPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        {/* Data connections now live under Settings; old links (and the INDmoney sign-in return) still work. */}
        <Route path="/connections" element={<ConnectionsRedirect />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<DashboardPage />} />
      </Routes>
    </Layout>
    </AuthGate>
  );
}

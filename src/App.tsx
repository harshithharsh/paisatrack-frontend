import { Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { ConnectionsPage } from '@/pages/ConnectionsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { GoalsPage } from '@/pages/GoalsPage';
import { HoldingsPage } from '@/pages/HoldingsPage';
import { InvestmentsPage } from '@/pages/InvestmentsPage';
import { LiabilitiesPage } from '@/pages/LiabilitiesPage';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/investments" element={<InvestmentsPage />} />
        <Route path="/holdings" element={<HoldingsPage />} />
        <Route path="/liabilities" element={<LiabilitiesPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/connections" element={<ConnectionsPage />} />
        <Route path="*" element={<DashboardPage />} />
      </Routes>
    </Layout>
  );
}

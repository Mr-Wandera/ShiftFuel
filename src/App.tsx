import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Shell } from './components/layout/Shell';
import { motion, AnimatePresence } from 'motion/react';

// Attendant Views
import { AttendantReconciliationView } from './components/attendant/AttendantReconciliationView';
import { AttendantMetersView } from './components/attendant/AttendantMetersView';
import { AttendantCollectionsView } from './components/attendant/AttendantCollectionsView';

// Supervisor Views
import { SupervisorShiftControlView } from './components/supervisor/SupervisorShiftControlView';
import { SupervisorPumpAssignmentsView } from './components/supervisor/SupervisorPumpAssignmentsView';
import { SupervisorReconciliationReviewView } from './components/supervisor/SupervisorReconciliationReviewView';
import { SupervisorCreditSalesView } from './components/supervisor/SupervisorCreditSalesView';
import { SupervisorExpensesView } from './components/supervisor/SupervisorExpensesView';
import { SupervisorShiftApprovalView } from './components/supervisor/SupervisorShiftApprovalView';

// Owner / Manager Views
import { OwnerDashboardOverviewView } from './components/owner/OwnerDashboardOverviewView';
import { OwnerFinancialReconciliationView } from './components/owner/OwnerFinancialReconciliationView';
import { OwnerTankInventoryView } from './components/owner/OwnerTankInventoryView';
import { OwnerPriceManagementView } from './components/owner/OwnerPriceManagementView';
import { StationConfigView } from './components/manager/StationConfigView';
import { OwnerAuditLogsView } from './components/owner/OwnerAuditLogsView';

function AppContent() {
  const { role } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('');

  // Default active tab per role
  useEffect(() => {
    if (!activeTab || activeTab === 'default') {
      if (role === 'ATTENDANT') setActiveTab('reconciliation');
      else if (role === 'SUPERVISOR') setActiveTab('reconciliation-review');
      else if (role === 'OWNER_MANAGER') setActiveTab('dashboard');
    }
  }, [role, activeTab]);

  const renderView = () => {
    // Attendant Views
    if (role === 'ATTENDANT') {
      switch (activeTab) {
        case 'reconciliation':
          return <AttendantReconciliationView />;
        case 'meter-readings':
          return <AttendantMetersView />;
        case 'collections':
          return <AttendantCollectionsView />;
        default:
          return <AttendantReconciliationView />;
      }
    }

    // Supervisor Views
    if (role === 'SUPERVISOR') {
      switch (activeTab) {
        case 'shift-control':
          return <SupervisorShiftControlView />;
        case 'pump-assignments':
          return <SupervisorPumpAssignmentsView />;
        case 'reconciliation-review':
          return <SupervisorReconciliationReviewView />;
        case 'credit-sales':
          return <SupervisorCreditSalesView />;
        case 'expenses':
          return <SupervisorExpensesView />;
        case 'shift-approval':
          return <SupervisorShiftApprovalView />;
        default:
          return <SupervisorReconciliationReviewView />;
      }
    }

    // Owner / Manager Views
    if (role === 'OWNER_MANAGER') {
      switch (activeTab) {
        case 'dashboard':
          return <OwnerDashboardOverviewView />;
        case 'financial-reconciliation':
          return <OwnerFinancialReconciliationView />;
        case 'tank-inventory':
          return <OwnerTankInventoryView />;
        case 'price-management':
          return <OwnerPriceManagementView />;
        case 'station-config':
          return <StationConfigView />;
        case 'audit-logs':
          return <OwnerAuditLogsView />;
        default:
          return <OwnerDashboardOverviewView />;
      }
    }

    return <OwnerDashboardOverviewView />;
  };

  return (
    <Shell activeTab={activeTab} setActiveTab={setActiveTab}>
      <AnimatePresence mode="wait">
        <motion.div
          key={`${role}-${activeTab}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          {renderView()}
        </motion.div>
      </AnimatePresence>
    </Shell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}


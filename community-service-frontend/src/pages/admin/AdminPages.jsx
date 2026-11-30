// =============================================================================
// Admin pages that each show one existing card inside the admin frame
//   /admin/accounts       - AccountApprovalCard (approval switches, pending /
//                           declined accounts)
//   /admin/users          - UsersCard (approver switch, transfer requests)
//   /admin/opportunities  - OpportunitiesOverviewCard (review, cancel)
// =============================================================================

import AdminLayout from "../../components/admin/AdminLayout";
import AccountApprovalCard from "../../components/AccountApprovalCard";
import UsersCard from "../../components/UsersCard";
import OpportunitiesOverviewCard from "../../components/OpportunitiesOverviewCard";

export function AdminAccounts() {
  return (
    <AdminLayout fill active="accounts" title="Accounts" subtitle="Approve new student and faculty accounts">
      <AccountApprovalCard fill />
    </AdminLayout>
  );
}

export function AdminUsers() {
  return (
    <AdminLayout fill active="users" title="User Management" subtitle="Everyone with an account - including transfer students">
      <UsersCard fill />
    </AdminLayout>
  );
}

export function AdminOpportunities() {
  return (
    <AdminLayout fill active="opportunities" title="Opportunities Directory" subtitle="Every opportunity in the system.">
      <OpportunitiesOverviewCard fill />
    </AdminLayout>
  );
}

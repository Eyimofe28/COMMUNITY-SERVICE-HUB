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
    <AdminLayout active="accounts" title="Accounts" subtitle="Approve new student and faculty accounts">
      <AccountApprovalCard />
    </AdminLayout>
  );
}

export function AdminUsers() {
  return (
    <AdminLayout fill active="users" title="Users" subtitle="Approvers, transfer students and everyone with an account">
      <UsersCard fill />
    </AdminLayout>
  );
}

export function AdminOpportunities() {
  return (
    <AdminLayout fill active="opportunities" title="Opportunities" subtitle="Every opportunity: review pending ones, cancel approved ones">
      <OpportunitiesOverviewCard fill />
    </AdminLayout>
  );
}

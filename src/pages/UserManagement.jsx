import React, { useState, useEffect } from 'react';
import EmptyState from '../components/ui/EmptyState';

const USER_FILTER_STORAGE_KEY = 'user_management_filters';
const PAGE_SIZE = 10;

const getSavedUserFilters = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_FILTER_STORAGE_KEY) || '{}');
  } catch (error) {
    return {};
  }
};

const buildPageList = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('…');
  for (let i = left; i <= right; i++) pages.push(i);
  if (right < total - 1) pages.push('…');
  pages.push(total);
  return pages;
};

const SectionLabel = ({ children }) => (
  <div className="flex items-center gap-3">
    <h2 className="text-xs font-semibold uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500 shrink-0">
      {children}
    </h2>
    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
  </div>
);

const UserManagement = () => {
  const [users, setUsers] = useState([]);
  const savedFilters = getSavedUserFilters();
  const [searchQuery, setSearchQuery] = useState(savedFilters.searchQuery || '');
  const [filterRole, setFilterRole] = useState(savedFilters.filterRole || 'All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'user' });
  const [currentPage, setCurrentPage] = useState(1);

  const fetchUsers = () => {
    fetch('http://localhost:5000/api/data/users')
      .then(res => res.json())
      .then(data => setUsers(data))
      .catch(console.error);
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  useEffect(() => {
    localStorage.setItem(USER_FILTER_STORAGE_KEY, JSON.stringify({ searchQuery, filterRole }));
  }, [searchQuery, filterRole]);

  const handleCreateUser = (e) => {
    e.preventDefault();
    fetch('http://localhost:5000/api/data/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newUser)
    })
    .then(res => {
      if(res.ok) {
        setShowAddModal(false);
        setNewUser({ name: '', email: '', password: '', role: 'user' });
        fetchUsers();
      } else {
        alert("Failed to create user");
      }
    })
    .catch(console.error);
  };

  const handleRoleChange = (userId, newRole) => {
    fetch(`http://localhost:5000/api/data/users/${userId}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: newRole })
    })
    .then(res => {
      if(res.ok) fetchUsers();
    })
    .catch(console.error);
  };

  const handleDeleteUser = () => {
    if(!userToDelete) return;

    fetch(`http://localhost:5000/api/data/users/${userToDelete.id}`, {
      method: 'DELETE'
    })
    .then(res => {
      if(res.ok) {
        setUserToDelete(null);
        fetchUsers();
      }
    })
    .catch(console.error);
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          u.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRole = filterRole === 'All' || u.role === filterRole.toLowerCase();
    return matchesSearch && matchesRole;
  });

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const pageItems = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const pageStart = filteredUsers.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(currentPage * PAGE_SIZE, filteredUsers.length);

  useEffect(() => { setCurrentPage(1); }, [searchQuery, filterRole]);
  useEffect(() => { setCurrentPage((p) => Math.min(p, totalPages)); }, [totalPages]);

  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

  return (
    <div className="space-y-8 animate-fade-in relative pb-10">
      <div className="flex justify-between items-end gap-4 flex-wrap">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-[28px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">User Management</h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Manage platform access, roles, and analysts.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25"
          >
            <span className="material-symbols-outlined text-[20px]">person_add</span>
            Add New User
          </button>
        </div>
      </div>

      <section className="space-y-4">
        <SectionLabel>Directory</SectionLabel>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm p-5 flex flex-col sm:flex-row gap-4 justify-between items-center">
          <div className="relative w-full sm:w-96">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-slate-400 text-lg">search</span>
            <input
              type="text"
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 pl-10 pr-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
            />
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Role Filter:</label>
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 px-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none appearance-none"
            >
              <option>All</option>
              <option>Admin</option>
              <option>Analyst</option>
              <option>User</option>
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/50 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/60">
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Name</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Email</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400">Role</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-400 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                {filteredUsers.length > 0 && pageItems.map(u => (
                  <tr key={u._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 flex items-center gap-3">
                      <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold shadow-sm">
                        {u.name.charAt(0).toUpperCase()}
                      </div>
                      <span className="font-semibold text-slate-900 dark:text-white">{u.name}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400 text-sm">{u.email}</td>
                    <td className="px-4 py-3">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u._id, e.target.value)}
                        disabled={u.email === currentUser.email} // prevent changing own role to avoid lockout
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold capitalize text-slate-700 dark:text-slate-200 px-3 py-1.5 focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none cursor-pointer disabled:opacity-50 min-w-[120px]"
                      >
                        <option value="admin">Admin</option>
                        <option value="analyst">Analyst</option>
                        <option value="user">User</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setUserToDelete({ id: u._id, name: u.name })}
                        disabled={u.email === currentUser.email}
                        className="text-red-500 hover:text-red-600 disabled:opacity-30 transition-colors"
                        title="Remove User"
                      >
                        <span className="material-symbols-outlined text-[20px]">delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan="4">
                      <EmptyState
                        icon={users.length === 0 ? 'group_add' : 'person_search'}
                        title={users.length === 0 ? 'No users have been added' : 'No users match these filters'}
                        description={users.length === 0 ? 'Create the first account for this workspace.' : 'Try clearing the search box or role filter.'}
                        actionLabel={users.length === 0 ? 'Add New User' : undefined}
                        onAction={users.length === 0 ? () => setShowAddModal(true) : undefined}
                        secondaryLabel={users.length > 0 ? 'Clear Filters' : undefined}
                        onSecondary={users.length > 0 ? () => {
                          setSearchQuery('');
                          setFilterRole('All');
                        } : undefined}
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {filteredUsers.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3.5 border-t border-slate-200 dark:border-slate-700/60 bg-slate-50/50 dark:bg-slate-800/20">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Showing <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{pageStart}-{pageEnd}</span> of <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">{filteredUsers.length}</span> users
              </p>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} aria-label="Previous page" className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                  <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                </button>
                {buildPageList(currentPage, totalPages).map((page, i) => page === '…' ? (
                  <span key={`gap-${i}`} className="w-9 text-center text-sm text-slate-400 dark:text-slate-500 select-none">…</span>
                ) : (
                  <button key={page} type="button" onClick={() => setCurrentPage(page)} aria-current={currentPage === page ? 'page' : undefined} className={`h-9 min-w-9 px-2 rounded-lg text-sm font-semibold tabular-nums transition-colors ${currentPage === page ? 'bg-primary text-white shadow-sm shadow-primary/25' : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60'}`}>{page}</button>
                ))}
                <button type="button" onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} aria-label="Next page" className="flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                  <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl border border-slate-200 dark:border-slate-700">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">Create New User</h2>
            <form onSubmit={handleCreateUser} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
                <input
                  type="text" required
                  value={newUser.name} onChange={e => setNewUser({...newUser, name: e.target.value})}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 px-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Email Address</label>
                <input
                  type="email" required
                  value={newUser.email} onChange={e => setNewUser({...newUser, email: e.target.value})}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 px-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Temporary Password</label>
                <input
                  type="password" required minLength="6"
                  value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 px-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">System Role</label>
                <select
                  value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value})}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm h-10 px-3 text-slate-900 dark:text-white focus:ring-2 focus:ring-primary/30 focus:border-primary outline-none capitalize"
                >
                  <option value="user">User</option>
                  <option value="analyst">Analyst</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="flex gap-3 justify-end mt-4">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 transition-colors shadow-sm shadow-primary/25"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {userToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-red-500/10 flex items-center justify-center text-red-500 mb-2">
                <span className="material-symbols-outlined text-3xl">warning</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Confirm Deletion</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Are you sure you want to remove <strong className="text-slate-900 dark:text-white">{userToDelete.name}</strong> from the system? This action cannot be undone.
              </p>

              <div className="flex gap-3 w-full mt-4">
                <button
                  onClick={() => setUserToDelete(null)}
                  className="flex-1 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteUser}
                  className="flex-1 inline-flex items-center justify-center rounded-lg bg-red-500 hover:bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors focus:ring-4 focus:ring-red-500/20"
                >
                  Yes, Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagement;

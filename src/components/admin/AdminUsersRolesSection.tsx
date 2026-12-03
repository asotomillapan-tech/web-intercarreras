import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { DISCIPLINE_MAP } from '../../data/ufroSeed';
import {
  detectMultiAccountGroups,
  EMPTY_USER_ACTIVITY,
  validateUserDeletion,
  type MultiAccountConfidence,
  type MultiAccountGroup,
  type UserActivitySummary,
} from '../../domain/multiAccountEngine';
import {
  ALL_USER_ROLES,
  BOOTSTRAPPED_ADMIN_EMAIL,
  ROLE_META,
  validateRoleChange,
} from '../../domain/rbacEngine';
import { fetchUsersActivitySummary } from '../../services/firestoreService';
import type {
  AppUserProfile,
  Player,
  Team,
  UserRole,
} from '../../types/tournament';

interface AdminUsersRolesSectionProps {
  currentUser: AppUserProfile | null;
  users: AppUserProfile[];
  teams: Team[];
  players: Player[];
  onAdminChangeUserRole: (
    targetUid: string,
    newRole: UserRole,
    delegatedTeamId?: string,
    linkedPlayerId?: string
  ) => void | Promise<void>;
  onAdminDeleteUser: (targetUid: string, purgeVotes?: boolean) => Promise<void>;
  onAdminBulkDeleteUsers: (
    uids: string[],
    purgeVotes?: boolean
  ) => Promise<{ deletedUids: string[]; skippedUids: string[] }>;
  onRefreshUsers?: () => void | Promise<void>;
}

type UsersSectionTab = 'all' | 'multicuentas';

interface PendingDeleteModalState {
  title: string;
  description: string;
  targetUsers: AppUserProfile[];
  totalVotesAffected: number;
}

function formatShortDate(iso?: string): string {
  if (!iso) return 'Sin fecha';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Sin fecha';
  return new Date(ms).toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatActivityDetail(activity: UserActivitySummary): string {
  if (activity.totalVotes === 0) return '0 votos';
  const parts: string[] = [];
  if (activity.totyBallots > 0) parts.push(`${activity.totyBallots} TOTY`);
  if (activity.championshipMvpVotes > 0) parts.push(`${activity.championshipMvpVotes} MVP`);
  if (activity.mvpVotes > 0) parts.push(`${activity.mvpVotes} POTM`);
  if (activity.positionAwardVotes > 0) parts.push(`${activity.positionAwardVotes} Pos.`);
  return `${activity.totalVotes} ${activity.totalVotes === 1 ? 'voto' : 'votos'} (${parts.join(' · ')})`;
}

export function AdminUsersRolesSection({
  currentUser,
  users,
  teams,
  players,
  onAdminChangeUserRole,
  onAdminDeleteUser,
  onAdminBulkDeleteUsers,
  onRefreshUsers,
}: AdminUsersRolesSectionProps) {
  const [activeTab, setActiveTab] = useState<UsersSectionTab>('all');
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [confidenceFilter, setConfidenceFilter] = useState<'all' | MultiAccountConfidence>('all');
  const [roleDrafts, setRoleDrafts] = useState<
    Record<string, { role: UserRole; delegatedTeamId: string; linkedPlayerId: string }>
  >({});
  const [roleSavingUid, setRoleSavingUid] = useState<string | null>(null);
  const [roleStatusMsg, setRoleStatusMsg] = useState<string | null>(null);
  const [roleErrorMsg, setRoleErrorMsg] = useState<string | null>(null);

  // Voting activity map loaded from backend for accurate multi-account impact visibility
  const [activityByUid, setActivityByUid] = useState<Record<string, UserActivitySummary>>({});
  const [loadingActivity, setLoadingActivity] = useState(false);

  // Manual selection in "Todos los usuarios" table
  const [selectedUids, setSelectedUids] = useState<string[]>([]);

  // Per-group override for which account to keep as primary in Multicuentas tab
  const [keepOverrideByGroupId, setKeepOverrideByGroupId] = useState<Record<string, string>>({});

  // Deletion confirmation dialog state
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteModalState | null>(null);
  const [purgeVotesChecked, setPurgeVotesChecked] = useState(true);
  const [deletingUsers, setDeletingUsers] = useState(false);

  const isFullAdmin = currentUser?.role === 'admin';

  const loadActivity = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const map = await fetchUsersActivitySummary();
      setActivityByUid(map);
    } catch {
      // Non-blocking: detection still works without server vote counts
    } finally {
      setLoadingActivity(false);
    }
  }, []);

  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  // Prune stale selections whenever users list changes
  useEffect(() => {
    const validSet = new Set(users.map((u) => u.uid));
    setSelectedUids((prev) => prev.filter((uid) => validSet.has(uid)));
  }, [users]);

  const sortedTeams = useMemo(
    () => [...teams].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [teams]
  );

  const multiAccountReport = useMemo(
    () =>
      detectMultiAccountGroups(users, {
        actor: currentUser,
        activityByUid,
      }),
    [users, currentUser, activityByUid]
  );

  // Apply admin's per-group "Marcar como principal" overrides cleanly
  const effectiveGroups: MultiAccountGroup[] = useMemo(() => {
    return multiAccountReport.groups.map((group) => {
      const overrideUid = keepOverrideByGroupId[group.id];
      const keepUid =
        overrideUid && group.members.some((m) => m.user.uid === overrideUid)
          ? overrideUid
          : group.recommendedKeepUid;

      const members = group.members.map((m) => ({
        ...m,
        isRecommendedKeep: m.user.uid === keepUid,
      }));
      members.sort((a, b) => Number(b.isRecommendedKeep) - Number(a.isRecommendedKeep));

      const removableMembers = members.filter((m) => !m.isRecommendedKeep && m.canDelete);
      return {
        ...group,
        recommendedKeepUid: keepUid,
        members,
        removableUids: removableMembers.map((m) => m.user.uid),
        duplicateVotesCount: removableMembers.reduce((sum, m) => sum + m.activity.totalVotes, 0),
      };
    });
  }, [multiAccountReport.groups, keepOverrideByGroupId]);

  const filteredGroups = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return effectiveGroups.filter((group) => {
      if (confidenceFilter !== 'all' && group.confidence !== confidenceFilter) return false;
      if (!q) return true;
      return group.members.some(
        (m) =>
          m.user.displayName.toLowerCase().includes(q) ||
          m.user.email.toLowerCase().includes(q)
      );
    });
  }, [effectiveGroups, confidenceFilter, userSearch]);

  const allSuggestedDuplicateUsers = useMemo(() => {
    const seen = new Set<string>();
    const list: AppUserProfile[] = [];
    for (const group of filteredGroups) {
      for (const member of group.members) {
        if (!member.isRecommendedKeep && member.canDelete && !seen.has(member.user.uid)) {
          seen.add(member.user.uid);
          list.push(member.user);
        }
      }
    }
    return list;
  }, [filteredGroups]);

  const filteredDuplicateVotesTotal = useMemo(
    () =>
      allSuggestedDuplicateUsers.reduce(
        (sum, u) => sum + (activityByUid[u.uid]?.totalVotes ?? 0),
        0
      ),
    [allSuggestedDuplicateUsers, activityByUid]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        ROLE_META[u.role].label.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, roleFilter]);

  const deletableVisibleUsers = useMemo(
    () => filteredUsers.filter((u) => validateUserDeletion(currentUser, u).allowed),
    [filteredUsers, currentUser]
  );

  const allVisibleDeletableSelected =
    deletableVisibleUsers.length > 0 &&
    deletableVisibleUsers.every((u) => selectedUids.includes(u.uid));

  const getUserDraft = (u: AppUserProfile) =>
    roleDrafts[u.uid] ?? {
      role: u.role,
      delegatedTeamId: u.delegatedTeamId ?? '',
      linkedPlayerId: u.linkedPlayerId ?? '',
    };

  const updateUserDraft = (
    u: AppUserProfile,
    patch: Partial<{ role: UserRole; delegatedTeamId: string; linkedPlayerId: string }>
  ) => {
    const current = getUserDraft(u);
    setRoleDrafts((prev) => ({
      ...prev,
      [u.uid]: { ...current, ...patch },
    }));
  };

  const handleSaveUserRole = async (targetUser: AppUserProfile) => {
    const draft = getUserDraft(targetUser);
    const check = validateRoleChange(currentUser, targetUser, draft.role);
    if (!check.allowed) {
      setRoleErrorMsg(check.error || 'No tienes permiso para cambiar este rol.');
      setRoleStatusMsg(null);
      return;
    }

    setRoleSavingUid(targetUser.uid);
    setRoleErrorMsg(null);
    setRoleStatusMsg(null);
    try {
      await onAdminChangeUserRole(
        targetUser.uid,
        draft.role,
        draft.role === 'delegado' ? draft.delegatedTeamId || undefined : undefined,
        draft.role === 'jugador' ? draft.linkedPlayerId || undefined : undefined
      );
      setRoleStatusMsg(
        `Rol de ${targetUser.displayName} actualizado a ${ROLE_META[draft.role].label}.`
      );
    } catch (err: unknown) {
      setRoleErrorMsg(
        err instanceof Error ? err.message : 'Error al actualizar el rol del usuario.'
      );
    } finally {
      setRoleSavingUid(null);
    }
  };

  const handleRefreshAll = async () => {
    setRoleErrorMsg(null);
    await Promise.all([onRefreshUsers ? onRefreshUsers() : Promise.resolve(), loadActivity()]);
  };

  const openDeleteModal = (
    targetUsers: AppUserProfile[],
    title: string,
    description: string
  ) => {
    const eligible = targetUsers.filter((u) => validateUserDeletion(currentUser, u).allowed);
    if (eligible.length === 0) {
      setRoleErrorMsg(
        'No hay cuentas elegibles para eliminar en esta selección (las cuentas administradoras y tu propia cuenta están protegidas).'
      );
      return;
    }
    const totalVotesAffected = eligible.reduce(
      (sum, u) => sum + (activityByUid[u.uid]?.totalVotes ?? 0),
      0
    );
    setPurgeVotesChecked(true);
    setPendingDelete({
      title,
      description,
      targetUsers: eligible,
      totalVotesAffected,
    });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deletingUsers) return;
    setDeletingUsers(true);
    setRoleErrorMsg(null);
    setRoleStatusMsg(null);
    try {
      const targets = pendingDelete.targetUsers;
      if (targets.length === 1) {
        const target = targets[0];
        await onAdminDeleteUser(target.uid, purgeVotesChecked);
        setSelectedUids((prev) => prev.filter((id) => id !== target.uid));
        setRoleStatusMsg(
          `Usuario ${target.displayName} (${target.email}) eliminado${
            purgeVotesChecked ? ' junto con sus votos registrados' : ''
          }.`
        );
      } else {
        const res = await onAdminBulkDeleteUsers(
          targets.map((u) => u.uid),
          purgeVotesChecked
        );
        const deletedSet = new Set(res.deletedUids);
        setSelectedUids((prev) => prev.filter((id) => !deletedSet.has(id)));
        const count = res.deletedUids.length;
        setRoleStatusMsg(
          `Limpieza completada: ${count} ${
            count === 1 ? 'cuenta eliminada' : 'cuentas eliminadas'
          }${purgeVotesChecked ? ' y votos duplicados purgados' : ''}.${
            res.skippedUids.length > 0
              ? ` (${res.skippedUids.length} omitidas por protección).`
              : ''
          }`
        );
      }
      setPendingDelete(null);
      void loadActivity();
    } catch (err: unknown) {
      setRoleErrorMsg(
        err instanceof Error ? err.message : 'No se pudo completar la eliminación.'
      );
    } finally {
      setDeletingUsers(false);
    }
  };

  const toggleSelectUid = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleDeletableSelected) {
      const visibleSet = new Set(deletableVisibleUsers.map((u) => u.uid));
      setSelectedUids((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedUids);
      deletableVisibleUsers.forEach((u) => next.add(u.uid));
      setSelectedUids(Array.from(next));
    }
  };

  const selectedUsersList = useMemo(
    () => users.filter((u) => selectedUids.includes(u.uid)),
    [users, selectedUids]
  );

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#707ef9]/15 border border-[#707ef9]/30 flex items-center justify-center shrink-0">
            <UserCog className="w-5 h-5 text-[#a5b0ff]" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Usuarios y{' '}
              <span className="font-editorial font-normal text-[#c8ceff]">Roles</span>
            </h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
              Asigna roles operativos, elimina cuentas inactivas o de prueba y limpia multicuentas
              detectadas junto con sus votos duplicados.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Buscar nombre o correo..."
              aria-label="Buscar usuarios"
              className="rounded-full bg-[#101016] border border-white/[0.1] pl-10 pr-4 py-2 text-xs text-white placeholder:text-zinc-500 w-56 sm:w-60 focus:outline-none focus:border-[#707ef9]"
            />
          </div>
          {activeTab === 'all' && (
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
              aria-label="Filtrar usuarios por rol"
              className="rounded-full bg-[#101016] border border-white/[0.1] px-4 py-2 text-xs text-zinc-200 focus:outline-none focus:border-[#707ef9]"
            >
              <option value="ALL">Todos los roles ({users.length})</option>
              {ALL_USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r].label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-zinc-200 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingActivity ? 'animate-spin' : ''}`} />
            <span>Sincronizar</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation: All Users vs Multi-Account Detector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Vistas de gestión de usuarios"
          className="inline-flex rounded-full bg-[#0a0a0f] border border-white/[0.08] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'all'
                ? 'bg-white text-[#050507]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Todos los usuarios</span>
            <span className="font-mono text-[11px] opacity-70 tabular-nums">{users.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'multicuentas'}
            onClick={() => setActiveTab('multicuentas')}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'multicuentas'
                ? 'bg-white text-[#050507]'
                : multiAccountReport.summary.totalGroups > 0
                ? 'text-amber-300 hover:text-amber-200'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Detector de multicuentas</span>
            <span className="font-mono text-[11px] tabular-nums">
              {multiAccountReport.summary.totalGroups}
            </span>
          </button>
        </div>

        {!isFullAdmin && (
          <p className="text-[11px] text-zinc-500">
            Solo el Administrador general puede eliminar cuentas; como moderador puedes inspeccionar
            roles y multicuentas.
          </p>
        )}
      </div>

      {roleStatusMsg && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 p-4 text-xs text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{roleStatusMsg}</span>
        </div>
      )}

      {roleErrorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-red-500/10 border border-red-400/25 p-4 text-xs text-red-200 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{roleErrorMsg}</span>
        </div>
      )}

      {/* TAB 1: ALL USERS & ROLES */}
      {activeTab === 'all' && (
        <div className="space-y-6">
          {/* Role Distribution Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {ALL_USER_ROLES.map((r) => {
              const count = users.filter((u) => u.role === r).length;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(roleFilter === r ? 'ALL' : r)}
                  className={`text-left rounded-2xl border p-3.5 transition-colors cursor-pointer ${
                    roleFilter === r
                      ? 'bg-[#707ef9]/15 border-[#707ef9]/45'
                      : 'bg-[#0c0c10] border-white/[0.08] hover:border-white/[0.18]'
                  }`}
                >
                  <p className="text-[11px] text-zinc-400 font-medium truncate">
                    {ROLE_META[r].shortLabel}
                  </p>
                  <p className="font-display text-2xl font-semibold tabular-nums text-white mt-1">
                    {count}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Bulk Selection Action Bar */}
          {isFullAdmin && selectedUsersList.length > 0 && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-red-100">
                <strong className="font-semibold tabular-nums">
                  {selectedUsersList.length}
                </strong>{' '}
                {selectedUsersList.length === 1
                  ? 'cuenta seleccionada para eliminar'
                  : 'cuentas seleccionadas para eliminar'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedUids([])}
                  className="px-3 py-1.5 rounded-full text-xs text-zinc-300 border border-white/[0.12] hover:bg-white/[0.06] cursor-pointer"
                >
                  Deseleccionar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openDeleteModal(
                      selectedUsersList,
                      `Eliminar ${selectedUsersList.length} ${
                        selectedUsersList.length === 1 ? 'usuario' : 'usuarios'
                      }`,
                      'Las cuentas seleccionadas serán eliminadas del padrón del campeonato.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-medium bg-red-500 hover:bg-red-600 text-white cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar seleccionados</span>
                </button>
              </div>
            </div>
          )}

          {/* Users Table */}
          <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-white/[0.03] border-b border-white/[0.08] text-[11px] uppercase tracking-wider text-zinc-500">
                  {isFullAdmin && (
                    <th className="py-3.5 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleDeletableSelected}
                        disabled={deletableVisibleUsers.length === 0}
                        onChange={toggleSelectAllVisible}
                        aria-label="Seleccionar todos los usuarios eliminables visibles"
                        className="rounded border-white/20 bg-[#101016] accent-[#707ef9] cursor-pointer"
                      />
                    </th>
                  )}
                  <th className="py-3.5 px-4 font-medium">Usuario</th>
                  <th className="py-3.5 px-3 font-medium">Rol Actual</th>
                  <th className="py-3.5 px-3 font-medium">Asignar Rol</th>
                  <th className="py-3.5 px-3 font-medium">Vínculo</th>
                  <th className="py-3.5 px-4 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredUsers.map((u) => {
                  const draft = getUserDraft(u);
                  const isPrimaryAdmin = u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
                  const lockedForMod = currentUser?.role === 'moderador' && u.role === 'admin';
                  const isRowLocked = isPrimaryAdmin || lockedForMod;
                  const assignableRoles =
                    currentUser?.role === 'moderador'
                      ? ALL_USER_ROLES.filter((r) => r !== 'admin')
                      : ALL_USER_ROLES;
                  const hasChanged =
                    draft.role !== u.role ||
                    (draft.role === 'delegado' &&
                      draft.delegatedTeamId !== (u.delegatedTeamId ?? '')) ||
                    (draft.role === 'jugador' &&
                      draft.linkedPlayerId !== (u.linkedPlayerId ?? ''));
                  const deleteCheck = validateUserDeletion(currentUser, u);
                  const isMultiFlagged = multiAccountReport.flaggedUidSet.has(u.uid);
                  const activity = activityByUid[u.uid] ?? EMPTY_USER_ACTIVITY;
                  const isChecked = selectedUids.includes(u.uid);

                  return (
                    <tr
                      key={u.uid}
                      className={`hover:bg-white/[0.02] transition-colors ${
                        isChecked ? 'bg-red-500/[0.05]' : ''
                      }`}
                    >
                      {isFullAdmin && (
                        <td className="py-3.5 pl-4 pr-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={!deleteCheck.allowed}
                            onChange={() => toggleSelectUid(u.uid)}
                            aria-label={`Seleccionar a ${u.displayName}`}
                            className="rounded border-white/20 bg-[#101016] accent-[#707ef9] disabled:opacity-25 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-white">{u.displayName}</p>
                        <p className="text-xs text-zinc-500">
                          {u.email} · {u.authSource === 'google' ? 'Google' : 'UFRO'}
                          {activity.totalVotes > 0 && (
                            <span className="text-zinc-400 font-mono ml-1.5 tabular-nums">
                              · {activity.totalVotes}{' '}
                              {activity.totalVotes === 1 ? 'voto' : 'votos'}
                            </span>
                          )}
                        </p>
                        {isMultiFlagged && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('multicuentas')}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Posible multicuenta · Revisar</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="text-xs font-medium text-zinc-200">
                          {ROLE_META[u.role].label}
                        </span>
                        {isPrimaryAdmin && (
                          <span className="block text-[10px] text-[#a5b0ff] mt-0.5">
                            Admin Principal Protegido
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3">
                        <select
                          aria-label={`Cambiar rol de ${u.displayName}`}
                          disabled={isRowLocked}
                          value={draft.role}
                          onChange={(e) =>
                            updateUserDraft(u, { role: e.target.value as UserRole })
                          }
                          className="rounded-xl bg-[#101016] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#707ef9] disabled:opacity-40"
                        >
                          {assignableRoles.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_META[r].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-3">
                        {draft.role === 'delegado' ? (
                          <select
                            aria-label={`Asignar equipo delegado para ${u.displayName}`}
                            value={draft.delegatedTeamId}
                            onChange={(e) =>
                              updateUserDraft(u, { delegatedTeamId: e.target.value })
                            }
                            className="rounded-xl bg-[#101016] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white max-w-[220px]"
                          >
                            <option value="">Seleccionar equipo...</option>
                            {sortedTeams.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.nombre} ({DISCIPLINE_MAP[t.disciplineId].nombreCorto})
                              </option>
                            ))}
                          </select>
                        ) : draft.role === 'jugador' ? (
                          <select
                            aria-label={`Vincular jugador para ${u.displayName}`}
                            value={draft.linkedPlayerId}
                            onChange={(e) =>
                              updateUserDraft(u, { linkedPlayerId: e.target.value })
                            }
                            className="rounded-xl bg-[#101016] border border-white/[0.1] px-2.5 py-1.5 text-xs text-white max-w-[220px]"
                          >
                            <option value="">Vincular por correo o elegir...</option>
                            {players.slice(0, 40).map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nombre} {p.apellidoPaterno}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-zinc-500">
                            Favoritos: {u.favoriteTeamIds.length}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={isRowLocked || !hasChanged || roleSavingUid === u.uid}
                            onClick={() => void handleSaveUserRole(u)}
                            className="px-3.5 py-1.5 rounded-full bg-[#707ef9] hover:bg-[#5c6bf0] text-white text-xs font-medium cursor-pointer disabled:opacity-35 whitespace-nowrap transition-colors"
                          >
                            {roleSavingUid === u.uid ? 'Guardando...' : 'Guardar'}
                          </button>
                          {isFullAdmin && (
                            <button
                              type="button"
                              disabled={!deleteCheck.allowed}
                              title={
                                deleteCheck.allowed
                                  ? `Eliminar a ${u.displayName}`
                                  : deleteCheck.error
                              }
                              aria-label={`Eliminar usuario ${u.displayName}`}
                              onClick={() =>
                                openDeleteModal(
                                  [u],
                                  `Eliminar a ${u.displayName}`,
                                  `Esta acción eliminará la cuenta ${u.email} del padrón del campeonato.`
                                )
                              }
                              className="p-2 rounded-full border border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:text-red-300 hover:border-red-500/40 hover:bg-red-500/10 disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-ACCOUNT DETECTOR & CLEANER */}
      {activeTab === 'multicuentas' && (
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 rounded-3xl border border-white/[0.08] bg-[#0c0c10] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] overflow-hidden">
            <div className="p-5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                Grupos detectados
              </p>
              <p className="font-display text-3xl font-semibold text-white tabular-nums mt-1">
                {multiAccountReport.summary.totalGroups}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1 tabular-nums">
                {multiAccountReport.summary.highConfidenceGroups} alta ·{' '}
                {multiAccountReport.summary.mediumConfidenceGroups} media
              </p>
            </div>
            <div className="p-5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                Duplicadas sugeridas
              </p>
              <p className="font-display text-3xl font-semibold text-amber-300 tabular-nums mt-1">
                {allSuggestedDuplicateUsers.length}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                Conservando siempre la cuenta principal de cada grupo
              </p>
            </div>
            <div className="p-5">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                Votos en duplicadas
              </p>
              <p className="font-display text-3xl font-semibold text-[#a5b0ff] tabular-nums mt-1">
                {filteredDuplicateVotesTotal}
              </p>
              <p className="text-[11px] text-zinc-500 mt-1">
                TOTY, MVP y POTM emitidos desde cuentas secundarias
              </p>
            </div>
          </div>

          {/* Filter & Global Cleanup Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full bg-[#0a0a0f] border border-white/[0.08] p-1">
              {(
                [
                  { id: 'all', label: 'Todos los grupos' },
                  { id: 'alta', label: 'Solo confianza alta' },
                  { id: 'media', label: 'Confianza media' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfidenceFilter(opt.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    confidenceFilter === opt.id
                      ? 'bg-white text-[#050507]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {isFullAdmin && allSuggestedDuplicateUsers.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  openDeleteModal(
                    allSuggestedDuplicateUsers,
                    `Limpiar ${allSuggestedDuplicateUsers.length} ${
                      allSuggestedDuplicateUsers.length === 1
                        ? 'multicuenta detectada'
                        : 'multicuentas detectadas'
                    }`,
                    'Se conservará la cuenta marcada como principal en cada grupo y se eliminarán únicamente las cuentas secundarias.'
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-500 hover:bg-red-600 text-white text-xs font-medium cursor-pointer transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar todas las duplicadas ({allSuggestedDuplicateUsers.length})</span>
              </button>
            )}
          </div>

          {/* Groups List */}
          {filteredGroups.length === 0 ? (
            <div className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] p-10 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </div>
              <h3 className="text-base font-medium text-white">
                Sin multicuentas detectadas
              </h3>
              <p className="text-xs text-zinc-400 max-w-md mx-auto">
                No se encontraron alias de Gmail, usuarios duplicados entre correo personal e
                institucional, teléfonos repetidos, nombres idénticos ni jugadores vinculados por más
                de una cuenta.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredGroups.map((group, groupIdx) => {
                const removableUsers = group.members
                  .filter((m) => !m.isRecommendedKeep && m.canDelete)
                  .map((m) => m.user);

                return (
                  <div
                    key={group.id}
                    className="rounded-3xl border border-white/[0.08] bg-[#0c0c10] overflow-hidden"
                  >
                    <div className="px-5 py-4 border-b border-white/[0.08] bg-[#101016] flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-zinc-400 tabular-nums">
                            Grupo #{groupIdx + 1}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span
                            className={`font-medium ${
                              group.confidence === 'alta' ? 'text-red-300' : 'text-amber-300'
                            }`}
                          >
                            {group.confidence === 'alta' ? 'Confianza alta' : 'Confianza media'}
                          </span>
                          <span className="text-zinc-600">·</span>
                          <span className="text-zinc-400 tabular-nums">
                            {group.members.length} cuentas
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400">
                          Señales: {group.reasons.map((r) => r.label).join(' · ')}
                        </p>
                      </div>

                      {isFullAdmin && removableUsers.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            openDeleteModal(
                              removableUsers,
                              `Limpiar grupo #${groupIdx + 1}`,
                              `Se conservará la cuenta principal seleccionada y se eliminarán ${
                                removableUsers.length
                              } ${
                                removableUsers.length === 1
                                  ? 'cuenta secundaria'
                                  : 'cuentas secundarias'
                              }.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-xs font-medium text-red-200 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            Limpiar grupo ({removableUsers.length}{' '}
                            {removableUsers.length === 1 ? 'duplicada' : 'duplicadas'})
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-white/[0.06]">
                      {group.members.map((member) => {
                        const u = member.user;
                        const isKeep = member.isRecommendedKeep;
                        return (
                          <div
                            key={u.uid}
                            className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                              isKeep ? 'bg-emerald-500/[0.04]' : ''
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium text-white truncate">
                                  {u.displayName}
                                </p>
                                {isKeep ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                                    <UserCheck className="w-3.5 h-3.5" />
                                    Principal (conservar)
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-amber-300/90">
                                    Cuenta secundaria
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-zinc-400 break-all">
                                {u.email} · {ROLE_META[u.role].shortLabel} · Registro:{' '}
                                {formatShortDate(u.createdAt)}
                              </p>
                              <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
                                {formatActivityDetail(member.activity)}
                                {u.carrera ? ` · ${u.carrera}` : ''}
                                {u.telefono ? ` · Tel: ${u.telefono}` : ''}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {!isKeep && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setKeepOverrideByGroupId((prev) => ({
                                      ...prev,
                                      [group.id]: u.uid,
                                    }))
                                  }
                                  className="px-3 py-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] hover:bg-white/[0.08] text-xs text-zinc-200 cursor-pointer transition-colors"
                                >
                                  Marcar como principal
                                </button>
                              )}

                              {isFullAdmin && !isKeep && (
                                <button
                                  type="button"
                                  disabled={!member.canDelete}
                                  title={
                                    member.canDelete
                                      ? `Eliminar a ${u.displayName}`
                                      : member.deleteBlockedReason
                                  }
                                  onClick={() =>
                                    openDeleteModal(
                                      [u],
                                      `Eliminar multicuenta: ${u.displayName}`,
                                      `Se eliminará la cuenta secundaria ${u.email} manteniendo activa la cuenta principal del grupo.`
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-xs font-medium text-red-200 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Eliminar</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-users-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
        >
          <div className="bg-[#0a0a0e] text-zinc-100 w-full max-w-lg rounded-3xl border border-white/[0.1] shadow-[0_32px_90px_rgba(0,0,0,0.85)] overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-white/[0.08]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4 text-red-400" />
                </div>
                <h3
                  id="delete-users-modal-title"
                  className="text-lg font-medium tracking-[-0.02em] text-white"
                >
                  {pendingDelete.title}
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingUsers}
                onClick={() => setPendingDelete(null)}
                aria-label="Cerrar confirmación"
                className="w-8 h-8 rounded-full bg-white/[0.04] hover:bg-white/[0.1] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-zinc-300 leading-relaxed">
                {pendingDelete.description}
              </p>

              <div className="rounded-2xl bg-[#101016] border border-white/[0.08] p-4 space-y-2 max-h-48 overflow-y-auto">
                {pendingDelete.targetUsers.slice(0, 8).map((u) => {
                  const act = activityByUid[u.uid] ?? EMPTY_USER_ACTIVITY;
                  return (
                    <div
                      key={u.uid}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-white font-medium truncate">{u.displayName}</p>
                        <p className="text-zinc-500 truncate">{u.email}</p>
                      </div>
                      <span className="font-mono text-[11px] text-zinc-400 shrink-0 tabular-nums">
                        {act.totalVotes} v.
                      </span>
                    </div>
                  );
                })}
                {pendingDelete.targetUsers.length > 8 && (
                  <p className="text-[11px] text-zinc-500 pt-1 border-t border-white/[0.06]">
                    y {pendingDelete.targetUsers.length - 8} cuentas adicionales...
                  </p>
                )}
              </div>

              <label className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={purgeVotesChecked}
                  onChange={(e) => setPurgeVotesChecked(e.target.checked)}
                  className="mt-0.5 rounded border-white/20 bg-[#101016] accent-[#707ef9] cursor-pointer"
                />
                <div className="text-xs">
                  <p className="font-medium text-white">
                    Eliminar también sus votos registrados (TOTY, MVP y POTM)
                  </p>
                  <p className="text-zinc-500 mt-0.5 tabular-nums">
                    {pendingDelete.totalVotesAffected > 0
                      ? `Se purgarán ${pendingDelete.totalVotesAffected} ${
                          pendingDelete.totalVotesAffected === 1 ? 'voto' : 'votos'
                        } del escrutinio oficial.`
                      : 'Si estas cuentas emitieron votos, se removerán automáticamente del escrutinio.'}
                  </p>
                </div>
              </label>
            </div>

            <div className="px-6 py-4 bg-white/[0.02] border-t border-white/[0.08] flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingUsers}
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2.5 rounded-full text-xs font-medium text-zinc-300 bg-white/[0.04] border border-white/[0.1] hover:bg-white/[0.08] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingUsers}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-medium text-white bg-red-500 hover:bg-red-600 disabled:opacity-60 cursor-pointer transition-colors"
              >
                {deletingUsers ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Eliminando...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>
                      Confirmar eliminación ({pendingDelete.targetUsers.length})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Mail, ShieldCheck, Trash2, UsersRound, X } from 'lucide-react';
import {
  getListTeamMembersQueryKey,
  useRemoveTeamMember,
  useInviteTeamMember,
  useListTeamMembers,
  useUpdateTeamMember
} from '@workspace/api-client-react';
import type { TeamMember } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';
import { usePermissions } from '@/lib/permissions';

type TeamRole = TeamMember['role'];

function InviteForm({ onClose, onInvited }: { onClose: () => void; onInvited: () => void }) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const invite = useInviteTeamMember();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<TeamRole>('mecanic');
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim()) {
      setError(t('Emailul este obligatoriu.'));
      return;
    }
    invite.mutate(
      { data: { email: email.trim(), name: name.trim() || null, role } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
          onInvited();
        },
        onError: () => setError(t('Invitația nu a putut fi trimisă. Verifică dacă emailul este deja folosit.'))
      }
    );
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid="dialog-invite-team-member">
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{t('ECHIPA ATELIERULUI')}</p>
          <h2>{t('Invită coleg')}</h2>
          <button className="icon-button" onClick={onClose} data-testid="button-close-invite"><X size={18} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label className="field field-wide">
              <span>{t('Email *')}</span>
              <input className="text-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="coleg@email.ro" data-testid="input-invite-email" />
            </label>
            <label className="field">
              <span>{t('Nume')}</span>
              <input className="text-input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('ex. Andrei Ionescu')} data-testid="input-invite-name" />
            </label>
            <label className="field">
              <span>{t('Rol')}</span>
              <select className="text-input select-input" value={role} onChange={(e) => setRole(e.target.value as TeamRole)} data-testid="select-invite-role">
                <option value="mecanic">{t('Mecanic')}</option>
                <option value="receptie">{t('Recepție')}</option>
                <option value="admin">{t('Administrator')}</option>
              </select>
            </label>
          </div>
          {error && <p className="form-error" data-testid="text-invite-form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-invite">{t('Anulează')}</button>
            <button className="button button-primary" disabled={invite.isPending} data-testid="button-save-invite">
              {invite.isPending ? t('Se trimite...') : t('Trimite invitația')}<ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Team() {
  const { t, formatDate } = useSettings();
  const { me } = usePermissions();
  const queryClient = useQueryClient();
  const query = useListTeamMembers({ query: { queryKey: getListTeamMembersQueryKey() } });
  const updateRole = useUpdateTeamMember();
  const remove = useRemoveTeamMember();
  const [modal, setModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeamMember | null>(null);
  const members = query.data || [];

  const changeRole = (member: TeamMember, role: TeamRole) => {
    updateRole.mutate(
      { id: member.id, data: { role } },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() }) }
    );
  };

  const doDelete = () => {
    if (!deleteTarget) return;
    remove.mutate(
      { id: deleteTarget.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
          setDeleteTarget(null);
        }
      }
    );
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('ECHIPĂ / ACCES')}</p>
          <h1>{t('Gestionare echipă')}</h1>
          <p className="page-description">{t('Invită colegi și controlează la ce au acces în aplicație.')}</p>
        </div>
        <button className="button button-primary" onClick={() => setModal(true)} data-testid="button-invite-team-member"><Mail size={17} />{t('Invită coleg')}</button>
      </div>

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-team"><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-team"><div className="empty-icon danger"><ShieldCheck size={22} /></div><h3>{t('Nu am putut încărca echipa')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      ) : members.length === 0 ? (
        <div className="empty-panel" data-testid="empty-team"><div className="empty-icon"><UsersRound size={22} /></div><h3>{t('Nu ai încă alți membri în echipă.')}</h3><p>{t('Invită primul coleg ca să înceapă să folosească aplicația.')}</p><button className="button button-primary" onClick={() => setModal(true)} data-testid="button-empty-invite"><Mail size={16} />{t('Invită coleg')}</button></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>{t('Membru')}</th><th>{t('Rol')}</th><th>{t('Status')}</th><th>{t('Membru din')}</th><th /></tr></thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id} data-testid={`row-team-member-${member.id}`}>
                  <td>
                    <div className="person-cell">
                      <div className="avatar avatar-amber">{(member.name || member.email).split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</div>
                      <div><strong>{member.name || member.email}</strong><br /><small className="table-sub">{member.email}</small></div>
                    </div>
                  </td>
                  <td>
                    <select
                      className="text-input select-input"
                      value={member.role}
                      onChange={(e) => changeRole(member, e.target.value as TeamRole)}
                      disabled={member.email === me?.email}
                      data-testid={`select-team-role-${member.id}`}
                    >
                      <option value="mecanic">{t('Mecanic')}</option>
                      <option value="receptie">{t('Recepție')}</option>
                      <option value="admin">{t('Administrator')}</option>
                    </select>
                  </td>
                  <td>{member.clerkUserId ? t('Activ') : t('În așteptare')}</td>
                  <td className="mono">{member.createdAt ? formatDate(member.createdAt) : '—'}</td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="table-action danger-action"
                        onClick={() => setDeleteTarget(member)}
                        disabled={member.email === me?.email}
                        title={t('Elimină din echipă')}
                        data-testid={`button-remove-team-member-${member.id}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && <InviteForm onClose={() => setModal(false)} onInvited={() => setModal(false)} />}
      {deleteTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-head"><p className="eyebrow">{t('ACȚIUNE IREVERSIBILĂ')}</p><h2>{t('Elimini acest membru?')}</h2></div>
            <p className="modal-copy">{t('Tehnicianul')} <strong>{deleteTarget.name || deleteTarget.email}</strong> {t('va pierde accesul la aplicație.')}</p>
            <div className="modal-actions">
              <button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-remove-member">{t('Renunță')}</button>
              <button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-remove-member">{remove.isPending ? t('Se șterge...') : t('Elimină definitiv')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

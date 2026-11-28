import { useState } from 'react';
import type * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, Copy, KeyRound, Mail, Power, ShieldCheck, Trash2, UserPlus, UsersRound, X } from 'lucide-react';
import {
  getListTeamMembersQueryKey,
  useCreateTeamAccount,
  useInviteTeamMember,
  useListTeamMembers,
  useRemoveTeamMember,
  useResetTeamMemberPassword,
  useUpdateTeamMember
} from '@workspace/api-client-react';
import type { TeamMember } from '@workspace/api-client-react';
import { useSettings } from '@/lib/settings';
import { usePermissions } from '@/lib/permissions';

type TeamRole = TeamMember['role'];

/** Server error message ({ error }) of a failed API call, if any. */
function apiErrorMessage(err: unknown): string | null {
  const data = (err as { data?: { error?: string } } | null)?.data;
  return typeof data?.error === 'string' ? data.error : null;
}

/**
 * 16 characters in 4 groups (e.g. "Kx7m-Pq2r-Vt9w-Zb4n"): long enough for the
 * login service's minimum, easy to read aloud and type on a tablet (no 0/O, 1/l/I).
 */
function generatePassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint32Array(16);
  crypto.getRandomValues(bytes);
  const raw = Array.from(bytes, (b) => chars[b % chars.length]).join('');
  return raw.match(/.{4}/g)!.join('-');
}

/** "Ion Popescu" → "ion_popescu" (no diacritics; Clerk allows only letters, digits, - and _). */
function suggestUsername(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 30);
}

function Dialog({ eyebrow, title, onClose, children, testId }: { eyebrow: string; title: string; onClose: () => void; children: React.ReactNode; testId?: string }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" data-testid={testId}>
      <div className="modal-card">
        <div className="modal-head">
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Închide" data-testid="button-close-dialog"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CredentialsCard({ username, password, name, onClose }: { username: string; password: string; name: string; onClose: () => void }) {
  const { t } = useSettings();
  const [copied, setCopied] = useState(false);
  const loginUrl = `${window.location.origin}${import.meta.env.BASE_URL.replace(/\/$/, '')}/sign-in`;
  const text = `${t('Aplicație')}: ${loginUrl}\n${t('Utilizator')}: ${username}\n${t('Parolă')}: ${password}`;
  const copy = () => {
    navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => {});
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <Dialog eyebrow={t('CONT CREAT')} title={t('Datele de intrare')} onClose={onClose} testId="dialog-credentials">
      <div className="credentials-body">
        <p className="modal-copy" style={{ padding: 0 }}>{t('Dă-i lui')} <strong>{name}</strong> {t('aceste date. Parola nu va mai fi afișată după ce închizi fereastra.')}</p>
        <dl className="credentials-list">
          <div><dt>{t('Adresa aplicației')}</dt><dd>{loginUrl}</dd></div>
          <div><dt>{t('Utilizator')}</dt><dd data-testid="text-new-username">{username}</dd></div>
          <div><dt>{t('Parolă')}</dt><dd data-testid="text-new-password">{password}</dd></div>
        </dl>
      </div>
      <div className="modal-actions">
        <button type="button" className="button button-secondary" onClick={copy} data-testid="button-copy-credentials">{copied ? <><Check size={16} />{t('Copiat')}</> : <><Copy size={16} />{t('Copiază')}</>}</button>
        <button type="button" className="button button-primary" onClick={onClose} data-testid="button-done-credentials">{t('Gata')}</button>
      </div>
    </Dialog>
  );
}

function AccountForm({ onClose, onCreated }: { onClose: () => void; onCreated: (c: { username: string; password: string; name: string }) => void }) {
  const { t } = useSettings();
  const queryClient = useQueryClient();
  const create = useCreateTeamAccount();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [password, setPassword] = useState(generatePassword);
  const [role, setRole] = useState<TeamRole>('mecanic');
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!name.trim() || username.trim().length < 3 || password.length < 8) {
      setError(t('Completează numele, utilizatorul (minim 3 caractere) și parola (minim 8 caractere).'));
      return;
    }
    create.mutate(
      { data: { name: name.trim(), username: username.trim(), password, role } },
      {
        onSuccess: (member) => {
          queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });
          onCreated({ username: member.username ?? username, password, name: member.name ?? name });
        },
        onError: (err) => setError(apiErrorMessage(err) ?? t('Contul nu a putut fi creat. Încearcă din nou.')),
      }
    );
  };

  return (
    <Dialog eyebrow={t('ECHIPA ATELIERULUI')} title={t('Cont nou pentru un coleg')} onClose={onClose} testId="dialog-create-account">
      <form onSubmit={submit}>
        <div className="form-grid">
          <label className="field field-wide">
            <span>{t('Nume complet *')}</span>
            <input className="text-input" autoFocus value={name} onChange={(e) => { setName(e.target.value); if (!usernameTouched) setUsername(suggestUsername(e.target.value)); }} placeholder={t('ex. Andrei Ionescu')} data-testid="input-account-name" />
          </label>
          <label className="field">
            <span>{t('Utilizator *')}</span>
            <input className="text-input" value={username} onChange={(e) => { setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '')); setUsernameTouched(true); }} placeholder="andrei_ionescu" autoCapitalize="none" autoCorrect="off" data-testid="input-account-username" />
          </label>
          <label className="field">
            <span>{t('Rol')}</span>
            <select className="text-input select-input" value={role} onChange={(e) => setRole(e.target.value as TeamRole)} data-testid="select-account-role">
              <option value="mecanic">{t('Mecanic')}</option>
              <option value="receptie">{t('Recepție')}</option>
              <option value="admin">{t('Administrator')}</option>
            </select>
          </label>
          <label className="field field-wide">
            <span>{t('Parolă *')}</span>
            <div className="input-with-action">
              <input className="text-input mono" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" data-testid="input-account-password" />
              <button type="button" className="button button-secondary" onClick={() => setPassword(generatePassword())} data-testid="button-generate-password"><KeyRound size={15} />{t('Generează')}</button>
            </div>
          </label>
        </div>
        <p className="form-hint">{t('Colegul intră în aplicație doar cu utilizatorul și parola — nu are nevoie de email.')}</p>
        {error && <p className="form-error" data-testid="text-account-form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-account">{t('Anulează')}</button>
          <button className="button button-primary" disabled={create.isPending} data-testid="button-save-account">
            {create.isPending ? t('Se creează...') : t('Creează contul')}<ArrowRight size={16} />
          </button>
        </div>
      </form>
    </Dialog>
  );
}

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
        onError: (err) => setError(apiErrorMessage(err) ?? t('Invitația nu a putut fi trimisă. Verifică dacă emailul este deja folosit.'))
      }
    );
  };

  return (
    <Dialog eyebrow={t('ECHIPA ATELIERULUI')} title={t('Invită pe email')} onClose={onClose} testId="dialog-invite-team-member">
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
        <p className="form-hint">{t('Colegul își face singur cont cu acest email și intră automat în atelierul tău.')}</p>
        {error && <p className="form-error" data-testid="text-invite-form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose} data-testid="button-cancel-invite">{t('Anulează')}</button>
          <button className="button button-primary" disabled={invite.isPending} data-testid="button-save-invite">
            {invite.isPending ? t('Se trimite...') : t('Trimite invitația')}<ArrowRight size={16} />
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function PasswordForm({ member, onClose, onDone }: { member: TeamMember; onClose: () => void; onDone: (password: string) => void }) {
  const { t } = useSettings();
  const reset = useResetTeamMemberPassword();
  const [password, setPassword] = useState(generatePassword);
  const [error, setError] = useState('');
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 8) { setError(t('Parola trebuie să aibă minim 8 caractere.')); return; }
    reset.mutate({ id: member.id, data: { password } }, {
      onSuccess: () => onDone(password),
      onError: (err) => setError(apiErrorMessage(err) ?? t('Parola nu a putut fi schimbată.')),
    });
  };
  return (
    <Dialog eyebrow={t('SECURITATE')} title={t('Parolă nouă')} onClose={onClose} testId="dialog-reset-password">
      <form onSubmit={submit}>
        <p className="modal-copy" style={{ padding: 0 }}>{t('Setezi o parolă nouă pentru')} <strong>{member.name ?? member.username}</strong>. {t('Va fi deconectat de pe celelalte dispozitive.')}</p>
        <label className="field field-wide">
          <span>{t('Parolă nouă *')}</span>
          <div className="input-with-action">
            <input className="text-input mono" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" data-testid="input-new-password" />
            <button type="button" className="button button-secondary" onClick={() => setPassword(generatePassword())}><KeyRound size={15} />{t('Generează')}</button>
          </div>
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>{t('Anulează')}</button>
          <button className="button button-primary" disabled={reset.isPending} data-testid="button-save-new-password">{reset.isPending ? t('Se salvează...') : t('Schimbă parola')}</button>
        </div>
      </form>
    </Dialog>
  );
}

export default function Team() {
  const { t, formatDate } = useSettings();
  const { me } = usePermissions();
  const queryClient = useQueryClient();
  const query = useListTeamMembers({ query: { queryKey: getListTeamMembersQueryKey() } });
  const update = useUpdateTeamMember();
  const remove = useRemoveTeamMember();
  const [modal, setModal] = useState<'account' | 'invite' | null>(null);
  const [credentials, setCredentials] = useState<{ username: string; password: string; name: string } | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<TeamMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeamMember | null>(null);
  const [actionError, setActionError] = useState('');
  const members = query.data || [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: getListTeamMembersQueryKey() });

  const patch = (member: TeamMember, data: { role?: TeamRole; active?: boolean }) => {
    setActionError('');
    update.mutate({ id: member.id, data }, { onSuccess: refresh, onError: (err) => setActionError(apiErrorMessage(err) ?? t('Modificarea nu a putut fi salvată.')) });
  };

  const doDelete = () => {
    if (!deleteTarget) return;
    remove.mutate(
      { id: deleteTarget.id },
      {
        onSuccess: () => { refresh(); setDeleteTarget(null); },
        onError: (err) => { setActionError(apiErrorMessage(err) ?? t('Membrul nu a putut fi eliminat.')); setDeleteTarget(null); },
      }
    );
  };

  const displayName = (m: TeamMember) => m.name || m.username || m.email || '—';
  const loginLabel = (m: TeamMember) => (m.username ? `${t('utilizator')}: ${m.username}` : m.email ?? '');
  const statusOf = (m: TeamMember) => (!m.active ? 'disabled' : m.clerkUserId ? 'active' : 'pending');

  return (
    <div className="page-enter">
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('ECHIPĂ / ACCES')}</p>
          <h1>{t('Gestionare echipă')}</h1>
          <p className="page-description">{t('Fă conturi colegilor și controlează la ce au acces în aplicație.')}</p>
        </div>
        <div className="page-header-actions">
          <button className="button button-secondary" onClick={() => setModal('invite')} data-testid="button-invite-team-member"><Mail size={16} />{t('Invită pe email')}</button>
          <button className="button button-primary" onClick={() => setModal('account')} data-testid="button-create-account"><UserPlus size={17} />{t('Cont nou')}</button>
        </div>
      </div>

      {actionError && <p className="form-error" role="alert" data-testid="text-team-error">{actionError}</p>}

      {query.isLoading ? (
        <div className="surface loading-panel" data-testid="loading-team"><div className="skeleton-row" /><div className="skeleton-row" /></div>
      ) : query.isError ? (
        <div className="empty-panel" data-testid="error-team"><div className="empty-icon danger"><ShieldCheck size={22} /></div><h3>{t('Nu am putut încărca echipa')}</h3><p>{t('Verifică conexiunea cu serverul și încearcă din nou.')}</p><button className="button button-secondary" onClick={() => query.refetch()}>{t('Reîncearcă')}</button></div>
      ) : members.length <= 1 && members[0]?.id === me?.id ? (
        <div className="empty-panel" data-testid="empty-team"><div className="empty-icon"><UsersRound size={22} /></div><h3>{t('Deocamdată ești singur în echipă.')}</h3><p>{t('Fă un cont pentru primul coleg — primește un utilizator și o parolă, fără email.')}</p><button className="button button-primary" onClick={() => setModal('account')} data-testid="button-empty-create-account"><UserPlus size={16} />{t('Cont nou')}</button></div>
      ) : (
        <div className="surface table-wrap">
          <table className="data-table">
            <thead><tr><th>{t('Membru')}</th><th>{t('Rol')}</th><th>{t('Status')}</th><th>{t('Membru din')}</th><th /></tr></thead>
            <tbody>
              {members.map((member) => {
                const isMe = member.id === me?.id;
                const status = statusOf(member);
                return (
                  <tr key={member.id} className={status === 'disabled' ? 'row-disabled' : ''} data-testid={`row-team-member-${member.id}`}>
                    <td>
                      <div className="person-cell">
                        <div className="avatar avatar-amber">{displayName(member).split(/[\s.]+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase()}</div>
                        <div><strong>{displayName(member)}{isMe && <span className="you-tag">{t('tu')}</span>}</strong><br /><small className="table-sub">{loginLabel(member)}</small></div>
                      </div>
                    </td>
                    <td>
                      <select className="text-input select-input" value={member.role} onChange={(e) => patch(member, { role: e.target.value as TeamRole })} disabled={isMe} data-testid={`select-team-role-${member.id}`}>
                        <option value="mecanic">{t('Mecanic')}</option>
                        <option value="receptie">{t('Recepție')}</option>
                        <option value="admin">{t('Administrator')}</option>
                      </select>
                    </td>
                    <td><span className={`status-badge ${status === 'active' ? 'status-green' : status === 'disabled' ? 'status-slate' : 'status-blue'}`} data-testid={`status-team-member-${member.id}`}><span className="status-dot" />{status === 'active' ? t('Activ') : status === 'disabled' ? t('Dezactivat') : t('Așteaptă înscrierea')}</span></td>
                    <td className="mono">{member.createdAt ? formatDate(member.createdAt) : '—'}</td>
                    <td>
                      <div className="row-actions">
                        {member.managed && (
                          <button className="table-action" onClick={() => setPasswordTarget(member)} title={t('Resetează parola')} aria-label={t('Resetează parola')} data-testid={`button-reset-password-${member.id}`}><KeyRound size={16} /></button>
                        )}
                        <button className="table-action" onClick={() => patch(member, { active: !member.active })} disabled={isMe} title={member.active ? t('Dezactivează contul') : t('Reactivează contul')} aria-label={member.active ? t('Dezactivează contul') : t('Reactivează contul')} data-testid={`button-toggle-active-${member.id}`}><Power size={16} /></button>
                        <button className="table-action danger-action" onClick={() => setDeleteTarget(member)} disabled={isMe} title={t('Elimină din echipă')} aria-label={t('Elimină din echipă')} data-testid={`button-remove-team-member-${member.id}`}><Trash2 size={16} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal === 'account' && <AccountForm onClose={() => setModal(null)} onCreated={(c) => { setModal(null); setCredentials(c); }} />}
      {modal === 'invite' && <InviteForm onClose={() => setModal(null)} onInvited={() => setModal(null)} />}
      {credentials && <CredentialsCard {...credentials} onClose={() => setCredentials(null)} />}
      {passwordTarget && (
        <PasswordForm
          member={passwordTarget}
          onClose={() => setPasswordTarget(null)}
          onDone={(password) => { setCredentials({ username: passwordTarget.username ?? '', password, name: passwordTarget.name ?? passwordTarget.username ?? '' }); setPasswordTarget(null); }}
        />
      )}
      {deleteTarget && (
        <Dialog eyebrow={t('ACȚIUNE IREVERSIBILĂ')} title={t('Elimini acest membru?')} onClose={() => setDeleteTarget(null)}>
          <p className="modal-copy"><strong>{displayName(deleteTarget)}</strong> {t('va pierde accesul la aplicație. Ce a lucrat rămâne în istoric.')}</p>
          <div className="modal-actions">
            <button className="button button-secondary" onClick={() => setDeleteTarget(null)} data-testid="button-cancel-remove-member">{t('Renunță')}</button>
            <button className="button button-danger" onClick={doDelete} disabled={remove.isPending} data-testid="button-confirm-remove-member">{remove.isPending ? t('Se șterge...') : t('Elimină definitiv')}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

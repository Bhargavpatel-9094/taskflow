import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { authApi } from '../api/endpoints';
import { applyServerErrors, parseApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { passwordSchema, profileSchema } from '../utils/schemas';
import { formatDate } from '../utils/format';
import { Avatar, Button, Card, Input, PageHeader, RoleBadge } from '../components/ui';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const hasPassword = user.providers?.includes('local');

  const profileForm = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: user.name, jobTitle: user.jobTitle || '', avatar: user.avatar || '' },
  });
  const passwordForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const saveProfile = async (values) => {
    try {
      const { user: updated } = await authApi.updateProfile(values);
      setUser(updated);
      profileForm.reset(values);
      toast.success('Profile saved');
    } catch (err) {
      if (!applyServerErrors(err, profileForm.setError)) toast.error(parseApiError(err).message);
    }
  };

  const savePassword = async ({ currentPassword, newPassword }) => {
    if (hasPassword && !currentPassword) {
      passwordForm.setError('currentPassword', { message: 'Current password is required' });
      return;
    }
    try {
      const { user: updated } = await authApi.updateProfile({ ...(hasPassword ? { currentPassword } : {}), newPassword });
      setUser(updated);
      passwordForm.reset();
      toast.success('Password updated. Other sessions were signed out.');
    } catch (err) {
      if (!applyServerErrors(err, passwordForm.setError)) toast.error(parseApiError(err).message);
    }
  };

  const pe = profileForm.formState.errors;
  const pw = passwordForm.formState.errors;

  return (
    <>
      <PageHeader title="Profile" subtitle="Manage your personal details and password." />
      <div className="profile-layout">
        <Card className="profile-card">
          <Avatar user={user} size={88} />
          <h2>{user.name}</h2>
          <p className="muted">{user.email}</p>
          <RoleBadge role={user.role} />
          <dl className="detail-list">
            <dt>Sign-in methods</dt>
            <dd>{(user.providers || []).join(', ') || '—'}</dd>
            <dt>Member since</dt>
            <dd>{formatDate(user.createdAt)}</dd>
          </dl>
        </Card>

        <div className="stack">
          <Card title="Personal details">
            <form onSubmit={profileForm.handleSubmit(saveProfile)} noValidate className="form-grid">
              <Input label="Full name" required error={pe.name?.message} {...profileForm.register('name')} />
              <Input label="Job title" error={pe.jobTitle?.message} {...profileForm.register('jobTitle')} />
              <div className="span-2">
                <Input label="Avatar URL" placeholder="https://…" error={pe.avatar?.message} {...profileForm.register('avatar')} />
              </div>
              <Input label="Email" value={user.email} disabled readOnly hint="Email cannot be changed." />
              <div className="form-actions span-2">
                <Button type="submit" loading={profileForm.formState.isSubmitting} disabled={!profileForm.formState.isDirty}>
                  Save details
                </Button>
              </div>
            </form>
          </Card>

          <Card title={hasPassword ? 'Change password' : 'Set a password'}>
            {!hasPassword && <p className="muted">You signed up with a social account. Set a password to also sign in with email.</p>}
            <form onSubmit={passwordForm.handleSubmit(savePassword)} noValidate className="form-grid">
              {hasPassword && (
                <div className="span-2">
                  <Input label="Current password" type="password" autoComplete="current-password" error={pw.currentPassword?.message} {...passwordForm.register('currentPassword')} />
                </div>
              )}
              <Input label="New password" type="password" autoComplete="new-password" error={pw.newPassword?.message} {...passwordForm.register('newPassword')} />
              <Input label="Confirm new password" type="password" autoComplete="new-password" error={pw.confirmPassword?.message} {...passwordForm.register('confirmPassword')} />
              <div className="form-actions span-2">
                <Button type="submit" loading={passwordForm.formState.isSubmitting}>
                  {hasPassword ? 'Update password' : 'Set password'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../context/AuthContext';
import { applyServerErrors, parseApiError } from '../api/client';
import { loginSchema, registerSchema } from '../utils/schemas';
import { Button, Input } from '../components/ui';
import SocialButtons from '../components/auth/SocialButtons';

function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="brand auth-brand">
          <span className="brand-mark" aria-hidden="true">✓</span> TaskFlow
        </div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
        <p className="auth-footer">{footer}</p>
      </div>
      <div className="auth-art" aria-hidden="true">
        <div className="auth-art-inner">
          <h2>Plan. Assign. Ship.</h2>
          <p>Projects, tasks and your whole team in one place — with a clear workflow from Todo to Completed.</p>
          <ul>
            <li>Kanban board with drag and drop</li>
            <li>Role-based access for Admins, Managers and Members</li>
            <li>Comments and a full activity history</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

function FormError({ message }) {
  return message ? (
    <div className="alert alert-error" role="alert">
      {message}
    </div>
  ) : null;
}

export function LoginPage() {
  const { login } = useAuth();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (values) => {
    setFormError('');
    try {
      await login(values);
    } catch (err) {
      if (!applyServerErrors(err, setError)) setFormError(parseApiError(err).message);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to continue to your workspace."
      footer={
        <>
          New to TaskFlow? <Link to="/register">Create an account</Link>
        </>
      }
    >
      <SocialButtons />
      <div className="divider">
        <span>or sign in with email</span>
      </div>
      <FormError message={formError} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="form-stack">
        <Input label="Email" type="email" autoComplete="email" required error={errors.email?.message} {...register('email')} />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" loading={isSubmitting} className="btn-block">
          Sign in
        </Button>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register: signUp } = useAuth();
  const [formError, setFormError] = useState('');
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async ({ confirmPassword, ...values }) => {
    setFormError('');
    try {
      await signUp(values);
    } catch (err) {
      if (!applyServerErrors(err, setError)) setFormError(parseApiError(err).message);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="New accounts join as Members. An Admin can change your role."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <SocialButtons />
      <div className="divider">
        <span>or register with email</span>
      </div>
      <FormError message={formError} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="form-stack">
        <Input label="Full name" autoComplete="name" required error={errors.name?.message} {...register('name')} />
        <Input label="Email" type="email" autoComplete="email" required error={errors.email?.message} {...register('email')} />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 8 characters, with a letter and a number."
          error={errors.password?.message}
          {...register('password')}
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" loading={isSubmitting} className="btn-block">
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}

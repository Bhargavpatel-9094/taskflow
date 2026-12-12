import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { projectApi } from '../api/endpoints';
import { applyServerErrors, parseApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { projectSchema } from '../utils/schemas';
import { PROJECT_STATUSES } from '../utils/constants';
import { toInputDate } from '../utils/format';
import { Button, Card, ErrorState, Field, Input, LoadingState, PageHeader, Select, Textarea } from '../components/ui';
import MemberPicker from '../components/projects/MemberPicker';

export default function ProjectFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [formError, setFormError] = useState('');

  const { data: project, loading, error } = useAsync(() => projectApi.get(id), [id], { enabled: isEdit });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: '', description: '', status: 'Active', startDate: '', dueDate: '', members: [user.id] },
  });

  useEffect(() => {
    if (project) {
      reset({
        name: project.name,
        description: project.description || '',
        status: project.status,
        startDate: toInputDate(project.startDate),
        dueDate: toInputDate(project.dueDate),
        members: project.members.map((m) => m.id),
      });
    }
  }, [project, reset]);

  const onSubmit = async (values) => {
    setFormError('');
    const body = { ...values, startDate: values.startDate || null, dueDate: values.dueDate || null };
    try {
      const saved = isEdit ? await projectApi.update(id, body) : await projectApi.create(body);
      toast.success(isEdit ? 'Project updated' : 'Project created');
      navigate(`/projects/${saved.id}`);
    } catch (err) {
      if (!applyServerErrors(err, setError)) setFormError(parseApiError(err).message);
    }
  };

  if (isEdit && loading) return <LoadingState />;
  if (isEdit && error) return <ErrorState error={error} />;
  if (isEdit && project && !project.permissions?.canManage) {
    return <ErrorState error={{ status: 403, message: 'Only an Admin or a Manager of this project can edit it.' }} />;
  }

  const ownerId = project?.owner?.id || user.id;

  return (
    <>
      <PageHeader
        title={isEdit ? 'Edit project' : 'New project'}
        breadcrumb={
          <>
            <Link to="/projects">Projects</Link> {isEdit && <>/ <Link to={`/projects/${id}`}>{project?.name}</Link></>}
          </>
        }
      />
      <Card>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="form-grid">
          <div className="span-2">
            <Input label="Project name" required error={errors.name?.message} {...register('name')} />
          </div>
          <div className="span-2">
            <Textarea label="Description" rows={4} error={errors.description?.message} {...register('description')} />
          </div>
          <Select label="Status" required options={PROJECT_STATUSES} error={errors.status?.message} {...register('status')} />
          <div />
          <Input label="Start date" type="date" error={errors.startDate?.message} {...register('startDate')} />
          <Input label="Due date" type="date" error={errors.dueDate?.message} {...register('dueDate')} />
          <div className="span-2">
            <Field label="Members" error={errors.members?.message} hint="The owner is always a member.">
              {() => (
                <Controller
                  control={control}
                  name="members"
                  render={({ field }) => (
                    <MemberPicker
                      value={field.value}
                      onChange={field.onChange}
                      selectedUsers={project?.members || [user]}
                      lockedIds={[ownerId]}
                    />
                  )}
                />
              )}
            </Field>
          </div>
          <div className="form-actions span-2">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting} disabled={isEdit && !isDirty}>
              {isEdit ? 'Save changes' : 'Create project'}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}

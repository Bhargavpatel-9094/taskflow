import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { projectApi, taskApi } from '../api/endpoints';
import { applyServerErrors, parseApiError } from '../api/client';
import { useAsync } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { taskSchema } from '../utils/schemas';
import { PRIORITIES, STATUS_TRANSITIONS } from '../utils/constants';
import { toInputDate } from '../utils/format';
import { Button, Card, ErrorState, Input, LoadingState, PageHeader, Select, Textarea } from '../components/ui';

export default function TaskFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [formError, setFormError] = useState('');

  const { data: task, loading: taskLoading, error: taskError } = useAsync(() => taskApi.get(id), [id], { enabled: isEdit });
  const { data: projects, loading: projectsLoading } = useAsync(
    () => projectApi.list({ limit: 100, sort: 'name', order: 'asc' }).then((r) => r.items.filter((p) => !['Archived', 'Completed'].includes(p.status))),
    []
  );

  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: '',
      description: '',
      projectId: params.get('projectId') || '',
      assignedTo: '',
      priority: 'Medium',
      status: 'Todo',
      dueDate: '',
      labels: '',
    },
  });

  useEffect(() => {
    if (task) {
      reset({
        title: task.title,
        description: task.description || '',
        projectId: task.projectId?.id || '',
        assignedTo: task.assignedTo?.id || '',
        priority: task.priority,
        status: task.status,
        dueDate: toInputDate(task.dueDate),
        labels: (task.labels || []).join(', '),
      });
    }
  }, [task, reset]);

  const projectId = useWatch({ control, name: 'projectId' });
  const selectedProject = useMemo(() => projects?.find((p) => p.id === projectId), [projects, projectId]);

  // Who can this user assign to? Managers/Admins of the project: any member. Others: only themselves.
  const canManage = selectedProject && (user.role === 'Admin' || (user.role === 'Manager' && selectedProject.members.some((m) => m.id === user.id)));
  const canReassign = isEdit ? task?.permissions?.canReassign : canManage;
  const assigneeOptions = useMemo(() => {
    const members = selectedProject?.members || [];
    if (canReassign) return members.map((m) => ({ value: m.id, label: m.name }));
    const current = task?.assignedTo;
    if (isEdit && current && current.id !== user.id) return [{ value: current.id, label: current.name }];
    return members.filter((m) => m.id === user.id).map((m) => ({ value: m.id, label: `${m.name} (me)` }));
  }, [selectedProject, canReassign, task, isEdit, user.id]);

  // Reset assignee when switching project if they are not a member of the new one.
  useEffect(() => {
    if (!isEdit && selectedProject) setValue('assignedTo', '');
  }, [projectId]); // eslint-disable-line react-hooks/exhaustive-deps

  const statusOptions = isEdit && task ? [task.status, ...STATUS_TRANSITIONS[task.status]] : ['Todo', 'In Progress'];

  const onSubmit = async (values) => {
    setFormError('');
    const body = {
      title: values.title,
      description: values.description || '',
      assignedTo: values.assignedTo || null,
      priority: values.priority,
      status: values.status,
      dueDate: values.dueDate || null,
      labels: (values.labels || '').split(',').map((l) => l.trim()).filter(Boolean),
    };
    try {
      let saved;
      if (isEdit) {
        if (!canReassign && body.assignedTo === (task.assignedTo?.id || null)) delete body.assignedTo;
        saved = await taskApi.update(id, body);
      } else {
        saved = await taskApi.create({ ...body, projectId: values.projectId });
      }
      toast.success(isEdit ? 'Task updated' : 'Task created');
      navigate(`/tasks/${saved.id}`);
    } catch (err) {
      if (!applyServerErrors(err, setError)) setFormError(parseApiError(err).message);
    }
  };

  // Wait for options so the uncontrolled selects can show their saved values.
  if ((isEdit && taskLoading) || projectsLoading) return <LoadingState />;
  if (isEdit && taskError) return <ErrorState error={taskError} />;
  if (isEdit && task && !task.permissions?.canEdit) {
    return <ErrorState error={{ status: 403, message: 'You can only edit tasks you created or are assigned to.' }} />;
  }

  return (
    <>
      <PageHeader
        title={isEdit ? 'Edit task' : 'New task'}
        breadcrumb={
          isEdit ? (
            <>
              <Link to={`/projects/${task?.projectId?.id}`}>{task?.projectId?.name}</Link> / <Link to={`/tasks/${id}`}>{task?.title}</Link>
            </>
          ) : (
            <Link to="/my-tasks">Tasks</Link>
          )
        }
      />
      <Card>
        {formError && (
          <div className="alert alert-error" role="alert">
            {formError}
          </div>
        )}
        {!isEdit && !projectsLoading && projects?.length === 0 && (
          <div className="alert alert-info">You are not a member of any active project yet, so you cannot create tasks.</div>
        )}
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="form-grid">
          <div className="span-2">
            <Input label="Title" required error={errors.title?.message} {...register('title')} />
          </div>
          <div className="span-2">
            <Textarea label="Description" rows={5} error={errors.description?.message} {...register('description')} />
          </div>
          <Select
            label="Project"
            required
            disabled={isEdit || projectsLoading}
            placeholder={projectsLoading ? 'Loading…' : 'Select a project'}
            options={(projects || (task ? [{ id: task.projectId.id, name: task.projectId.name }] : [])).map((p) => ({ value: p.id, label: p.name }))}
            error={errors.projectId?.message}
            {...register('projectId')}
          />
          <Select
            label="Assignee"
            placeholder="Unassigned"
            disabled={!selectedProject && !isEdit}
            options={assigneeOptions}
            hint={!canReassign ? 'Only Managers and Admins can assign tasks to other people.' : undefined}
            error={errors.assignedTo?.message}
            {...register('assignedTo')}
          />
          <Select label="Priority" required options={PRIORITIES} error={errors.priority?.message} {...register('priority')} />
          <Select
            label="Status"
            required
            options={statusOptions}
            hint={isEdit ? 'Only valid next steps in the workflow are listed.' : undefined}
            error={errors.status?.message}
            {...register('status')}
          />
          <Input label="Due date" type="date" error={errors.dueDate?.message} {...register('dueDate')} />
          <Input label="Labels" placeholder="frontend, bug" hint="Comma separated, up to 10." error={errors.labels?.message} {...register('labels')} />
          <div className="form-actions span-2">
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {isEdit ? 'Save changes' : 'Create task'}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}

import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui';
import TaskListView from '../components/tasks/TaskListView';

export default function MyTasksPage() {
  return (
    <>
      <PageHeader
        title="My Tasks"
        subtitle="Everything assigned to you across all projects."
        actions={
          <Link to="/tasks/new" className="btn btn-primary btn-md">
            + New task
          </Link>
        }
      />
      <TaskListView baseQuery={{ assignedTo: 'me' }} showProject showAssigneeFilter={false} />
    </>
  );
}

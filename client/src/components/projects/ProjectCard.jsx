import { Link } from 'react-router-dom';
import { Avatar, Badge, ProgressBar } from '../ui';
import { formatDate } from '../../utils/format';

export default function ProjectCard({ project }) {
  const members = project.members || [];
  const overdue = project.dueDate && new Date(project.dueDate) < new Date() && !['Completed', 'Archived'].includes(project.status);
  return (
    <Link to={`/projects/${project.id}`} className="card card-padded project-card">
      <div className="project-card-top">
        <h3>{project.name}</h3>
        <Badge tone={`project-${project.status.toLowerCase().replace(/\s+/g, '-')}`}>{project.status}</Badge>
      </div>
      <p className="muted clamp-2">{project.description || 'No description'}</p>
      <div className="project-progress">
        <div className="small muted">
          {project.taskStats?.completed ?? 0}/{project.taskStats?.total ?? 0} tasks · {project.taskStats?.progress ?? 0}%
        </div>
        <ProgressBar value={project.taskStats?.progress ?? 0} />
      </div>
      <div className="project-card-bottom">
        <div className="avatar-stack" aria-label={`${members.length} members`}>
          {members.slice(0, 4).map((m) => (
            <Avatar key={m.id} user={m} size={26} />
          ))}
          {members.length > 4 && <span className="avatar avatar-more">+{members.length - 4}</span>}
        </div>
        <span className={`small ${overdue ? 'text-danger' : 'muted'}`}>Due {formatDate(project.dueDate)}</span>
      </div>
    </Link>
  );
}

import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { getSocket } from '../api/socket';

/**
 * Subscribe to real-time events. If projectId is given, joins that project's room
 * (the server checks membership). The handler always sees the latest closure.
 */
export function useRealtime(events, handler, projectId) {
  const { isAuthenticated } = useAuth();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const eventKey = events.join('|');

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    const s = getSocket();
    const listener = (payload) => handlerRef.current?.(payload);
    const join = () => projectId && s.emit('project:join', projectId);

    join();
    s.on('connect', join);
    eventKey.split('|').forEach((e) => s.on(e, listener));
    return () => {
      s.off('connect', join);
      eventKey.split('|').forEach((e) => s.off(e, listener));
      if (projectId) s.emit('project:leave', projectId);
    };
  }, [isAuthenticated, projectId, eventKey]);
}

import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { client } from '@/lib/api';
import { mount } from '../workbench.js';
import '../style.css';

export default function Index() {
  const { user, loading } = useAuth();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!loading && root.current) return mount(root.current, client, Boolean(user));
  }, [user, loading]);
  return <div ref={root}>{loading ? <p role="status" style={{padding:32}}>正在连接 Mini Atoms…</p> : null}</div>;
}

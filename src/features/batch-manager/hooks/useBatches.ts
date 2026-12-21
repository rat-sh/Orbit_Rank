'use client';
import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { fetchBatches, createBatch, deleteBatch } from '../services/batch-manager.service';
import { generateJoinCode } from '../utils/batch.utils';
import type { BatchFormValues } from '../schemas/batch.schema';

export function useBatches() {
  const { user } = useAuth();
  const [batches, setBatches] = useState<Awaited<ReturnType<typeof fetchBatches>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    if (!user) {
      setBatches([]);
      setLoading(false);
      return;
    }
    try {
      setBatches(await fetchBatches(user.id));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const task = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(task);
  }, [load]);

  const create = async (values: BatchFormValues) => {
    if (!user) return;
    const joinCode = generateJoinCode();
    await createBatch({ teacherId: user.id, ...values, joinCode });
    toast.success(`Batch "${values.name}" created`);
    void load();
  };

  const remove = async (id: string, name: string) => {
    await deleteBatch(id);
    toast.success(`Batch "${name}" deleted`);
    void load();
  };

  return { batches, loading, error, create, remove, refresh: load };
}
